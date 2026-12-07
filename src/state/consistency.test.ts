// The deep dig: many kinds of quests (every repeat, with and without a due date, a deadline, a "done by" time,
// reminders, stakes) played through days of ticks, take-backs, checks and day starts, around the clock-change
// days too. At every step, whatever the app shows or plans must agree with whether the quest is done.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStore, visibleLists } from './store';
import type { Appearance } from '../pixel/sprites/hero';
import type { Repeat, Task } from '../core/types';
import { isDone, periodKey } from '../core/time';
import { dueChip, leftLabel, windowOf } from '../game/deadlines';
import { reminderState } from '../game/reminders';
import { todaySections } from './today';
import { timedQuests } from './timed';
import { alarmsFor } from '../push/alarms';
import { DEFAULT_PUSH_PREFS } from '../push/nudges';

const app: Appearance = { race: 'human', skin: 0, hair: 'short', hairColor: '#5a3a22', eyes: '#3a5a9a', beard: 'none', outfit: '#3a6ad0', pants: '#4a3a2a' };
const st = () => useStore.getState();

/** A tiny seeded random (the same run every time). */
function rng(seed: number) {
  return () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
}

const repeats: Repeat[] = [
  { kind: 'none' },
  { kind: 'daily' },
  { kind: 'days', days: [1, 3, 5] },
  { kind: 'weekly' },
  { kind: 'monthly' },
  { kind: 'interval', every: 3, anchor: '2026-10-20' },
];

interface Setup { title: string; repeat: Repeat; extra: Partial<Task> }

