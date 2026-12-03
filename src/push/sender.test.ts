import { afterEach, describe, expect, it } from 'vitest';
import type { RemoteRow } from '../sync/types';
import { PUSH_ENDPOINT, payload, runAlarms, runReminders, sanitizeHistory, sanitizePrefs, stateFromRows, validZone, type Cloud, type SubRow } from './sender';
import type { PushHistory } from './nudges';

const U = 'user-a';
const P = 'user-b';
const apple = (n: string) => `https://web.push.apple.com/${n}`;
const sub = (endpoint: string, extra: Partial<SubRow> = {}): SubRow => ({
  endpoint, user_id: U, p256dh: 'k', auth: 'a', tz: 'Europe/Istanbul', prefs: { morningHour: 9, eveningHour: 20 }, history: {}, ...extra,
});

// Istanbul is UTC+3 all year: 06:30Z is 09:30 there, 17:30Z is 20:30
const MORNING = Date.UTC(2026, 9, 15, 6, 30);
const EVENING = Date.UTC(2026, 9, 15, 17, 30);
const NOON = Date.UTC(2026, 9, 15, 9, 30);

const hero = (activeDays: string[]): RemoteRow => ({
  id: `hero:${U}`, kind: 'hero', list_id: null, updated_at: 1, deleted: false, owner: U,
  data: { id: 'hero', name: 'Aria', activeDays, savedDays: [], bossIndex: 1, bossDamage: {}, appearance: {}, classId: 'knight' },
});
const listRow = (id: string, owner = U, extra: Record<string, unknown> = {}): RemoteRow => ({
  id, kind: 'list', list_id: id, updated_at: 1, deleted: false, owner,
  data: { id, name: id, type: 'daily', theme: 'forest', skill: 'lore', color: '#fff', order: 0, createdAt: 1, ...extra },
});
const taskRow = (id: string, listId: string, extra: Record<string, unknown> = {}): RemoteRow => ({
  id, kind: 'task', list_id: listId, updated_at: 1, deleted: false, owner: U,
  data: { id, listId, title: id, difficulty: 2, repeat: { kind: 'daily' }, order: 0, createdAt: 1, timesDone: 0, ...extra },
});

function fakeCloud(subs: SubRow[], rows: Record<string, RemoteRow[]>, alarms: import('./sender').AlarmRow[] = []) {
  const histories = new Map<string, PushHistory>();
  const forgotten: string[] = [];
  const beats: unknown[] = [];
  let last: Partial<import('./sender').RunStats> | null = null;
  const cloud: Cloud = {
    subscriptions: async () => subs.map((s) => ({ ...s, history: histories.get(s.endpoint) ?? s.history })),
    subscriptionsOf: async (ids) => subs.filter((s) => ids.includes(s.user_id)),
    takeAlarms: async (now, peek) => {
      const due = alarms.filter((a) => Date.parse(a.fire_at) <= now);
      if (!peek) alarms.splice(0, alarms.length, ...alarms.filter((a) => !due.includes(a)));
      return due;
    },
    putBack: async (rows) => void alarms.push(...rows.filter((r) => !alarms.some((a) => a.user_id === r.user_id && a.key === r.key))),
    lastStats: async () => last,
    docs: async (u) => rows[u] ?? [],
    saveHistory: async (e, h) => void histories.set(e, h),
    forget: async (e) => void forgotten.push(e),
    heartbeat: async (s) => {
      beats.push(s);
      last = s;
    },
  };
  return { cloud, histories, forgotten, beats };
}

const zones: string[] = [];
const setZone = (tz: string) => {
  zones.push(tz);
  process.env.TZ = tz;
};
const TZ0 = process.env.TZ;
afterEach(() => {
  if (TZ0 === undefined) delete process.env.TZ;
  else process.env.TZ = TZ0;
  zones.length = 0;
});

