import { useId, useState } from 'react';
import { useStore, visibleLists } from '../../state/store';
import { DIFFICULTY, taskXp, heroLevel } from '../../game/progression';
import { iconFor, firstEmoji } from '../../pixel/iconGen';
import { AISLES } from '../../pixel/keywords';
import { lastDoneAt, todayKey } from '../../core/time';
import { deadlineOf, stakesOf } from '../../game/deadlines';
import { MAX_REMINDERS, parseDated } from '../../game/reminders';
import type { Difficulty, Repeat, Task } from '../../core/types';
import { PxImg, Sheet, themeStyle } from '../components/common';
import { sfx } from '../../audio/sfx';
import { takeOffList } from '../groceries';
import { t, getLang, locale } from '../../i18n';

const QUICK_ICONS = ['⭐', '🔥', '💼', '🏠', '🧹', '🛒', '📚', '🏋️', '💊', '🐶', '🎮', '🎁', '💰', '📞', '✈️', '🍳', '🧺', '🌱'];
/** Day buttons, Sunday first: one letter in English (S M T W T F S); Turkish one-letter days clash (P P S Ç P C C), so it shows short names. */
const dayLetters = () =>
  [0, 1, 2, 3, 4, 5, 6].map((i) => new Date(2024, 0, 7 + i).toLocaleDateString(locale(), { weekday: getLang() === 'tr' ? 'short' : 'narrow' }));

type RepeatKind = Repeat['kind'];

