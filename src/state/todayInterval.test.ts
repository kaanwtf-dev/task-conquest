import { describe, expect, it } from 'vitest';
import type { Task, TaskList } from '../core/types';
import { todaySections } from './today';

const cfg = { dayStartHour: 0, weekStart: 1 };
const D = { id: 'D', name: 'D', type: 'daily', theme: 'forest', skill: 'lore', color: '', order: 0, createdAt: 1, updatedAt: 1 } as TaskList;
const plant = { id: 'p', listId: 'D', title: 'Water the plant', difficulty: 1, repeat: { kind: 'interval', every: 14, anchor: '2026-12-01' }, order: 0, createdAt: 1, updatedAt: 1, timesDone: 0 } as Task;
const at = (d: number, h = 12) => new Date(2026, 11, d, h).getTime(); // its stretch: Dec 1 - 14
const where = (now: number) => {
  const s = todaySections({ D }, { p: plant }, now, cfg);
  return s.routine.length ? 'routine' : s.week.length ? 'week' : 'off';
};

describe('"every N days" on Today', () => {
  it('off Today early in its stretch, "this week" in its last week, routine on its last day', () => {
    expect(where(at(5))).toBe('off');
    expect(where(at(8))).toBe('week');
    expect(where(at(13))).toBe('week');
    expect(where(at(14))).toBe('routine');
  });
});