describe('reminder sender', () => {
  const rows = { [U]: [hero(['2026-10-14']), listRow('D'), taskRow('Read', 'D'), taskRow('Walk', 'D')] };

  it("sends each device its slot's reminder once, in the player's own time zone", async () => {
    const f = fakeCloud([sub(apple('A'))], rows);
    const sent: string[] = [];
    const run = (now: number) =>
      runReminders({ key: 'K', cloud: f.cloud, now, mode: 'run', appUrl: 'https://app/', setZone, send: async (_s, p) => (sent.push(p), 'ok') });
    expect((await run(NOON)).sent).toBe(0); // 12:30 in Istanbul: no slot
    const first = await run(MORNING);
    expect(first).toMatchObject({ devices: 1, due: 1, sent: 1 });
    expect(zones).toContain('Europe/Istanbul');
    const msg = JSON.parse(sent[0]);
    expect(msg.web_push).toBe(8030);
    expect(msg.notification).toMatchObject({ title: '⚔️ 2 quests today', navigate: 'https://app/', tag: 'taskconquest-plan' });
    expect(msg.app_badge).toBe(2); // top level: WebKit ignores it inside "notification"
    expect(f.histories.get(apple('A'))?.sent?.morning).toBe('2026-10-15');
    expect((await run(MORNING + 20 * 60_000)).sent).toBe(0); // the next run in the same slot stays quiet
    expect(f.beats).toHaveLength(3);
  });

  it('saves a streak in the evening slot', async () => {
    const f = fakeCloud([sub(apple('A'))], { [U]: [hero(['2026-10-13', '2026-10-14']), listRow('D'), taskRow('Read', 'D')] });
    const sent: string[] = [];
    await runReminders({ key: 'K', cloud: f.cloud, now: EVENING, mode: 'run', appUrl: 'https://app/', setZone, send: async (_s, p) => (sent.push(p), 'ok') });
    expect(JSON.parse(sent[0]).notification.title).toBe('🔥 Your 2-day streak is on the line');
    expect(f.histories.get(apple('A'))?.sent?.evening).toBe('2026-10-15');
  });

  it('dry runs touch nothing; test runs reach every device right away', async () => {
    const f = fakeCloud([sub(apple('A')), sub(apple('B'), { user_id: P })], rows);
    const sent: string[] = [];
    const send = async (_s: SubRow, p: string) => (sent.push(p), 'ok' as const);
    const dry = await runReminders({ key: 'K', cloud: f.cloud, now: MORNING, mode: 'dry-run', appUrl: 'https://app/', setZone, send });
    expect(dry).toMatchObject({ due: 1, sent: 0 });
    expect(sent).toHaveLength(0);
    expect(f.histories.size).toBe(0);
    expect(f.beats).toHaveLength(0);
    const test = await runReminders({ key: 'K', cloud: f.cloud, now: NOON, mode: 'test', appUrl: 'https://app/', setZone, send });
    expect(test).toMatchObject({ due: 2, sent: 2 });
    expect(JSON.parse(sent[0]).notification.title).toBe('🔔 Test reminder');
    expect(f.histories.size).toBe(0); // a test never uses up a real reminder
  });

  it('forgets devices the push service no longer knows, and never posts anywhere else', async () => {
    const f = fakeCloud([sub(apple('gone')), sub('https://evil.example.com/hook'), sub(apple('cfg'))], rows);
    const tried: string[] = [];
    const stats = await runReminders({
      key: 'K', cloud: f.cloud, now: MORNING, mode: 'run', appUrl: 'https://app/', setZone,
      send: async (s) => (tried.push(s.endpoint), s.endpoint.endsWith('gone') ? 'gone' : 'config'),
    });
    expect(tried).toEqual([apple('gone'), apple('cfg')]);
    expect(stats).toMatchObject({ gone: 1, config: 1, failed: 1 });
    expect(f.forgotten).toEqual([apple('gone')]);
  });

  it('drops devices whose app has not been opened for two months', async () => {
    const old = new Date(MORNING - 61 * 86_400_000).toISOString();
    const recent = new Date(MORNING - 5 * 86_400_000).toISOString();
    const f = fakeCloud([sub(apple('old'), { updated_at: old }), sub(apple('new'), { updated_at: recent })], rows);
    const tried: string[] = [];
    const stats = await runReminders({ key: 'K', cloud: f.cloud, now: MORNING, mode: 'run', appUrl: 'https://app/', setZone, send: async (s) => (tried.push(s.endpoint), 'ok') });
    expect(tried).toEqual([apple('new')]);
    expect(f.forgotten).toEqual([apple('old')]);
    expect(stats).toMatchObject({ gone: 1, sent: 1 });
  });

  it('reads the party lists a player is in', () => {
    const shared = listRow('S', P, { type: 'supply' });
    const s = stateFromRows([hero([]), listRow('D'), shared, taskRow('Eggs', 'S'), { ...taskRow('Old', 'D'), deleted: true }], U);
    expect(s.hero?.name).toBe('Aria');
    expect(Object.keys(s.lists).sort()).toEqual(['D', 'S']);
    expect(s.lists.S.shared).toBe(true);
    expect(Object.keys(s.tasks)).toEqual(['Eggs']);
  });
});