export default function TaskEditSheet({ taskId, onClose }: { taskId: string; onClose: () => void }) {
  const s = useStore();
  const task = s.tasks[taskId];
  const list = task ? s.lists[task.listId] : undefined;
  const [orig] = useState<Task | undefined>(task);
  const [draft, setDraft] = useState<Task | undefined>(task);
  const [emojiText, setEmojiText] = useState(task?.icon ?? '');
  const [everyText, setEveryText] = useState<string | null>(null);
  if (!task || !draft || !list || !orig) return null;

  const level = s.hero ? heroLevel(s.hero).level : 1;
  const supply = list.type === 'supply';
  const lists = visibleLists(s);
  const patch = (p: Partial<Task>) => setDraft((d) => (d ? { ...d, ...p } : d));
  const setRepeat = (kind: RepeatKind) => {
    const cfg = s.settings;
    const r: Repeat =
      kind === 'days'
        ? { kind, days: draft.repeat.kind === 'days' ? draft.repeat.days : [1, 3, 5] }
        : kind === 'interval'
          ? { kind, every: draft.repeat.kind === 'interval' ? draft.repeat.every : 2, anchor: todayKey(Date.now(), cfg) }
          : { kind };
    patch({ repeat: r });
  };

  // "Every [n] days": the words around the number box, in the language's order
  const everyParts = t('Every {n} days').split('{n}').map((w) => w.trim());

  const save = () => {
    // only write fields this sheet edits and that actually changed, so a completion that synced in
    // from a party member while the sheet was open isn't reverted
    const edited: Partial<Task> = {
      title: draft.title.trim() || orig.title,
      notes: draft.notes,
      difficulty: draft.difficulty,
      repeat: draft.repeat,
      due: draft.due,
      deadline: draft.deadline,
      deadlineSetAt: draft.deadlineSetAt,
      askedAt: draft.askedAt,
      deadlineOutcome: draft.deadlineOutcome,
      byTime: draft.byTime,
      remindAt: draft.remindAt,
      stakes: draft.stakes,
      qty: draft.qty,
      aisle: draft.aisle,
      staple: draft.staple,
      icon: emojiText.trim() ? firstEmoji(emojiText) ?? undefined : undefined,
    };
    const patch: Partial<Task> = {};
    for (const [k, v] of Object.entries(edited) as [keyof Task, unknown][])
      if (JSON.stringify(v) !== JSON.stringify(orig[k])) (patch as Record<string, unknown>)[k] = v;
    if (Object.keys(patch).length) s.updateTask(orig.id, patch);
    if (draft.listId !== orig.listId) s.moveTask(orig.id, draft.listId);
    sfx.pop();
    onClose();
  };

  return (
    <Sheet onClose={onClose} style={themeStyle(list.theme)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <PxImg src={iconFor(draft.title, firstEmoji(emojiText) ?? undefined)} size={44} />
          <div className="win-title">{supply ? t('Edit item') : t('Edit quest')}</div>
        </div>

        <Field label={t('Title')}>
          <input className="text-in" value={draft.title} onChange={(e) => patch({ title: e.target.value })} aria-label={t('Title')} />
        </Field>

        <Field label={t('Icon (auto, or pick / type any emoji)')}>
          <button type="button" className={`pill ${!emojiText ? 'sel' : ''}`} aria-pressed={!emojiText} onClick={() => setEmojiText('')}>
            {t('Auto')}
          </button>
          {QUICK_ICONS.map((e) => (
            <button type="button" key={e} className={`pill ${emojiText === e ? 'sel' : ''}`} aria-pressed={emojiText === e} style={{ padding: 3 }} onClick={() => setEmojiText(e)} aria-label={e}>
              <PxImg src={iconFor('', e)} size={26} />
            </button>
          ))}
          <input className="text-in" style={{ maxWidth: 120 }} value={emojiText} onChange={(e) => setEmojiText(e.target.value)} placeholder="😀" aria-label={t('Custom emoji')} />
        </Field>

        {supply ? (
          <>
            <Field label={t('Quantity')}>
              <input className="text-in" style={{ maxWidth: 140 }} value={draft.qty ?? ''} onChange={(e) => patch({ qty: e.target.value || undefined })} placeholder={t('e.g. 2, 1kg')} />
            </Field>
            <Field label={t('Aisle')}>
              {Object.entries(AISLES)
                .sort((a, b) => a[1].order - b[1].order)
                .map(([k, a]) => (
                  <button type="button" key={k} className={`pill ${(draft.aisle ?? 'other') === k ? 'sel' : ''}`} aria-pressed={(draft.aisle ?? 'other') === k} onClick={() => patch({ aisle: k })}>
                    {t(a.name)}
                  </button>
                ))}
            </Field>
            <Field label={t('Staple (restock button re-adds it)')}>
              {[true, false].map((v) => (
                <button type="button" key={String(v)} className={`pill ${!!draft.staple === v ? 'sel' : ''}`} aria-pressed={!!draft.staple === v} onClick={() => patch({ staple: v })}>
                  {v ? t('Staple ★') : t('No')}
                </button>
              ))}
            </Field>
          </>
        ) : (
          <>
            <Field label={t("Difficulty (set automatically from the name; change it if it's off)")}>
              {DIFFICULTY.map((d, i) => (
                <button type="button" key={d.name} className={`pill ${draft.difficulty === i ? 'sel' : ''}`} aria-pressed={draft.difficulty === i} onClick={() => patch({ difficulty: i as Difficulty })}>
                  {t(d.name)} <span style={{ opacity: 0.7, fontSize: 13 }}>+{taskXp(level, i as Difficulty)}xp</span>
                </button>
              ))}
            </Field>
            <Field label={t('Repeat')}>
              {(
                [
                  ['none', t('Never')],
                  ['daily', t('Daily')],
                  ['days', t('Some days')],
                  ['weekly', t('Weekly')],
                  ['monthly', t('Monthly')],
                  ['interval', t('Every N days')],
                ] as [RepeatKind, string][]
              ).map(([k, label]) => (
                <button type="button" key={k} className={`pill ${draft.repeat.kind === k ? 'sel' : ''}`} aria-pressed={draft.repeat.kind === k} onClick={() => setRepeat(k)}>
                  {label}
                </button>
              ))}
              {draft.repeat.kind === 'days' && (
                <div style={{ display: 'flex', gap: 6, width: '100%', marginTop: 4 }}>
                  {dayLetters().map((l, i) => {
                    const r = draft.repeat as Extract<Repeat, { kind: 'days' }>;
                    const on = r.days.includes(i);
                    return (
                      <button
                        type="button"
                        key={i}
                        className={`pill ${on ? 'sel' : ''}`} aria-pressed={on}
                        style={{ width: 38 }}
                        onClick={() => {
                          const days = on ? r.days.filter((d) => d !== i) : [...r.days, i].sort();
                          if (days.length) patch({ repeat: { kind: 'days', days } });
                        }}
                      >
                        {l}
                      </button>
                    );
                  })}
                </div>
              )}
              {draft.repeat.kind === 'interval' && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', marginTop: 4, fontSize: 15 }}>
                  {everyParts[0]}
                  <input
                    className="text-in"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={365}
                    style={{ maxWidth: 80 }}
                    value={everyText ?? String(draft.repeat.every)}
                    onChange={(e) => {
                      // keep the raw text while typing (so it can be cleared); clamp into the draft
                      setEveryText(e.target.value);
                      const n = Math.max(1, Math.min(365, Math.round(Number(e.target.value)) || 1));
                      const r = draft.repeat as Extract<Repeat, { kind: 'interval' }>;
                      patch({ repeat: { ...r, every: n } });
                    }}
                    onBlur={() => setEveryText(null)}
                  />
                  {everyParts[1]}
                </label>
              )}
            </Field>
            <DueField draft={draft} patch={patch} />
            <RemindAt draft={draft} patch={patch} />
            <TimeLimit draft={draft} patch={patch} />
            {lastDoneAt(draft) !== null && (
              <Field label={t('Last done')}>
                <span>
                  ✓ {lastDoneLabel(lastDoneAt(draft)!)}
                  {draft.timesDone > 0 && <span className="muted"> · {t('{n}× in total', { n: draft.timesDone })}</span>}
                </span>
              </Field>
            )}
            <Field label={t('Notes')}>
              <textarea className="text-in" rows={3} aria-label={t('Notes')} value={draft.notes ?? ''} onChange={(e) => patch({ notes: e.target.value || undefined })} style={{ width: '100%', resize: 'vertical' }} />
            </Field>
          </>
        )}

        <Field label={t('List')}>
          {lists.map((l) => (
            <button type="button" key={l.id} className={`pill ${draft.listId === l.id ? 'sel' : ''}`} aria-pressed={draft.listId === l.id} onClick={() => patch({ listId: l.id })}>
              {l.name}
            </button>
          ))}
        </Field>

        <div className="sheet-actions">
          {supply && !task.doneFor ? (
            // on the shopping list: take it off without buying it (undo-able, so no confirm)
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                onClose();
                takeOffList(task);
              }}
            >
              {t('Remove')}
            </button>
          ) : (
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                if (confirm(supply ? t('Forget "{title}" completely?', { title: task.title }) : t('Delete "{title}"?', { title: task.title }))) {
                  s.deleteTask(task.id);
                  sfx.uncheck();
                  onClose();
                }
              }}
            >
              {supply ? t('Forget') : t('Delete')}
            </button>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn ghost" onClick={onClose}>
              {t('Cancel')}
            </button>
            <button className="btn" type="submit">
              {t('Save')}
            </button>
          </div>
        </div>
      </form>
    </Sheet>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const dayOf = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
