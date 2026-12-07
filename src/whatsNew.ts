// "What's new" notes, newest first. Each update that players should hear about adds an entry here (and,
// optionally, a small screenshot in public/whats-new/). Players see the newest entry once, the next time
// they open the app after updating; brand-new players don't (src/ui/components/WhatsNew.tsx).
// The title and items are marked with tk() and shown through t(): each needs a Turkish line in src/i18n/tr/.
import { tk } from './i18n';

export interface Release {
  version: string;
  date: string;
  title: string;
  items: string[];
  /** a small screenshot in public/whats-new/ */
  image?: string;
}

export const RELEASES: Release[] = [
  {
    version: '2.13',
    date: '2026-12-07',
    title: tk('No more false “Overdue”'),
    items: [
      tk('Fixed: a repeating quest that once had a due date kept saying “Overdue” forever, even right after you did it. Repeating quests now go by their countdown only.'),
      tk('Fixed: on such a quest, “time is up” was hidden too.'),
      tk('Due dates now read like “Overdue Dec 1” instead of “2026-12-01”.'),
      tk('Checked: a new test plays every kind of quest through days of ticks, take-backs and clock changes and makes sure nothing done ever shows as late, flashes, or gets a missed alarm or charge.'),
    ],
  },
  {
    version: '2.12',
    date: '2026-12-06',
    title: tk('See your hero while you make it'),
    items: [tk('Fixed: on phones, making a hero, the preview scrolled away while you picked skin, hair or class. It now stays pinned at the top, so every pick shows right away.')],
  },
  {
    version: '2.11',
    date: '2026-12-05',
    title: tk('Kinder tip reminders'),
    items: [
      tk('The tip card now only shows right after a boss falls, a level up or a 7-day streak, at most once a month, and never after a missed quest.'),
      tk('Already tipped? Tap “I already tipped 💛” and the tip cards stop for good, on all your devices.'),
      tk('Options: “💛 Support Kaan” now sits at the top as one slim row; tap it for tips and feedback.'),
    ],
  },
  {
    version: '2.10',
    date: '2026-12-05',
    title: tk('Today shows “every N days” quests when they are due'),
    items: [
      tk('An “every 14 days” quest no longer sits in Today for two weeks. It shows under “This week” once its last week starts, and in your routine on its last day.'),
    ],
  },
  {
    version: '2.9',
    date: '2026-12-03',
    title: tk('Timed quests, switches and fixes'),
    items: [
      tk('New “⏳ Timed” list: every quest with a deadline, a “done by” time or a reminder, soonest first. What is late sits on top.'),
      tk('Options › Reminders: switch deadline warnings, “time\'s up” and “remind me at” notifications on or off, each on its own.'),
      tk('Fixed: a reminder on a one-off quest had only a time, so it came back every day. It now takes a date and time, and its chip shows the day.'),
      tk('Fixed: switching off deadline notifications did nothing, and on the server it also silenced your reminders.'),
      tk('Fixed: countdowns showed an old time for a while after unlocking the phone.'),
      tk('Fixed: on the days the clocks change, “resets in” was an hour off and a reminder could skip a day.'),
      tk('Fixed: when a deadline passed while the list was open, its “15 min later” button only showed up later.'),
    ],
  },
  {
    version: '2.8',
    date: '2026-11-22',
    title: tk('When did I last do it?'),
    items: [
      tk('Every quest now shows when you last did it: “✓ Last done Nov 22, 9:41 PM”. It updates each time you tick it and stays after the day or week resets.'),
      tk('Ticked by mistake and took it back? It goes back to the time before.'),
    ],
  },
  {
    version: '2.7',
    date: '2026-11-17',
    title: tk('Reminders before a deadline'),
    items: [
      tk('A quest with a deadline can remind you on any date and time before it, not just on the day it is due. Up to three reminders, each with a notification.'),
      tk('A reminder after the deadline is not allowed: the editor says so.'),
      tk('Missed a deadline? The quest stays on top, flashing, until you tick it off.'),
    ],
  },
  {
    version: '2.6',
    date: '2026-11-11',
    title: tk('See which potions are working'),
    items: [tk('In the Hero tab\'s potion list, a potion that is working right now has a green ACTIVE tag with how many quests it has left.')],
  },
  {
    version: '2.5',
    date: '2026-11-11',
    title: tk('Made by Kaan'),
    items: [tk('Task Conquest now says who makes it: Kaan, one person. © 2026 Kaan Sesen, at the bottom of Options.')],
  },
  {
    version: '2.4',
    date: '2026-11-06',
    title: tk('Active potions, at a glance'),
    items: [
      tk('The potions working for you now show as tiny icons in the corner of your hero\'s scene.'),
      tk('Each one goes away when its potion runs out. The Hero tab still has how many quests each has left.'),
    ],
  },
  {
    version: '2.3',
    date: '2026-11-03',
    title: tk('Fixed: “missed” for quests you did'),
    items: [
      tk('Found it: doing a quest again the next day (or week) wiped out the record of the day before, so the game charged you for a day you had done it, with a “MISSED” banner right after you ticked it.'),
      tk('Each quest now remembers the recent days it was done, and taken back, on all your devices, so doing it again never makes an earlier day look missed.'),
      tk('Changing how often a quest repeats, or when your day or week starts, no longer charges the period that just ended, and what you already did in the new period still counts.'),
      tk('Got a “What happened?” for something you did? Tap “I did it” and all the gold comes back.'),
    ],
  },
  {
    version: '2.2',
    date: '2026-10-26',
    title: tk('Reminders without deadlines'),
    items: [
      tk('New: “Remind me at” on any quest (up to 3 times a day). You get a notification then, with no deadline and nothing to lose.'),
      tk('Until its reminder time the quest stays out of Today. Then it waits at the top, glowing, until you tick it off.'),
      tk('Not now? Tap “15 min later” on the quest and it reminds you again.'),
      tk('Tip: for something like vitamins, set “Remind me at” and “If you miss it: Nothing”.'),
    ],
  },
  {
    version: '2.1',
    date: '2026-10-25',
    title: tk('Sign in from the start'),
    items: [
      tk('New phone or new Home Screen app? Tap “Already playing? Sign in” on the hero screen and your hero comes back, no need to make a new one first.'),
    ],
  },
  {
    version: '2.0',
    date: '2026-10-25',
    title: tk('Fixed: gold lost for quests you did'),
    items: [
      tk('Sorry! A bug charged gold for quests you had done, when the game was open on more than one device or in a browser tab too. Every player who lost gold got it back as a gift.'),
      tk('A missed quest is now charged once, never twice, and only after the game has checked the cloud for what you did elsewhere.'),
      tk('Tick a quest for the day it was charged for, on any device, and the gold comes back by itself.'),
      tk('Miss streaks and “time’s up” notifications are now based on your latest save, so no more notifications for quests you already did.'),
      tk('Task Conquest has a new home: kaanwtf-dev.github.io/task-conquest. Add it to your Home Screen from there.'),
    ],
  },
  {
    version: '1.9',
    date: '2026-10-21',
    title: tk('Clearer install step'),
    items: [
      tk('The Home Screen step for new players is shorter and easier to read, with the three reasons to install at a glance.'),
      tk('Choosing to stay in the browser now asks “Are you sure?” first, with one tap to install instead.'),
    ],
  },
  {
    version: '1.8',
    date: '2026-10-21',
    title: tk('Home Screen first'),
    items: [
      tk('New players on a phone or tablet are now asked, right after picking a language, to put Task Conquest on their Home Screen first, with the steps for their phone.'),
      tk('On iPhone that matters most: reminders and deadline notifications only work from the Home Screen app.'),
    ],
  },
  {
    version: '1.7',
    date: '2026-10-21',
    title: tk('Party lists: disband and make private'),
    items: [
      tk('New: the owner of a party list can disband it on the Party tab. You keep the list, and everyone else keeps their own private copy, so nobody loses a quest.'),
      tk('A party list with only you in it can be made private again with one tap.'),
      tk('Fixed: Invite no longer gets stuck. If the cloud does not answer, you get a message after a few seconds, and the invite code can be closed.'),
    ],
  },
  {
    version: '1.6',
    date: '2026-10-21',
    title: tk('Party quests count too'),
    items: [
      tk('Fixed: quests on a party list (like a shared “Daily Quests”) now send a “time’s up” notification, ask what happened, and hurt when missed, just like your own lists.'),
      tk('Only the one who made a party quest gets its notifications and its hit. Your friends are never punished for your quests, or you for theirs.'),
      tk('The “time’s up” notification now asks: “Did you do it?” Tap it and the app asks what happened.'),
    ],
  },
  {
    version: '1.5',
    date: '2026-10-21',
    title: tk("Time's up notifications fixed"),
    items: [
      tk("Fixed: the “time's up” notification now comes the moment a deadline passes, at night too. Before, it waited until morning and could get lost if you opened the app."),
      tk('Quests that run out at the same time come as one notification instead of a pile.'),
      tk('Deadline notifications go out at top priority, so a sleeping phone shows them right away.'),
      tk('Daily quests with a “done by” time also tell you when time is up, even without stakes.'),
      tk('New in Options › Reminders: see your next deadline notification, and send yourself a test.'),
    ],
  },
  {
    version: '1.4',
    date: '2026-10-20',
    title: tk('Dailies and weeklies count now'),
    items: [
      tk('Repeating quests are flexible by default: skip a daily or weekly and your hero takes a small hit, no deadline needed. Starting tomorrow.'),
      tk('The hit lands the moment the game notices. Did it after all? Tap “I did it” and get your gold back.'),
      tk('Want a quest without stakes? Open it and set “If you miss it” to Nothing.'),
      tk('Language follows your browser now, and you can pick English or Türkçe on the first screen.'),
      tk('Your settings follow your account to every device you sign in on.'),
      tk('Small fix: the number 5 is easier to read.'),
    ],
    image: 'whats-new/1.4.png',
  },
  {
    version: '1.3',
    date: '2026-10-19',
    title: tk('Missing a quest now hurts'),
    items: [
      tk('When a timed quest runs out, the game asks what happened: you did it, more time, skip it, or take the hit.'),
      tk('Missed it? Your hero gets hit: a red flash, a shake, a cry of pain and gold spilling out.'),
      tk('Every miss is counted: in a row and in total, on the quest and in the question.'),
      tk('A notification tells you when time runs out. Leave the question unanswered for a day and it counts as missed.'),
    ],
    image: 'whats-new/1.3.png',
  },
  {
    version: '1.2',
    date: '2026-10-19',
    title: tk('Task Conquest speaks Turkish'),
    items: [
      tk('The whole game is now in Turkish too: quests, monsters, loot, the shop, reminders, everything.'),
      tk('Phones set to Turkish switch automatically. Pick a language any time in Options › Language.'),
      tk('Quest icons and difficulty also understand Turkish quest names (“Süt al”, “Spor yap”).'),
    ],
    image: 'whats-new/1.2.png',
  },
  {
    version: '1.1',
    date: '2026-10-19',
    title: tk('Urgency at a glance'),
    items: [
      tk('Quests that cost you when missed now show it: a red stripe and !! MUST for must-do quests, a yellow stripe and ! FLEX for flexible ones.'),
      tk('See every list at once: tap ☰ and pick “Everything”.'),
      tk('The hero now sits in the top bar by default (change it in Options).'),
      tk('Reminders are back, with deadline warnings.'),
      tk('Got an idea or found a bug? Send feedback from Options.'),
    ],
    image: 'whats-new/1.1.png',
  },
];

export const LATEST_VERSION = RELEASES[0].version;