describe('sender resilience', () => {
  const good = { [U]: [hero(['2026-10-14']), listRow('D'), taskRow('Read', 'D')] };

  it("one player's broken save or a cloud hiccup never costs everyone else their reminder", async () => {
    const bad = { ...hero(['2026-10-14']), id: `hero:${P}`, owner: P };
    bad.data = { ...bad.data, activeDays: [1, null, '2026-10-14'], savedDays: 7, name: 'Bob' };
    const rows = { ...good, [P]: [bad, listRow('E', P), { ...taskRow('Walk', 'E'), owner: P }] };
    const f = fakeCloud([sub(apple('P'), { user_id: P }), sub(apple('X'), { user_id: 'flaky' }), sub(apple('A'))], rows);
    const docs = f.cloud.docs;
    f.cloud.docs = async (u) => (u === 'flaky' ? Promise.reject(new Error('503')) : docs(u));
    const sent: string[] = [];
    const stats = await runReminders({ key: 'K', cloud: f.cloud, now: MORNING, mode: 'run', appUrl: 'https://app/', setZone, send: async (s) => (sent.push(s.endpoint), 'ok') });
    expect(sent).toEqual([apple('P'), apple('A')]); // the malformed save still gets its plan
    expect(stats).toMatchObject({ devices: 3, sent: 2, failed: 1 });
    expect(f.beats).toHaveLength(1);
    // a hero the app itself would not accept is simply skipped
    bad.data = { ...bad.data, name: 42 };
    expect(stateFromRows(rows[P], P).hero).toBeNull();
  });

  it('writes the heartbeat even when the subscription list cannot be read', async () => {
    const f = fakeCloud([], good);
    f.cloud.subscriptions = async () => Promise.reject(new Error('down'));
    await expect(runReminders({ key: 'K', cloud: f.cloud, now: MORNING, mode: 'run', appUrl: 'https://app/', setZone, send: async () => 'ok' })).rejects.toThrow('down');
    expect(f.beats).toHaveLength(1);
  });

  it('drops a device made for another key, but blames the key when nothing gets through', async () => {
    const two = fakeCloud([sub(apple('old')), sub(apple('ok'))], good);
    const s1 = await runReminders({ key: 'K', cloud: two.cloud, now: MORNING, mode: 'run', appUrl: 'https://app/', setZone, send: async (s) => (s.endpoint.endsWith('old') ? 'config' : 'ok') });
    expect(s1).toMatchObject({ sent: 1, gone: 1, config: 0 });
    expect(two.forgotten).toEqual([apple('old')]);
    const all = fakeCloud([sub(apple('a')), sub(apple('b'))], good);
    const s2 = await runReminders({ key: 'K', cloud: all.cloud, now: MORNING, mode: 'run', appUrl: 'https://app/', setZone, send: async () => 'config' });
    expect(s2).toMatchObject({ sent: 0, config: 2 });
    expect(all.forgotten).toEqual([]); // the devices are fine; the setup is not
  });

  it('once the key has worked, a lone refusal is that device made for another key: it goes, the job stays green', async () => {
    const f = fakeCloud([sub(apple('ok')), sub(apple('old'), { prefs: { morningHour: 15, eveningHour: 20 } })], { [U]: [hero(['2026-10-14']), listRow('D'), taskRow('Read', 'D')] });
    // run 1: the good device gets through, which proves the key
    await runReminders({ key: 'K', cloud: f.cloud, now: MORNING, mode: 'run', appUrl: 'https://app/', setZone, send: async () => 'ok' });
    expect(f.beats.at(-1)).toMatchObject({ keyOk: 'K' });
    // run 2, hours later: only the old-key device is due and it is refused
    const later = Date.UTC(2026, 9, 15, 12, 30); // 15:30 in Istanbul
    const s2 = await runReminders({ key: 'K', cloud: f.cloud, now: later, mode: 'run', appUrl: 'https://app/', setZone, send: async () => 'config' });
    expect(s2).toMatchObject({ sent: 0, config: 0, gone: 1 });
    expect(f.forgotten).toEqual([apple('old')]);
    // a new key is not proven by the old one's success: with nothing getting through, the key is blamed
    const s3 = await runReminders({ key: 'NEW', cloud: f.cloud, now: later + 86_400_000, mode: 'run', appUrl: 'https://app/', setZone, send: async () => 'config' });
    expect(s3).toMatchObject({ config: 1, gone: 0 });
  });

  it('stops starting sends at the deadline but still writes the heartbeat', async () => {
    const f = fakeCloud([sub(apple('a')), sub(apple('b')), sub(apple('c'))], good);
    let t = 0;
    const stats = await runReminders({
      key: 'K', cloud: f.cloud, now: MORNING, mode: 'run', appUrl: 'https://app/', setZone,
      send: async () => ((t += 10), 'ok'), deadline: 15, clock: () => t,
    });
    expect(stats).toMatchObject({ sent: 2, cut: true });
    expect(f.beats).toHaveLength(1);
  });

  it("a test message leaves everyone's icon badge alone", async () => {
    const f = fakeCloud([sub(apple('A'))], good);
    const sent: string[] = [];
    await runReminders({ key: 'K', cloud: f.cloud, now: NOON, mode: 'test', appUrl: 'https://app/', setZone, send: async (_s, p) => (sent.push(p), 'ok') });
    expect(JSON.parse(sent[0])).not.toHaveProperty('app_badge');
  });

  it('keeps every message well inside the 4 KB limit, whatever the quests are called', async () => {
    const long = 'Ş'.repeat(3000);
    const f = fakeCloud([sub(apple('A'))], { [U]: [hero(['2026-10-14']), listRow('D'), taskRow(long, 'D'), taskRow(long + '2', 'D')] });
    const sent: string[] = [];
    await runReminders({ key: 'K', cloud: f.cloud, now: MORNING, mode: 'run', appUrl: 'https://app/', setZone, send: async (_s, p) => (sent.push(p), 'ok') });
    expect(new TextEncoder().encode(sent[0]).length).toBeLessThan(1500);
    expect(JSON.parse(sent[0]).notification.body).toMatch(/…/);
  });
});