/** A date (YYYY-MM-DD) and a time (HH:MM) in local time, as ms. */
const at = (date: string, time: string) => {
  const [y, m, d] = date.split('-').map(Number);
  const [h, min] = time.split(':').map(Number);
  return new Date(y, m - 1, d, h, min).getTime();
};

/**
 * The due date, plus an optional time for one-off quests. A one-off quest with a due date gets a countdown
 * bar up to it (the end of that day, or the time given) and is asked about once it has passed.
 */
function DueField({ draft, patch }: { draft: Task; patch: (p: Partial<Task>) => void }) {
  const once = draft.repeat.kind === 'none';
  // an exact time is kept only while it is on the due date (an older deadline from elsewhere is shown as its date)
  const date = draft.due ?? (once && draft.deadline ? dayOf(draft.deadline) : '');
  const time = once && draft.deadline && dayOf(draft.deadline) === date ? hhmm(draft.deadline) : '';
  // a new due date or time starts a new countdown and a new "did you do it?"
  const set = (due: string, t: string) =>
    patch({
      due: due || undefined,
      deadline: once && due && t ? at(due, t) : undefined,
      deadlineSetAt: due ? Date.now() : undefined,
      askedAt: undefined,
      deadlineOutcome: undefined,
    });
  return (
    <Field label={once ? t('Due (a countdown bar runs until then)') : t('Due date (first time only)')}>
      <input className="text-in" type="date" aria-label={t('Due date')} style={{ flex: '1 1 200px', minWidth: 190, maxWidth: 240 }} value={date} onChange={(e) => set(e.target.value, time)} />
      {once && date && (
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 15 }}>
          {t('by')}
          <input className="text-in" type="time" aria-label={t('Due time (optional)')} style={{ minWidth: 130, maxWidth: 160 }} value={time} onChange={(e) => set(date, e.target.value)} />
        </label>
      )}
      {date && (
        <button type="button" className="pill" onClick={() => set('', '')}>
          {t('Clear')}
        </button>
      )}
    </Field>
  );
}

/** A daily "done by" time (daily quests), and what missing the due time costs. */
/** "Nov 22, 9:41 PM": when a quest was last done. */
export function lastDoneLabel(at: number): string {
  const d = new Date(at);
  return `${d.toLocaleDateString(locale(), { month: 'short', day: 'numeric' })}, ${d.toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' })}`;
}

