// The "Timed" view: every open quest with a clock on it (a deadline or due date, a daily "done by" time, or a
// reminder), at its next moment, soonest first. Plain dailies and weeklies (no time of their own) stay out.
import type { Task, TaskList } from '../core/types';
import { isDone, logicalDate, type TimeCfg } from '../core/time';
import { activeOn, byTimeOf, deadlineOf, windowOf } from '../game/deadlines';
import { hasReminders, reminderState, upcomingReminders } from '../game/reminders';

export interface TimedEntry {
  task: Task;
  /** the quest's next moment: when its time is up, or its next reminder */
  at: number;
  kind: 'deadline' | 'by' | 'reminder';
  /** time is up (or its reminder has come) and it is still not done */
  late: boolean;
}

const DAY = 86_400_000;

/** The next "done by" window end of a daily quest that is not done yet, from now on (up to a week ahead). */
function nextBy(task: Task, now: number, cfg: TimeCfg): { end: number; late: boolean } | null {
  const d = logicalDate(now, cfg);
  for (let i = 0; i < 8; i++) {
    // one logical day at a time (not 24-hour steps: a day is not always 24 hours)
    const probe = i === 0 ? now : new Date(d.getFullYear(), d.getMonth(), d.getDate() + i, cfg.dayStartHour, 30).getTime();
    if (!activeOn(task, probe, cfg)) continue;
    const w = windowOf(task, probe, cfg);
    if (!w) return null;
    if (isDone(task, probe, cfg)) continue;
    // today's window already over and not done: time is up
    if (i === 0 && w.end <= now) return { end: w.end, late: true };
    if (w.end > now) return { end: w.end, late: false };
  }
  return null;
}

export function timedQuests(lists: Record<string, TaskList>, tasks: Record<string, Task>, now: number, cfg: TimeCfg): TimedEntry[] {
  const out: TimedEntry[] = [];
  for (const task of Object.values(tasks)) {
    const l = lists[task.listId];
    if (task.deleted || !l || l.deleted || l.type === 'supply') continue;
    const candidates: TimedEntry[] = [];
    if (task.repeat.kind === 'none') {
      if (task.doneFor) continue;
      const end = deadlineOf(task, cfg);
      if (end !== null) candidates.push({ task, at: end, kind: 'deadline', late: end <= now });
    } else if (byTimeOf(task) !== null) {
      const n = nextBy(task, now, cfg);
      if (n) candidates.push({ task, at: n.end, kind: 'by', late: n.late });
    }
    if (hasReminders(task, cfg)) {
      // a reminder that has come and still waits counts as now; else the next one coming
      if (reminderState(task, now, cfg) === 'due') candidates.push({ task, at: now, kind: 'reminder', late: true });
      else {
        const [next] = upcomingReminders(task, now, now + 8 * DAY, cfg);
        if (next !== undefined) candidates.push({ task, at: next, kind: 'reminder', late: false });
      }
    }
    if (!candidates.length) continue;
    // one row per quest: what is late first, then the soonest
    candidates.sort((a, b) => Number(b.late) - Number(a.late) || a.at - b.at);
    out.push(candidates[0]);
  }
  return out.sort((a, b) => Number(b.late) - Number(a.late) || a.at - b.at || a.task.title.localeCompare(b.task.title));
}