describe('sender input hygiene', () => {
  it('falls back to defaults for anything malformed', () => {
    expect(sanitizePrefs({ morningHour: 7, eveningHour: 30, off: ['party', 'nope'], dayStartHour: 4, weekStart: '1' })).toEqual({
      morningHour: 7, eveningHour: 20, off: ['party'], dayStartHour: 4, weekStart: 1, lang: 'en',
    });
    expect(sanitizePrefs(null).morningHour).toBe(9);
    expect(sanitizeHistory({ sent: { morning: '2026-10-15', evening: 'yesterday' }, comebacks: -1 })).toEqual({ sent: { morning: '2026-10-15' }, comebacks: 0 });
    expect(validZone('America/New_York')).toBe('America/New_York');
    expect(validZone('Mars/Olympus')).toBe('UTC');
    expect(validZone(42)).toBe('UTC');
  });

  it('only accepts real push services', () => {
    for (const ok of [apple('x'), 'https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-par02p.notify.windows.com/w/?token=x'])
      expect(PUSH_ENDPOINT.test(ok)).toBe(true);
    for (const bad of ['http://web.push.apple.com/x', 'https://web.push.apple.com.evil.com/x', 'https://evil.com/web.push.apple.com/', 'https://localhost/x'])
      expect(PUSH_ENDPOINT.test(bad)).toBe(false);
  });

  it('keeps the message small and the badge a plain number', () => {
    const p = payload({ title: 't', body: 'b'.repeat(500), tag: 'x', badge: 4.4 }, 'https://app/');
    expect(new TextEncoder().encode(p).length).toBeLessThan(4096);
    expect(JSON.parse(p).app_badge).toBe(4);
  });
});