/** A local date and time as the value of a datetime-local input ("2026-11-20T20:00"). */
const localStamp = (ms: number) => {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

/**
 * "Remind me at": up to three reminders, a notification each and no deadline of their own. Times of day on
 * repeating quests; a date and time, before the deadline, on a one-off quest with a deadline.
 */
function RemindAt({ draft, patch }: { draft: Task; patch: (p: Partial<Task>) => void }) {
  const cfg = useStore((s) => s.settings);
  const times = draft.remindAt ?? [];
  const set = (next: string[]) => patch({ remindAt: next.length ? next : undefined });
  const once = draft.repeat.kind === 'none';
  const end = once ? deadlineOf(draft, cfg) : null;
  // one-off quests: a date and time (it happens once); repeating ones: a time of day
  const dated = once;
  // a first reminder a day before the deadline (or in an hour, when that is sooner); no deadline: in an hour
  const suggest = () => {
    const hour = Math.ceil((Date.now() + 3600_000) / 900_000) * 900_000;
    return localStamp(end === null ? hour : Math.max(hour, Math.min(end - 86_400_000, end - 3600_000)));
  };
  return (
    <Field
      label={
        end !== null
          ? t('Remind me before the deadline (a notification)')
          : once
            ? t('Remind me on (a date and time, a notification)')
            : t('Remind me at (a time of day, every time it is due)')
      }
    >
      {times.map((v, i) => {
        const at = parseDated(v);
        const bad = at !== null && (!once || (end !== null && at >= end));
        return (
          <span key={i} className="remind-time">
            <input
              className="text-in"
              type={at !== null || (dated && !v) ? 'datetime-local' : 'time'}
              aria-label={t('Reminder {n}', { n: i + 1 })}
              style={{ maxWidth: at !== null ? 220 : 140 }}
              {...(at !== null && end !== null ? { max: localStamp(end - 60_000) } : {})}
              value={v}
              onChange={(e) => set(times.map((x, j) => (j === i ? e.target.value : x)).filter(Boolean))}
            />
            <button type="button" className="pill" aria-label={t('Remove reminder')} onClick={() => set(times.filter((_, j) => j !== i))}>
              ✕
            </button>
            {bad && <span className="overdue small">{!once ? t('A repeating quest takes a time of day') : t('Must be before the deadline')}</span>}
          </span>
        );
      })}
      {times.length < MAX_REMINDERS && (end === null || end > Date.now()) && (
        <button type="button" className="pill" onClick={() => set([...times, dated ? suggest() : times.length ? '21:30' : '09:00'])}>
          {times.length ? t('+ another time') : t('🔔 Add a reminder')}
        </button>
      )}
    </Field>
  );
}

function TimeLimit({ draft, patch }: { draft: Task; patch: (p: Partial<Task>) => void }) {
  const once = draft.repeat.kind === 'none';
  const hasLimit = once ? !!(draft.due || draft.deadline) : true;
  const everyDay = draft.repeat.kind === 'daily' || draft.repeat.kind === 'days';
  const byEnd =
    { weekly: t("If it isn't done by the end of the week"), monthly: t("If it isn't done by the end of the month"), interval: t("If it isn't done by the end of the period") }[
      draft.repeat.kind as string
    ] ?? t("If it isn't done by the end of the day");
  return (
    <>
      {everyDay && (
        <Field label={t('Done by (time of day; empty = by the end of the day)')}>
          <input
            className="text-in"
            type="time"
            aria-label={t('Done by')}
            style={{ maxWidth: 140 }}
            value={draft.byTime ?? ''}
            onChange={(e) => patch({ byTime: e.target.value || undefined })}
          />
          {draft.byTime && (
            <button type="button" className="pill" onClick={() => patch({ byTime: undefined })}>
              {t('Clear')}
            </button>
          )}
        </Field>
      )}
      {hasLimit && (
        <Field label={once ? t('If you miss it') : everyDay && draft.byTime ? t("If it isn't done by {time}", { time: draft.byTime }) : byEnd}>
          {(
            [
              ['none', t('Nothing')],
              ['flexible', t('Flexible · small loss')],
              ['must', t('Must do · it hurts')],
            ] as const
          ).map(([k, label]) => (
            // repeating quests are flexible unless set otherwise; tapping the pill already shown changes nothing
            <button type="button" key={k} className={`pill ${(stakesOf(draft) ?? 'none') === k ? 'sel' : ''}`} aria-pressed={(stakesOf(draft) ?? 'none') === k} onClick={() => (stakesOf(draft) ?? 'none') !== k && patch({ stakes: k })}>
              {label}
            </button>
          ))}
        </Field>
      )}
    </>
  );
}

/** A labelled row of controls; the label names the group for screen readers (inputs also carry their own). */
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <div style={{ padding: '10px 0', borderBottom: '2px dashed rgba(255,255,255,.08)' }}>
      <div id={id} className="pixel" style={{ fontSize: 8, color: 'var(--muted)', marginBottom: 8, lineHeight: 1.5 }}>
        {label}
      </div>
      <div role="group" aria-labelledby={id} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        {children}
      </div>
    </div>
  );
}
