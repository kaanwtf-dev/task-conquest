// Tips and feedback: the "Support & feedback" box in Options, and a single, polite "enjoying it?" card on the
// quest screen for players who have been at it for a while.
import { useState } from 'react';
import { create } from 'zustand';
import { useStore } from '../../state/store';
import { fx } from '../../state/fx';

/** "I already tipped": no more tip cards, on any device (tipDone is synced), and a thank-you. */
const thanks = (update: (p: { tipDone: boolean }) => void) => {
  update({ tipDone: true });
  fx.emit({ type: 'toast', text: t('Thank you! 💛'), small: t('No more tip reminders.') });
};
import { streakDays } from '../../state/rewards';
import { streak } from '../../core/time';
import { sum } from '../../game/progression';
import { FEEDBACK_URL, TIP_URL } from '../../links';
import { useBackupDue } from './BackupWarning';
import { rich } from './common';
import { t } from '../../i18n';

/** After this many finished quests, on at least this many days, the card may ask, at a happy moment only. */
const TIP_AFTER_QUESTS = 25;
const TIP_AFTER_DAYS = 3;
const ASK_AGAIN_MS = 30 * 86_400_000;
/** How long after a happy moment the card may still show. */
const MOMENT_MS = 2 * 3600_000;

type Why = 'boss' | 'level' | 'streak';
/**
 * The last happy moment on this device (a boss slain, a level up, a streak reaching a multiple of 7 days):
 * people tip when they feel good. A missed quest after it cancels it.
 */
export const useTipMoment = create<{ at: number; why: Why | null; streakDay: string | null }>(() => ({ at: 0, why: null, streakDay: null }));
fx.on((e) => {
  const now = Date.now();
  if (e.type === 'bossDefeated') useTipMoment.setState({ at: now, why: 'boss' });
  else if (e.type === 'levelUp') useTipMoment.setState({ at: now, why: 'level' });
  else if (e.type === 'missed' || e.type === 'hurt') useTipMoment.setState({ at: 0, why: null });
  else if (e.type === 'kill') {
    const s = useStore.getState();
    if (!s.hero) return;
    const n = streak(streakDays(s.hero), now, s.settings);
    const day = new Date(now).toDateString();
    // once, on the day the streak reaches 7, 14, 21...
    if (n >= 7 && n % 7 === 0 && useTipMoment.getState().streakDay !== day) useTipMoment.setState({ at: now, why: 'streak', streakDay: day });
  }
});

export const openLink = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');

/** Near the top of Options: one slim "💛 Support Kaan" row that opens the full box. */
export function SupportRow() {
  const [open, setOpen] = useState(false);
  if (!TIP_URL && !FEEDBACK_URL) return null;
  return (
    <>
      <button className="win support-row" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>💛 {t('Support Kaan')}</span>
        <span className="muted small">{open ? '▲' : t('tips & feedback ▼')}</span>
      </button>
      {open && <SupportBox bare />}
    </>
  );
}

export function SupportBox({ bare }: { bare?: boolean } = {}) {
  const update = useStore((s) => s.updateSettings);
  const tipped = useStore((s) => !!s.settings.tipDone);
  if (!TIP_URL && !FEEDBACK_URL) return null;
  return (
    <>
      {!bare && <div className="section-label">{t('Support & feedback')}</div>}
      <div className="win support">
        <p>
          {rich(t('Task Conquest is made by one person, Kaan, and is {free}. Found a bug or got an idea? Tell me! Tips pay for the servers and keep new bosses, gear and features coming. ⚔️💛'), {
            free: <b>{t('free, with no ads and no subscriptions')}</b>,
          })}
        </p>
        <div className="support-actions">
          {TIP_URL && (
            <button
              className="btn"
              onClick={() => {
                update({ tipDone: true });
                openLink(TIP_URL);
              }}
            >
              <span className="btn-emoji">☕</span> {t('Tip the developer')}
            </button>
          )}
          {TIP_URL && !tipped && (
            <button className="btn ghost" onClick={() => thanks(update)}>
              {t('I already tipped 💛')}
            </button>
          )}
          {FEEDBACK_URL && (
            <button className="btn ghost" onClick={() => openLink(FEEDBACK_URL)}>
              <span className="btn-emoji">💬</span> {t('Send feedback')}
            </button>
          )}
        </div>
      </div>
    </>
  );
}

/** Asks once a player clearly enjoys the game; "Later" waits a month, a tip or "No thanks" ends it. */
export function TipNudge() {
  const done = useStore((s) => (s.hero ? sum(s.hero.tasksDone) : 0));
  const days = useStore((s) => s.hero?.activeDays.length ?? 0);
  const askedAt = useStore((s) => s.settings.tipAskedAt ?? 0);
  const finished = useStore((s) => !!s.settings.tipDone);
  const update = useStore((s) => s.updateSettings);
  const backupDue = useBackupDue();
  const moment = useTipMoment();
  const streakNow = useStore((s) => (s.hero ? streak(streakDays(s.hero), Date.now(), s.settings) : 0));
  if (!TIP_URL || finished || backupDue || done < TIP_AFTER_QUESTS || days < TIP_AFTER_DAYS || Date.now() - askedAt < ASK_AGAIN_MS) return null;
  if (!moment.why || Date.now() - moment.at > MOMENT_MS) return null;
  const cheer = moment.why === 'boss' ? t('Boss down! 🎉') : moment.why === 'level' ? t('Level up! 🎉') : t('{n}-day streak! 🔥', { n: streakNow });
  return (
    <div className="win push-invite tip-nudge" role="region" aria-label={t('Support the developer')}>
      <div className="push-invite-icon" aria-hidden>
        ☕
      </div>
      <div className="push-invite-text">
        <b>
          {cheer} {t('Enjoying Task Conquest?')}
        </b>
        <span>{t("{n} quests slain! It's free and ad-free, made by one dev, Kaan. A small tip keeps it that way.", { n: done })}</span>
      </div>
      <div className="push-invite-actions">
        <button
          className="btn small"
          onClick={() => {
            update({ tipDone: true });
            openLink(TIP_URL);
          }}
        >
          {t('Tip')} <span className="btn-emoji">☕</span>
        </button>
        <button className="btn ghost small" onClick={() => update({ tipAskedAt: Date.now() })}>
          {t('Later')}
        </button>
        <button className="link-btn" style={{ fontSize: 13 }} onClick={() => thanks(update)}>
          {t('I already tipped 💛')}
        </button>
        <button className="link-btn" style={{ fontSize: 13 }} onClick={() => update({ tipDone: true })}>
          {t('No thanks')}
        </button>
      </div>
    </div>
  );
}