describe('deadline alarms', () => {
  const alarm = (key: string, user: string, fireAt: number, extra: Partial<import('./sender').AlarmRow> = {}) => ({
    user_id: user, key, fire_at: new Date(fireAt).toISOString(), title: `💥 Missed: ${key}`, body: 'Tap to decide', tag: `missed-${key}`, ...extra,
  });

  it("sends the due ones to that player's devices, once, without reading any save", async () => {
    const alarms = [alarm('Rent', U, NOON - 30_000), alarm('Gym', P, NOON - 60_000), alarm('Later', U, NOON + 3600_000)];
    const f = fakeCloud([sub(apple('A')), sub(apple('B')), sub(apple('C'), { user_id: P, prefs: { off: ['deadline'] } })], {}, alarms);
    f.cloud.docs = async () => {
      throw new Error('alarms must not read saves');
    };
    const sent: { to: string; msg: { notification: { title: string; tag: string } } }[] = [];
    const run = () => runAlarms({ cloud: f.cloud, now: NOON, appUrl: 'https://app/', send: async (s, p) => (sent.push({ to: s.endpoint, msg: JSON.parse(p) }), 'ok') });
    expect(await run()).toMatchObject({ devices: 3, due: 2, sent: 2 });
    expect(sent.map((s) => s.to)).toEqual([apple('A'), apple('B')]); // P switched deadline notifications off
    expect(sent[0].msg.notification).toMatchObject({ title: '💥 Missed: Rent', tag: 'missed-Rent', navigate: 'https://app/' });
    expect((await run()).sent).toBe(0); // taken: never sent twice
    expect(alarms.map((a) => a.key)).toEqual(['Later']);
    expect(f.beats).toHaveLength(0); // the half-hourly run's heartbeat is left alone
  });

  it('drops stale alarms, forgets dead devices, and only looks in a dry run', async () => {
    const alarms = [alarm('Old', U, NOON - 3 * 3600_000), alarm('Rent', U, NOON)];
    const f = fakeCloud([sub(apple('A')), sub(apple('Dead'))], {}, alarms);
    const sent: string[] = [];
    const send = async (s: SubRow) => (sent.push(s.endpoint), s.endpoint.endsWith('Dead') ? ('gone' as const) : ('ok' as const));
    expect(await runAlarms({ cloud: f.cloud, now: NOON, appUrl: 'x', send, peek: true })).toMatchObject({ due: 2, sent: 0 });
    expect(alarms).toHaveLength(2);
    expect(await runAlarms({ cloud: f.cloud, now: NOON, appUrl: 'x', send })).toMatchObject({ due: 2, sent: 1, gone: 1 });
    expect(sent).toEqual([apple('A'), apple('Dead')]); // "Old" was 3 hours late: not sent
    expect(f.forgotten).toEqual([apple('Dead')]);
  });

  it('goes out with high urgency, and a busy push service gets it again next minute (never a device that has it)', async () => {
    const alarms = [alarm('Rent', U, NOON), alarm('Gym', U, NOON)];
    const f = fakeCloud([sub(apple('A')), sub(apple('B'))], {}, alarms);
    const calls: string[] = [];
    const urgencies = new Set<string | undefined>();
    // device A's push service is down; B gets Rent but its service is down for Gym
    const send = async (s: SubRow, p: string, o: { urgency?: string }) => {
      urgencies.add(o.urgency);
      const key = JSON.parse(p).notification.tag.slice('missed-'.length);
      calls.push(`${s.endpoint.slice(-1)}:${key}`);
      return s.endpoint.endsWith('A') || key === 'Gym' ? ('busy' as const) : ('ok' as const);
    };
    expect(await runAlarms({ cloud: f.cloud, now: NOON, appUrl: 'x', send })).toMatchObject({ sent: 1, failed: 3 });
    expect([...urgencies]).toEqual(['high']);
    expect(alarms.map((a) => a.key)).toEqual(['Gym']); // Rent reached B: not sent again; Gym reached nobody: back
    // the database failing before anything was sent: everything taken goes back
    f.cloud.subscriptionsOf = async () => {
      throw new Error('HTTP 503');
    };
    await expect(runAlarms({ cloud: f.cloud, now: NOON + 60_000, appUrl: 'x', send })).rejects.toThrow('503');
    expect(alarms.map((a) => a.key)).toEqual(['Gym']);
    expect(calls).toHaveLength(4);
  });

  it('a service busy for half an hour is given up on, and a long run leaves the rest for the next minute', async () => {
    const busy = async () => 'busy' as const;
    const late = [alarm('Late', U, NOON - 31 * 60_000)];
    const f = fakeCloud([sub(apple('A'))], {}, late);
    await runAlarms({ cloud: f.cloud, now: NOON, appUrl: 'x', send: busy });
    expect(late).toEqual([]);
    // the time budget runs out after the first alarm: the untried one goes back, unsent
    const alarms = [alarm('One', U, NOON - 60_000), alarm('Two', U, NOON)];
    const g = fakeCloud([sub(apple('A'))], {}, alarms);
    let t = NOON;
    const sent: string[] = [];
    const send = async (_s: SubRow, p: string) => {
      t += 70_000;
      sent.push(JSON.parse(p).notification.tag);
      return 'ok' as const;
    };
    expect(await runAlarms({ cloud: g.cloud, now: NOON, appUrl: 'x', send, deadline: NOON + 60_000, clock: () => t })).toMatchObject({ sent: 1, cut: true });
    expect(sent).toEqual(['missed-One']);
    expect(alarms.map((a) => a.key)).toEqual(['Two']);
  });
});

import { alarmKind } from './sender';
describe('which switch an alarm answers to', () => {
  it('by its key', () => {
    expect(alarmKind('remind:t@1')).toBe('remind');
    expect(alarmKind('missed:t@1')).toBe('timesup');
    expect(alarmKind('missed:@1')).toBe('timesup');
    expect(alarmKind('warn:t@1')).toBe('deadline');
  });
});
