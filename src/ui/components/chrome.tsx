// App chrome: HUD, mobile tab bar, list chips, desktop sidebar.
import { useMemo, useState } from 'react';
import { titleLabel } from '../../game/achievements';
import { useShallow } from 'zustand/react/shallow';
import { useStore, visibleLists, listTasks, TODAY_ID, ALL_ID, TIMED_ID, type Tab } from '../../state/store';
import { timedQuests } from '../../state/timed';
import { useAttention } from '../../state/attention';
import { todaySections, todayRemaining } from '../../state/today';
import { heroGold, heroLevel, levelTitle } from '../../game/progression';
import { streak, isDone, isActiveToday } from '../../core/time';
import { useHeroLook } from '../../game/look';
import { streakDays } from '../../state/rewards';
import { iconFor } from '../../pixel/iconGen';
import { Bar, PxImg, Sheet, Ui, compact, portraitUrl, useNow } from './common';
import type { TaskList } from '../../core/types';
import type { UiSprite } from '../../pixel/sprites/ui';
import { sfx } from '../../audio/sfx';
import { t, tk } from '../../i18n';

export function Hud() {
  const hero = useStore((s) => s.hero)!;
  const cfg = useStore((s) => s.settings);
  const setTab = useStore((s) => s.setTab);
  const look = useHeroLook();
  const now = useNow();
  const { level, into, need } = heroLevel(hero);
  const gold = heroGold(hero);
  const st = streak(streakDays(hero), now, cfg);
  return (
    <header className="hud">
      <button className="icon-btn hud-portrait" onClick={() => setTab('hero')} aria-label={t('Hero')}>
        <PxImg src={portraitUrl(hero.appearance, look)} size={40} />
      </button>
      <div className="hud-mid">
        <div className="hud-name">
          <span className="lv">{t('Lv{level}', { level })}</span>
          <span className="hname" title={hero.name}>
            {hero.name}
          </span>
          <span className="title">{titleLabel(hero.title ?? levelTitle(level))}</span>
        </div>
        <Bar value={into} max={need} label={`${into}/${need} XP`} />
      </div>
      <div className="hud-stats">
        <span className="stat">
          <Ui name="coin" size={18} />
          {compact(gold)}
        </span>
        <span className="stat" title={t('Daily streak')}>
          <Ui name="flame" size={18} />
          {st}
        </span>
      </div>
    </header>
  );
}

const TABS: { id: Tab; label: string; icon: UiSprite }[] = [
  { id: 'quests', label: tk('Quests'), icon: 'scroll' },
  { id: 'hero', label: tk('Hero'), icon: 'helm' },
  { id: 'shop', label: tk('Shop'), icon: 'bag' },
  { id: 'party', label: tk('Party'), icon: 'party' },
  { id: 'settings', label: tk('Options'), icon: 'gear' },
];

export function TabBar() {
  const tab = useStore((s) => s.tab);
  const setTab = useStore((s) => s.setTab);
  const flags = useAttention();
  return (
    <nav className="tabbar">
      {TABS.map((tb) => (
        <button
          key={tb.id}
          className={`tab ${tab === tb.id ? 'active' : ''}`}
          aria-current={tab === tb.id ? 'page' : undefined}
          onClick={() => {
            sfx.tick();
            setTab(tb.id);
          }}
        >
          <Ui name={tb.icon} size={26} />
          {t(tb.label)}
          {flags[tb.id as keyof typeof flags] && <span className="tab-dot" role="img" aria-label={t('needs your attention')} />}
        </button>
      ))}
    </nav>
  );
}

function useListCounts(l: TaskList) {
  const now = useNow();
  // a string, so the chip re-renders only when its own count changes, not on every store update
  const key = useStore((s) => {
    const ts = listTasks(s, l.id);
    if (l.type === 'supply') return `${ts.filter((t) => !t.doneFor).length}|`;
    const active = ts.filter((t) => isActiveToday(t, now, s.settings));
    const done = active.filter((t) => isDone(t, now, s.settings)).length;
    return `${done}/${active.length}|${active.length > 0 && done === active.length ? 'done' : ''}`;
  });
  const [label, done] = key.split('|');
  return { label, done: done === 'done' };
}

function ChipItem({ l, active, onPick, className }: { l: TaskList; active: boolean; onPick: () => void; className: string }) {
  const c = useListCounts(l);
  return (
    <button className={`${className} ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined} style={{ ['--chip' as string]: l.color }} onClick={onPick}>
      <PxImg src={iconFor(l.name, l.icon)} size={className === 'chip' ? 24 : 26} />
      <span title={l.name}>{l.name}</span>
      <span className="count">{c.done ? '✓' : c.label}</span>
    </button>
  );
}

/** Remaining today-relevant tasks across all non-supply lists (same rules as the Today view). */
function useTodayCount(): number {
  const lists = useStore((s) => s.lists);
  const tasks = useStore((s) => s.tasks);
  const cfg = useStore((s) => s.settings);
  const now = useNow();
  return useMemo(() => todayRemaining(todaySections(lists, tasks, now, cfg)), [lists, tasks, cfg, now]);
}

function EverythingItem({ className, active, onPick }: { className: string; active: boolean; onPick: () => void }) {
  return (
    <button className={`${className} ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined} style={{ ['--chip' as string]: '#3a4a8a' }} onClick={onPick}>
      <PxImg src={iconFor('', '🗺️')} size={className === 'chip' ? 24 : 26} />
      <span>{t('Everything')}</span>
    </button>
  );
}

