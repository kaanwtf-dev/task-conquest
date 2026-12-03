import { describe, expect, it } from 'vitest';
import type { Task, TaskList } from '../core/types';
import { dateKey, msUntilReset } from '../core/time';
import { timedQuests } from './timed';
import { upcomingReminders } from '../game/reminders';

const cfg = { dayStartHour: 0, weekStart: 1 };
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m).getTime(); // November 2026
const lists: Record<string, TaskList> = {
  Q: { id: 'Q', name: 'Q', type: 'quests', theme: 'forest', skill: 'lore', color: '', order: 0, createdAt: 1, updatedAt: 1 } as TaskList,
  D: { id: 'D', name: 'D', type: 'daily', theme: 'forest', skill: 'lore', color: '', order: 0, createdAt: 1, updatedAt: 1 } as TaskList,
  G: { id: 'G', name: 'G', type: 'supply', theme: 'forest', skill: 'lore', color: '', order: 0, createdAt: 1, updatedAt: 1 } as TaskList,
};
const task = (id: string, listId: string, extra: Partial<Task> = {}): Task =>
  ({ id, listId, title: id, difficulty: 2, repeat: { kind: 'daily' }, order: 0, createdAt: 1, updatedAt: 1, timesDone: 0, ...extra }) as Task;

describe('the Timed view', () => {
  it('lists only quests with a clock on them, late first, then soonest', () => {
    const tasks = Object.fromEntries(
      [
        task('rent', 'Q', { repeat: { kind: 'none' }, deadline: at(20, 17) }),
        task('invoice', 'Q', { repeat: { kind: 'none' }, deadline: at(16, 18) }), // already late
        task('meds', 'D', { byTime: '10:00' }),
        task('mag', 'D', { remindAt: ['21:30'], stakes: 'none' }),
        task('floss', 'D'), // a plain daily: not timed
        task('milk', 'G'), // groceries: never
        task('paid', 'Q', { repeat: { kind: 'none' }, deadline: at(18, 9), doneFor: 'once' }), // done
      ].map((t) => [t.id, t]),
    );
    const list = timedQuests(lists, tasks, at(17, 12), cfg);
    expect(list.map((e) => e.task.id)).toEqual(['invoice', 'meds', 'mag', 'rent']);
    expect(list[0].late).toBe(true);
    // meds was due by 10:00 today: late too, but after the older one
    expect(list[1]).toMatchObject({ kind: 'by', late: true, at: at(17, 10) });
    expect(list[2]).toMatchObject({ kind: 'reminder', at: at(17, 21, 30) });
  });

  it('a "done by" daily done today shows tomorrow\'s', () => {
    const meds = task('meds', 'D', { byTime: '10:00', doneFor: dateKey(new Date(2026, 10, 17)), doneAt: at(17, 9) });
    expect(timedQuests(lists, { meds }, at(17, 12), cfg)[0]).toMatchObject({ at: at(18, 10), late: false });
  });
});

describe('clock-change days', () => {
  it('"resets in" counts to the day start by the wall clock (US summer time ends Nov 1)', () => {
    if (new Date(2026, 10, 1, 12).getTimezoneOffset() === new Date(2026, 10, 2, 12).getTimezoneOffset()) return; // only where the clocks change
    const ms = msUntilReset({ kind: 'daily' }, new Date(2026, 10, 1, 12).getTime(), { dayStartHour: 4, weekStart: 1 })!;
    expect(new Date(new Date(2026, 10, 1, 12).getTime() + ms).getHours()).toBe(4);
  });
  it('"remind me at" fires every day across the night the clocks spring forward (Mar 8)', () => {
    const t = task('mag', 'D', { remindAt: ['23:30'], stakes: 'none' });
    const from = new Date(2026, 2, 7, 23, 45).getTime();
    const got = upcomingReminders(t, from, from + 3 * 86_400_000, cfg).map((x) => new Date(x).getDate());
    expect(got).toEqual([8, 9, 10]);
  });
});