function setups(start: Date): Setup[] {
  const day = (n: number) => { const d = new Date(start); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const out: Setup[] = [];
  let i = 0;
  for (const repeat of repeats)
    for (const due of [undefined, day(-20), day(3)])
      for (const by of repeat.kind === 'daily' || repeat.kind === 'days' ? [undefined, '10:00', '02:00'] : [undefined])
        for (const remind of [undefined, ['21:30'], ...(repeat.kind === 'none' ? [[`${day(2)}T20:00`]] : [])])
          for (const stakes of ['must', 'flexible'] as const)
            out.push({ title: `q${i++}`, repeat, extra: { due, byTime: by, remindAt: remind, stakes, ...(repeat.kind === 'none' && due ? { deadline: new Date(`${due}T17:00`).getTime() } : {}) } });
  return out;
}

function run(startIso: string, dayStartHour: number, seed: number) {
  const start = new Date(startIso);
  vi.setSystemTime(start);
  st().resetAll();
  st().createHero('Kenny', app, 'mage');
  for (const t of Object.values(st().tasks)) st().deleteTask(t.id);
  useStore.setState((x) => ({ hero: { ...x.hero!, gold: { ...x.hero!.gold, test: 1e6 } } }));
  st().updateSettings({ dayStartHour, weekStart: 1 });
  const lists = visibleLists(st());
  const daily = lists.find((l) => l.type === 'daily')!;
  const quests = lists.find((l) => l.type === 'quests')!;
  const ids: string[] = [];
  for (const s of setups(start)) {
    st().addTask((s.repeat.kind === 'none' ? quests : daily).id, s.title);
    const id = Object.values(st().tasks).find((t) => t.title === s.title && !t.deleted)!.id;
    st().updateTask(id, { repeat: s.repeat, ...s.extra, createdAt: start.getTime() - 30 * 86_400_000 });
    ids.push(id);
  }
  const rand = rng(seed);
  const problems: string[] = [];
  // ticks done in time: [task, window end]
  const inTime = new Set<string>();
  let now = start.getTime();
  const stop = now + 10 * 86_400_000;
  while (now < stop) {
    now += (1 + Math.floor(rand() * 4)) * 3600_000 + Math.floor(rand() * 60) * 60_000;
    vi.setSystemTime(now);
    const cfg = st().settings;
    // the player: ticks a few quests, now and then takes one back, answers what was asked
    for (const id of ids) {
      const task = st().tasks[id];
      if (!task || task.deleted) continue;
      const r = rand();
      if (!isDone(task, now, cfg) && r < 0.25) {
        st().toggleTask(id);
        const w = windowOf(st().tasks[id], now, cfg);
        if (w && now <= w.end && st().tasks[id].repeat.kind !== 'none') inTime.add(`${id}@${w.end}`);
      } else if (isDone(task, now, cfg) && r > 0.985 && task.repeat.kind !== 'none') {
        st().toggleTask(id); // taken back
        const w = windowOf(st().tasks[id], now, cfg);
        if (w) inTime.delete(`${id}@${w.end}`);
      }
    }
    st().checkDeadlines();
    for (const id of ids) {
      const task = st().tasks[id];
      if (task?.pendingMiss && rand() < 0.5) st().resolveMiss(id, 'missed');
    }
    // what is shown and planned, against what is done
    const s = st();
    const sec = todaySections(s.lists, s.tasks, now, cfg);
    const open = new Set([...sec.reminders, ...sec.overdue, ...sec.dueToday, ...sec.routine, ...sec.week].map((t) => t.id));
    const timed = new Map(timedQuests(s.lists, s.tasks, now, cfg).map((e) => [e.task.id, e]));
    const alarms = alarmsFor({ hero: s.hero, lists: s.lists, tasks: s.tasks, accountId: s.accountId }, now, cfg, DEFAULT_PUSH_PREFS);
    for (const id of ids) {
      const task = s.tasks[id];
      const done = isDone(task, now, cfg) || (task.repeat.kind === 'none' && !!task.doneFor);
      const where = `${task.title} ${JSON.stringify(task.repeat)} due=${task.due ?? '-'} by=${task.byTime ?? '-'} at ${new Date(now).toString().slice(0, 21)}`;
      if (task.repeat.kind !== 'none' && dueChip(task, done, now, cfg)) problems.push(`repeating quest shows a due chip: ${where}`);
      if (!done) continue;
      if (dueChip(task, done, now, cfg)?.late) problems.push(`done but "Overdue": ${where}`);
      if (open.has(id)) problems.push(`done but still listed as to-do in Today: ${where}`);
      if (leftLabel(task, now, cfg)) problems.push(`done but a countdown shows: ${where}`);
      if (reminderState(task, now, cfg) !== 'none') problems.push(`done but its reminder flashes: ${where}`);
      const e = timed.get(id);
      if (e && (e.late || e.at < now)) problems.push(`done but late in Timed: ${where}`);
      const w = windowOf(task, now, cfg);
      for (const a of alarms) {
        if (!a.key.includes(id)) continue;
        if (task.repeat.kind === 'none') problems.push(`done one-off still gets "${a.key.split(':')[0]}": ${where}`);
        else if (w && (a.key === `missed:${id}@${w.end}` || a.key === `warn:${id}@${w.end}`)) problems.push(`done but "${a.key.split(':')[0]}" planned for this window: ${where}`);
        else if (a.key.startsWith(`remind:${id}@`) && periodKey(task.repeat, Number(a.key.split('@')[1]), cfg) === periodKey(task.repeat, now, cfg))
          problems.push(`done but a reminder is planned for this period: ${where}`);
      }
    }
  }
  // a window ticked in time is never charged
  for (const key of Object.keys(st().hero!.penalties ?? {})) {
    if (inTime.has(key) && !(st().hero!.refunds?.[key] ?? 0)) problems.push(`charged for a window ticked in time: ${key}`);
  }
  return [...new Set(problems)];
}

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

describe('deep dig: what is shown agrees with what is done', () => {
  for (const [start, dayStart, seed] of [
    ['2026-10-26T08:00', 0, 1],
    ['2026-10-29T08:00', 4, 2], // across Nov 1 (US clocks go back)
    ['2027-03-05T08:00', 0, 3], // across Mar 8 (US clocks go forward)
    ['2026-12-01T08:00', 4, 4],
  ] as const) {
    it(`from ${start}, day start ${dayStart}:00`, () => {
      const problems = run(start, dayStart, seed);
      expect(problems.slice(0, 15)).toEqual([]);
    }, 120_000);
  }
});