function TimedItem({ className, active, onPick }: { className: string; active: boolean; onPick: () => void }) {
  const now = useNow(60_000);
  const n = useStore((s) => timedQuests(s.lists, s.tasks, now, s.settings).filter((e) => e.late).length);
  return (
    <button className={`${className} ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined} style={{ ['--chip' as string]: '#8a5a1a' }} onClick={onPick}>
      <PxImg src={iconFor('', '⏳')} size={className === 'chip' ? 24 : 26} />
      <span>{t('Timed')}</span>
      {n > 0 && <span className="count">{n}</span>}
    </button>
  );
}

function TodayItem({ className, active, onPick }: { className: string; active: boolean; onPick: () => void }) {
  const n = useTodayCount();
  return (
    <button className={`${className} ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined} style={{ ['--chip' as string]: '#a02a3a' }} onClick={onPick}>
      <PxImg src={iconFor('', '⭐')} size={className === 'chip' ? 24 : 26} />
      <span>{t('Today')}</span>
      <span className="count">{n === 0 ? '✓' : n}</span>
    </button>
  );
}

const navState = (st: ReturnType<typeof useStore.getState>) => ({ lists: st.lists, activeListId: st.activeListId, tab: st.tab, setActiveList: st.setActiveList, setTab: st.setTab });

export function ListChips({ onNew }: { onNew: () => void }) {
  const s = useStore(useShallow(navState));
  const lists = useMemo(() => visibleLists(s), [s.lists]); // eslint-disable-line react-hooks/exhaustive-deps
  const [all, setAll] = useState(false);
  const pick = (id: string) => {
    sfx.tick();
    s.setActiveList(id);
    setAll(false);
  };
  return (
    <div className="chips">
      {/* every list at once, top to bottom: quicker than scrolling the chips sideways */}
      <button className="chip chip-all" onClick={() => (sfx.tick(), setAll(true))} aria-label={t('All lists')}>
        <span aria-hidden>☰</span>
      </button>
      {all && (
        <Sheet onClose={() => setAll(false)}>
          <div className="win-title">{t('Your lists')}</div>
          <div className="all-lists">
            <TodayItem className="all-item" active={s.activeListId === TODAY_ID} onPick={() => pick(TODAY_ID)} />
            <TimedItem className="all-item" active={s.activeListId === TIMED_ID} onPick={() => pick(TIMED_ID)} />
            <EverythingItem className="all-item" active={s.activeListId === ALL_ID} onPick={() => pick(ALL_ID)} />
            {lists.map((l) => (
              <ChipItem key={l.id} l={l} className="all-item" active={l.id === s.activeListId} onPick={() => pick(l.id)} />
            ))}
            <button
              className="all-item"
              onClick={() => {
                setAll(false);
                onNew();
              }}
            >
              <Ui name="plus" size={20} />
              <span>{t('New list')}</span>
            </button>
          </div>
        </Sheet>
      )}
      <TodayItem className="chip" active={s.activeListId === TODAY_ID} onPick={() => (sfx.tick(), s.setActiveList(TODAY_ID))} />
      <TimedItem className="chip" active={s.activeListId === TIMED_ID} onPick={() => (sfx.tick(), s.setActiveList(TIMED_ID))} />
      {lists.map((l) => (
        <ChipItem key={l.id} l={l} className="chip" active={l.id === s.activeListId} onPick={() => (sfx.tick(), s.setActiveList(l.id))} />
      ))}
      <button className="chip" onClick={onNew} aria-label={t('New list')}>
        <Ui name="plus" size={14} />
        <span>{t('New')}</span>
      </button>
    </div>
  );
}

export function Sidebar({ onNew }: { onNew: () => void }) {
  const s = useStore(useShallow(navState));
  const flags = useAttention();
  const lists = useMemo(() => visibleLists(s), [s.lists]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <aside className="side">
      <div style={{ padding: '18px 16px 6px' }}>
        <div className="pixel" style={{ fontSize: 16, color: '#ffd860', textShadow: '3px 3px 0 #140c1c' }}>
          {'TASK CONQUEST'}
        </div>
      </div>
      <div className="side-head">{t('Quest Lists')}</div>
      <div className="side-nav">
        <TodayItem className="side-item" active={s.tab === 'quests' && s.activeListId === TODAY_ID} onPick={() => (sfx.tick(), s.setActiveList(TODAY_ID))} />
        <TimedItem className="side-item" active={s.tab === 'quests' && s.activeListId === TIMED_ID} onPick={() => (sfx.tick(), s.setActiveList(TIMED_ID))} />
        <EverythingItem className="side-item" active={s.tab === 'quests' && s.activeListId === ALL_ID} onPick={() => (sfx.tick(), s.setActiveList(ALL_ID))} />
        {lists.map((l) => (
          <ChipItem
            key={l.id}
            l={l}
            className="side-item"
            active={s.tab === 'quests' && l.id === s.activeListId}
            onPick={() => (sfx.tick(), s.setActiveList(l.id))}
          />
        ))}
        <button className="side-item" onClick={onNew}>
          <Ui name="plus" size={16} /> {t('New list')}
        </button>
      </div>
      <div className="side-head">{t('Adventure')}</div>
      <div className="side-nav">
        {TABS.filter((tb) => tb.id !== 'quests').map((tb) => (
          <button key={tb.id} className={`side-item ${s.tab === tb.id ? 'active' : ''}`} aria-current={s.tab === tb.id ? 'page' : undefined} onClick={() => (sfx.tick(), s.setTab(tb.id))}>
            <Ui name={tb.icon} size={24} /> {t(tb.label)}
            {flags[tb.id as keyof typeof flags] && <span className="tab-dot" role="img" aria-label={t('needs your attention')} />}
          </button>
        ))}
      </div>
    </aside>
  );
}
