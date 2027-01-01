import { MORE_EVENTS } from './events2';
import { SOLO_EVENTS } from './events10';
import { CENTER_EVENTS } from './events11';
import { LIFE_EVENTS } from './events4';
import { OFFICE_EVENTS } from './events6';
import { TEAM_EVENTS } from './events5';
import { LEADER_EVENTS } from './events7';
import { BIG_EVENTS } from './events8';
import { BOARD_EVENTS } from './events9';
import { MARKET_EVENTS } from './events3';
import type { ContactKind, Dept, Knob, Priority, Role } from '../engine/types';

/**
 * Life events, as data. Every amount, chance and weight in this file is a GUESS.
 * The Assumptions screen says so, and "Size of event costs and income" scales all amounts.
 */
export type Metric =
  | 'energy' | 'health' | 'family' | 'skill' | 'goodwill' | 'reputation' | 'trust' | 'satisfaction'
  | 'students' | 'waiting' | 'roomGroups' | 'onlineGroups' | 'month' | 'daysIn' | 'canTeach' | 'canAdvertise'
  | 'onNotice' | 'employed' | 'familyPlan' | 'spare' | 'progress' | 'memory' | 'permit' | 'campaigns' | 'ownRoom' | 'standing' | 'thanks' | 'staff' | 'teachers' | 'assistants' | 'receipts' | 'debts' | 'copied' | 'registered' | 'reached' | 'missed' | 'stage' | 'branches'
  /** Real numbers of the business: rooms in use in the fullest and the emptiest branch, pay as a part of fees, students who reach their goal (all in percent), months of fees in cash, and the mood of the team. */
  | 'use' | 'useLow' | 'wageShare' | 'pass' | 'cashMonths' | 'teamMood'
  /** Groups in your home, groups in rooms by the hour, the part of your cash that is for lessons not taught yet (percent), and the city: -1 hard times, 1 good times. */
  | 'method' | 'homeGroups' | 'hourGroups' | 'owed' | 'times';

export type Fx =
  | { op: 'cash'; amount: number; note: string }
  | { op: 'me'; key: 'energy' | 'health' | 'family' | 'skill'; by: number }
  | { op: 'business'; key: 'reputation' | 'audience' | 'curriculum'; by: number }
  | { op: 'goodwill'; by: number }
  | { op: 'subject'; satisfaction?: number; trust?: number; factor: string }
  | { op: 'everyone'; satisfaction: number; factor: string }
  | { op: 'subjectPrice'; times: number }
  | { op: 'later'; event: string; min: number; max: number }
  | { op: 'enquiry'; min: number; max: number; trust: number; source: string }
  | { op: 'off'; days: number }
  | { op: 'commit'; label: string; hours: number; days: number; weeklyPay: number }
  | { op: 'salary'; times: number }
  | { op: 'cancelNotice' }
  | { op: 'shortenNotice'; times: number }
  | { op: 'roomDiscount'; share: number; days: number }
  | { op: 'loan'; amount: number }
  | { op: 'remember'; text: string; weight: number }
  | { op: 'progress'; by: number }
  | { op: 'standing'; by: number }
  | { op: 'rentTimes'; times: number }
  | { op: 'law'; receipts?: boolean; inspect?: number }
  | { op: 'staff'; mood?: number; skill?: number; off?: number; leaves?: boolean }
  | { op: 'contact'; kind: ContactKind; stance: number }
  /** Part of the fees of one month, so it still matters when you are rich. Minus means you pay. */
  | { op: 'share'; percent: number; note: string }
  /** Everybody who works for you. */
  | { op: 'crew'; mood: number }
  /** Something in the city is stronger or weaker for a while. */
  | { op: 'twist'; knob: Knob; times: number; days: number; label: string };

export interface Outcome { text: string; fx: Fx[]; tone?: 'good' | 'bad' }
export interface Mod { metric: Metric; per: number; from: number; label: string }
export interface EventChoice {
  id: string; label: string; hint?: string;
  lock?: 'employerStudents' | 'privateWork';
  chance?: { base: number; mods: Mod[] };
  ok: Outcome; fail?: Outcome;
  /** For decisions from managers: it takes weeks, and somebody has to run it. */
  run?: boolean;
}
/** A new consequence for one choice of a built-in event. Written by the weekly review, stored in world.json. */
export interface Rewrite { event: string; choice: string; ok?: EventDef['choices'][number]['ok']; fail?: EventDef['choices'][number]['fail']; base?: number }
export interface EventDef {
  id: string; dept: Dept; title: string; body: string; quote?: string;
  weight: number; cooldown?: number; once?: boolean; followUp?: boolean;
  subject?: 'any' | 'happy' | 'unhappy' | 'pupil' | 'adult';
  priority?: Priority;
  /** The event is about one person on your team. Write {staff} for their name. */
  staff?: 'any' | 'assistant' | 'teacher' | 'marketing' | 'hr' | 'manager' | 'finance' | 'head';
  when?: [Metric, '>=' | '<=', number][];
  why: string; major?: boolean;
  /** A serious problem or chance for a strong business. It only comes when you can carry it. */
  big?: boolean;
  /** Your managers bring this to you, because it is not theirs to decide. */
  board?: boolean;
  /** What the people in the room think. All of them must work for you. */
  views?: { role: Role; text: string }[];
  choices: EventChoice[];
}

const M = 1_000_000, K = 1000;

const CORE: EventDef[] = [
  // ---------------- job ----------------
  {
    id: 'cover_classes', dept: 'job', title: 'Your manager needs cover', weight: 10, cooldown: 150,
    body: 'A colleague is away for three weeks. Your manager asks you to take some of the classes, about 8 extra hours a week.',
    when: [['employed', '>=', 1]], why: 'A colleague took leave while you still work there.',
    choices: [
      { id: 'yes', label: 'Take them all', ok: { text: 'You are now the person who saves the timetable. Your manager notices, and so does your body.', fx: [{ op: 'commit', label: 'Cover classes', hours: 8, days: 21, weeklyPay: 450 * K }, { op: 'goodwill', by: 12 }] } },
      { id: 'half', label: 'Offer to take half', chance: { base: 0.65, mods: [{ metric: 'goodwill', per: 0.008, from: 50, label: 'How your manager sees you' }] },
        ok: { text: 'Fair enough, your manager says. Someone else takes the rest.', fx: [{ op: 'commit', label: 'Cover classes (half)', hours: 4, days: 21, weeklyPay: 225 * K }, { op: 'goodwill', by: 5 }] },
        fail: { text: '“Half does not help me.” The classes go to someone else, and the mood is cool for a while.', fx: [{ op: 'goodwill', by: -5 }] } },
      { id: 'no', label: 'Say no, politely', ok: { text: 'You keep your evenings. Your manager says it is fine in a way that means it is not quite fine.', fx: [{ op: 'goodwill', by: -8 }] } },
    ],
  },
  {
    id: 'counter_offer', dept: 'job', title: 'They want you to stay', weight: 45, once: true, major: true,
    body: 'The director calls you in. There is a 15% raise if you take back your notice.',
    when: [['onNotice', '>=', 1], ['goodwill', '>=', 40]], why: 'You gave notice, and they would rather keep you.',
    choices: [
      { id: 'leave', label: 'Thank them and keep your plan', ok: { text: 'You shake hands. The door stays open, at least a little.', fx: [{ op: 'goodwill', by: 3 }] } },
      { id: 'stay', label: 'Take the raise and stay', hint: 'Cancels your notice', ok: { text: 'You stay. The salary is better and the plan waits. You can still give notice later.', fx: [{ op: 'cancelNotice' }, { op: 'salary', times: 1.15 }, { op: 'goodwill', by: 8 }] } },
      { id: 'early', label: 'Ask to leave sooner instead', chance: { base: 0.4, mods: [{ metric: 'goodwill', per: 0.01, from: 50, label: 'How your manager sees you' }] },
        ok: { text: 'They agree to let you go earlier, once your replacement has watched two of your lessons.', tone: 'good', fx: [{ op: 'shortenNotice', times: 0.6 }] },
        fail: { text: '“We need the full notice.” They will hold you to the contract.', fx: [{ op: 'goodwill', by: -4 }] } },
    ],
  },
  {
    id: 'employer_student', dept: 'legal', title: 'A student wants to follow you', weight: 14, cooldown: 90,
    body: 'After class, a parent asks if you would teach their daughter privately. She is a student at your workplace.',
    quote: 'We came for you, not for the center.',
    when: [['employed', '>=', 1]], why: 'You teach well at work, and parents talk.',
    choices: [
      { id: 'decline', label: 'Explain that you cannot take her', ok: { text: 'The parent is disappointed but respects a straight answer. “I will remember that,” they say.', fx: [{ op: 'goodwill', by: 3 }, { op: 'later', event: 'parent_returns', min: 60, max: 150 }] } },
      { id: 'permission', label: 'Ask your employer for written permission', chance: { base: 0.12, mods: [{ metric: 'goodwill', per: 0.008, from: 50, label: 'How your manager sees you' }] },
        ok: { text: 'To your surprise, they sign it for this one student.', tone: 'good', fx: [{ op: 'enquiry', min: 2, max: 6, trust: 25, source: 'Former workplace, with permission' }] },
        fail: { text: 'No, and now they are watching you a little more closely.', fx: [{ op: 'goodwill', by: -9 }] } },
      { id: 'accept', label: 'Take her on privately', lock: 'employerStudents', ok: { text: 'She will message you this week.', fx: [{ op: 'goodwill', by: -10 }, { op: 'enquiry', min: 2, max: 6, trust: 25, source: 'Former workplace' }] } },
    ],
  },
  {
    id: 'parent_returns', dept: 'students', followUp: true, weight: 0, title: 'A parent remembered you',
    body: 'The parent you once turned down has a nephew who needs English. He has never studied at your workplace.',
    why: 'You gave that parent an honest answer months ago.',
    choices: [
      { id: 'meet', label: 'Ask them to pass on your number', ok: { text: '“You were straight with me,” the parent says. “That is why I called.”', tone: 'good', fx: [{ op: 'enquiry', min: 1, max: 4, trust: 22, source: 'Parent who remembered your honesty' }] } },
      { id: 'busy', label: 'Say you are full for now', ok: { text: 'They understand. It was good to be remembered.', fx: [{ op: 'business', key: 'reputation', by: 1 }] } },
    ],
  },
  {
    id: 'staff_room_gossip', dept: 'job', title: 'People are talking at work', weight: 8, cooldown: 300,
    body: 'A colleague tells you there is a rumour that you plan to leave and open your own thing.',
    when: [['employed', '>=', 1], ['onNotice', '<=', 0], ['daysIn', '>=', 25]], why: 'You have been in business-planning mode for weeks, and it shows.',
    choices: [
      { id: 'honest', label: 'Tell your manager yourself', chance: { base: 0.6, mods: [{ metric: 'goodwill', per: 0.01, from: 50, label: 'How your manager sees you' }] },
        ok: { text: 'Your manager is glad to hear it from you. Leaving well just got easier.', tone: 'good', fx: [{ op: 'goodwill', by: 10 }] },
        fail: { text: 'Your manager takes it badly. You are left out of the next planning meeting.', tone: 'bad', fx: [{ op: 'goodwill', by: -10 }] } },
      { id: 'quiet', label: 'Say nothing and let it fade', ok: { text: 'It mostly fades. Mostly.', fx: [{ op: 'goodwill', by: -3 }] } },
      { id: 'deny', label: 'Deny it', ok: { text: 'The talk stops at once. If you do leave, people will remember this.', fx: [{ op: 'goodwill', by: 2 }, { op: 'later', event: 'denial_surfaces', min: 40, max: 90 }] } },
    ],
  },
  {
    id: 'denial_surfaces', dept: 'job', followUp: true, weight: 0, title: 'Your denial comes up again',
    body: 'Someone at work saw your notes for a price list. Word reaches your manager, who remembers you said there was no plan.',
    why: 'You denied the rumour earlier.',
    choices: [
      { id: 'own', label: 'Apologise and explain', ok: { text: 'It is an awkward ten minutes. It costs you some trust, but it is over.', fx: [{ op: 'goodwill', by: -6 }] } },
      { id: 'downplay', label: 'Say it is just a hobby', ok: { text: 'Nobody believes it. You can feel the temperature drop.', tone: 'bad', fx: [{ op: 'goodwill', by: -16 }] } },
    ],
  },
  // ---------------- life ----------------
  {
    id: 'wedding', dept: 'life', title: 'A cousin is getting married', weight: 10, cooldown: 200,
    body: 'The wedding is on Saturday, and three days of helping come before it. Everyone will notice who came and what they gave.',
    why: 'Family life goes on, whatever your calendar says.',
    choices: [
      { id: 'full', label: 'Help, attend and give a proper gift', ok: { text: 'You carry chairs, eat too much plov and dance badly. Your uncle tells everyone what you do for a living.', fx: [{ op: 'cash', amount: -1.2 * M, note: 'Wedding gift' }, { op: 'me', key: 'family', by: 14 }, { op: 'me', key: 'energy', by: -8 }, { op: 'off', days: 2 }, { op: 'business', key: 'audience', by: 6 }] } },
      { id: 'evening', label: 'Come for the evening with a small gift', ok: { text: 'You are seen, you are fed, and you are home by midnight.', fx: [{ op: 'cash', amount: -500 * K, note: 'Wedding gift' }, { op: 'me', key: 'family', by: 3 }] } },
      { id: 'skip', label: 'Send your apologies', ok: { text: 'Your mother hears about it from three different aunts.', tone: 'bad', fx: [{ op: 'me', key: 'family', by: -15 }] } },
    ],
  },
  {
    id: 'flu', dept: 'life', title: 'You wake up with a fever', weight: 9, cooldown: 100,
    body: 'Your head is heavy and your voice is going. There is a full day ahead.',
    when: [['energy', '<=', 72]], why: 'Your energy was {energy} out of 100. Tired people catch things.',
    choices: [
      { id: 'rest', label: 'Stay in bed for three days', ok: { text: 'You sleep for most of it. By day four you feel human.', fx: [{ op: 'off', days: 3 }, { op: 'me', key: 'health', by: -2 }, { op: 'me', key: 'energy', by: 6 }] } },
      { id: 'push', label: 'Take a tablet and work', chance: { base: 0.45, mods: [{ metric: 'health', per: 0.007, from: 60, label: 'Your general health' }] },
        ok: { text: 'You get through it on tea and stubbornness.', fx: [{ op: 'me', key: 'energy', by: -12 }, { op: 'me', key: 'health', by: -5 }] },
        fail: { text: 'It turns into something worse. A doctor puts you in bed for a week.', tone: 'bad', fx: [{ op: 'off', days: 7 }, { op: 'cash', amount: -650 * K, note: 'Doctor and medicine' }, { op: 'me', key: 'health', by: -14 }, { op: 'me', key: 'energy', by: -10 }] } },
    ],
  },
  {
    id: 'parent_hospital', dept: 'life', title: 'Your father needs a check-up', weight: 7, cooldown: 330,
    body: 'It is probably nothing, but someone has to drive him between clinics for a few days and speak to the doctors.',
    why: 'This one is chance. It was not caused by anything you did.',
    choices: [
      { id: 'go', label: 'Clear your diary and take him', ok: { text: 'Four waiting rooms and one relieved father. On the way home he asks real questions about your work.', fx: [{ op: 'off', days: 3 }, { op: 'cash', amount: -400 * K, note: 'Clinic visits' }, { op: 'me', key: 'family', by: 16 }] } },
      { id: 'pay', label: 'Pay for a private clinic that handles it all', ok: { text: 'Quick, polite and expensive. He says it was fine. He would have liked your company.', fx: [{ op: 'cash', amount: -1.8 * M, note: 'Private clinic' }, { op: 'me', key: 'family', by: 2 }] } },
      { id: 'sibling', label: 'Ask a relative to go this time', chance: { base: 0.6, mods: [{ metric: 'family', per: 0.008, from: 60, label: 'How things are at home' }] },
        ok: { text: 'Your cousin goes. You owe them one.', fx: [{ op: 'me', key: 'family', by: -4 }] },
        fail: { text: 'Nobody else could go, so he went alone.', tone: 'bad', fx: [{ op: 'me', key: 'family', by: -18 }] } },
    ],
  },
  {
    id: 'burnout', dept: 'life', title: 'You are running on empty', weight: 170, cooldown: 45, major: true,
    body: 'You read the same line four times. A small question makes you snap. This has been building for a while.',
    when: [['energy', '<=', 32]], why: 'Your energy fell to {energy} out of 100. Your week leaves too little rest.',
    choices: [
      { id: 'week', label: 'Take a full week off', ok: { text: 'You turn the phone off. By Thursday you laugh at something and notice it.', fx: [{ op: 'off', days: 7 }, { op: 'me', key: 'energy', by: 25 }, { op: 'me', key: 'health', by: 4 }] } },
      { id: 'weekend', label: 'Protect the weekend only', ok: { text: 'Two good nights of sleep. It helps, but the week that caused this is still there.', fx: [{ op: 'off', days: 2 }, { op: 'me', key: 'energy', by: 9 }] } },
      { id: 'push', label: 'Push through', ok: { text: 'You tell yourself it is one more month. You have said that before.', tone: 'bad', fx: [{ op: 'me', key: 'health', by: -12 }, { op: 'me', key: 'family', by: -6 }] } },
    ],
  },
  {
    id: 'family_distance', dept: 'life', title: 'A quiet dinner', weight: 40, cooldown: 80,
    body: 'Someone at the table says it lightly, but they mean it.', quote: 'We see your laptop more than we see you.',
    when: [['family', '<=', 38]], why: 'Home life was at {family} out of 100 after weeks with little family time.',
    choices: [
      { id: 'trip', label: 'Take everyone to the mountains for two days', ok: { text: 'Cold air, hot tea and no signal. It was needed.', fx: [{ op: 'off', days: 2 }, { op: 'cash', amount: -900 * K, note: 'Family trip' }, { op: 'me', key: 'family', by: 22 }, { op: 'me', key: 'energy', by: 6 }] } },
      { id: 'talk', label: 'Explain the pressure and ask for patience', chance: { base: 0.55, mods: [{ metric: 'family', per: 0.01, from: 35, label: 'How things are at home' }] },
        ok: { text: 'They had no idea how tight things were. The mood softens.', fx: [{ op: 'me', key: 'family', by: 9 }] },
        fail: { text: '“You said that in the spring.” It does not land.', tone: 'bad', fx: [{ op: 'me', key: 'family', by: -5 }] } },
      { id: 'ignore', label: 'Let it pass', ok: { text: 'The conversation moves on. Nobody forgets it.', tone: 'bad', fx: [{ op: 'me', key: 'family', by: -9 }] } },
    ],
  },
  {
    id: 'free_lessons_friend', dept: 'life', title: 'An old friend asks a favour', weight: 8, cooldown: 220,
    body: 'A classmate wants help before a job interview. They do not mention money.', quote: 'Just a few hours, you know me.',
    why: 'People close to you know what you do.',
    choices: [
      { id: 'help', label: 'Help for free, three evenings', ok: { text: 'They get the job and tell the whole office who helped.', fx: [{ op: 'me', key: 'energy', by: -6 }, { op: 'me', key: 'family', by: 4 }, { op: 'enquiry', min: 25, max: 70, trust: 15, source: 'Friend you helped' }] } },
      { id: 'one', label: 'Offer one good session and your notes', ok: { text: 'An honest hour. They leave with a plan and you keep your week.', fx: [{ op: 'me', key: 'energy', by: -2 }, { op: 'me', key: 'family', by: 2 }] } },
      { id: 'no', label: 'Say you are at your limit', ok: { text: 'A short silence, then “of course”. You hear less from them after that.', fx: [{ op: 'me', key: 'family', by: -5 }] } },
    ],
  },
  // ---------------- teaching and market ----------------
  {
    id: 'laptop', dept: 'money', title: 'Your laptop dies', weight: 8, cooldown: 400,
    body: 'Black screen in the middle of a worksheet. The repair shop says it can be saved, for now.',
    why: 'This one is chance. Equipment fails.',
    choices: [
      { id: 'repair', label: 'Repair it', chance: { base: 0.6, mods: [] },
        ok: { text: 'It comes back to life, a bit louder than before.', fx: [{ op: 'cash', amount: -700 * K, note: 'Laptop repair' }] },
        fail: { text: 'It lasts nine days. You paid for the repair, then buy a used one anyway.', tone: 'bad', fx: [{ op: 'cash', amount: -700 * K, note: 'Laptop repair' }, { op: 'cash', amount: -3.5 * M, note: 'Used laptop' }] } },
      { id: 'used', label: 'Buy a good used one', ok: { text: 'It does the job and nobody can tell.', fx: [{ op: 'cash', amount: -3.5 * M, note: 'Used laptop' }] } },
      { id: 'phone', label: 'Manage with your phone for now', ok: { text: 'You can, just. Everything takes twice as long, and half your files are gone.', tone: 'bad', fx: [{ op: 'business', key: 'curriculum', by: -10 }, { op: 'me', key: 'energy', by: -7 }] } },
    ],
  },
  {
    id: 'workshop', dept: 'teaching', title: 'A two-day teaching workshop', weight: 9, cooldown: 180,
    body: 'An experienced examiner is in town to show how writing is really marked. Places are limited.',
    why: 'Training events come through Tashkent a few times a year.',
    choices: [
      { id: 'go', label: 'Pay and go', ok: { text: 'You leave with a full notebook and two habits to drop. You swap numbers with another tutor.', tone: 'good', fx: [{ op: 'cash', amount: -900 * K, note: 'Teaching workshop' }, { op: 'me', key: 'skill', by: 4 }, { op: 'me', key: 'energy', by: -5 }, { op: 'later', event: 'tutor_overflow', min: 45, max: 120 }, { op: 'contact', kind: 'tutor', stance: 6 }] } },
      { id: 'notes', label: 'Buy a colleague’s notes', ok: { text: 'Useful, if you already know what half of it means.', fx: [{ op: 'cash', amount: -150 * K, note: 'Workshop notes' }, { op: 'me', key: 'skill', by: 1 }] } },
      { id: 'skip', label: 'Skip it', ok: { text: 'You use the weekend for something else.', fx: [{ op: 'me', key: 'energy', by: 3 }] } },
    ],
  },
  {
    id: 'tutor_overflow', dept: 'market', followUp: true, weight: 0, title: 'The tutor from the workshop calls',
    body: 'They are full and have a student they cannot take. They ask for {m:200000} as a thank-you if it works out.',
    why: 'You met at the workshop.',
    choices: [
      { id: 'agree', label: 'Agree, and pay the thank-you', ok: { text: 'Good business on both sides. The student will write this week.', tone: 'good', fx: [{ op: 'cash', amount: -200 * K, note: 'Referral thank-you' }, { op: 'enquiry', min: 1, max: 5, trust: 18, source: 'Tutor from the workshop' }] } },
      { id: 'swap', label: 'Offer to swap students instead of paying', chance: { base: 0.5, mods: [{ metric: 'reputation', per: 0.01, from: 50, label: 'Your reputation' }] },
        ok: { text: 'They like the idea. You will send the next one their way.', fx: [{ op: 'enquiry', min: 1, max: 5, trust: 14, source: 'Tutor from the workshop' }] },
        fail: { text: '“Let me think about it.” They send the student to someone else.', fx: [] } },
      { id: 'no', label: 'Pass this time', ok: { text: 'They thank you for the quick answer.', fx: [] } },
    ],
  },
  {
    id: 'free_talk', dept: 'market', title: 'A school invites you to speak', weight: 9, cooldown: 160,
    body: 'A deputy head wants a free 40-minute talk for older pupils: how to prepare for English exams. Parents may come.',
    when: [['canAdvertise', '>=', 1]], why: 'You are visible enough now for people to invite you.',
    choices: [
      { id: 'talk', label: 'Prepare properly and do it', chance: { base: 0.6, mods: [{ metric: 'energy', per: 0.006, from: 60, label: 'Your energy' }, { metric: 'skill', per: 0.008, from: 55, label: 'Your teaching skill' }] },
        ok: { text: 'Forty minutes becomes seventy. Parents photograph your last slide.', tone: 'good', fx: [{ op: 'me', key: 'energy', by: -7 }, { op: 'business', key: 'audience', by: 35 }, { op: 'business', key: 'reputation', by: 3 }, { op: 'contact', kind: 'school', stance: 14 }, { op: 'enquiry', min: 2, max: 9, trust: 14, source: 'School talk' }] },
        fail: { text: 'The projector fails and the room is half empty. A few people still take your contact.', fx: [{ op: 'me', key: 'energy', by: -8 }, { op: 'business', key: 'audience', by: 8 }, { op: 'contact', kind: 'school', stance: 0 }] } },
      { id: 'handout', label: 'Send a printed guide instead', ok: { text: 'The school puts it on the board. A few parents save the number.', fx: [{ op: 'cash', amount: -120 * K, note: 'Printed guides' }, { op: 'business', key: 'audience', by: 11 }, { op: 'contact', kind: 'school', stance: 4 }] } },
      { id: 'no', label: 'Decline', ok: { text: 'You keep the day. They ask another tutor.', fx: [] } },
    ],
  },
  {
    id: 'side_gig', dept: 'money', title: 'A translation job', weight: 9, cooldown: 120,
    body: 'A small exporter needs contracts and emails turned into decent English. Three weeks, about 9 hours a week.',
    when: [['canTeach', '>=', 1]], why: 'Someone passed on your name as a person with good English.',
    choices: [
      { id: 'take', label: 'Take the whole job', ok: { text: 'Dull, clean money.', fx: [{ op: 'commit', label: 'Translation job', hours: 9, days: 21, weeklyPay: 900 * K }] } },
      { id: 'more', label: 'Ask for a third more', chance: { base: 0.42, mods: [{ metric: 'reputation', per: 0.01, from: 50, label: 'Your reputation' }] },
        ok: { text: 'They pay it. They had expected to pay more.', tone: 'good', fx: [{ op: 'commit', label: 'Translation job', hours: 9, days: 21, weeklyPay: 1.2 * M }] },
        fail: { text: 'They found someone cheaper by lunch.', fx: [] } },
      { id: 'no', label: 'Keep your time for teaching', ok: { text: 'You pass it to a friend, who buys you lunch.', fx: [{ op: 'me', key: 'family', by: 2 }] } },
    ],
  },
  {
    id: 'room_deal', dept: 'space', title: 'The coworking offers a deal', weight: 16, cooldown: 200,
    body: 'The manager has seen you come and go. Pay {m:1500000} now and every room hour is 25% cheaper for three months.',
    when: [['roomGroups', '>=', 1]], why: 'You rent rooms there regularly.',
    choices: [
      { id: 'take', label: 'Pay for the membership', ok: { text: 'You get a card, a locker and a better rate until it runs out.', fx: [{ op: 'cash', amount: -1.5 * M, note: 'Coworking membership' }, { op: 'roomDiscount', share: 0.25, days: 90 }] } },
      { id: 'haggle', label: 'Ask for a smaller discount with no fee', chance: { base: 0.38, mods: [{ metric: 'reputation', per: 0.008, from: 50, label: 'Your reputation' }] },
        ok: { text: '10% off, if you book a month ahead. Done.', tone: 'good', fx: [{ op: 'roomDiscount', share: 0.1, days: 90 }] },
        fail: { text: '“This is already the good price.” The offer goes back in the drawer.', fx: [] } },
      { id: 'no', label: 'Keep paying by the hour', ok: { text: 'You stay flexible.', fx: [] } },
    ],
  },
  {
    id: 'rival', dept: 'market', title: 'A new center opens nearby', weight: 14, cooldown: 260, major: true,
    body: 'Bright windows, free coffee, first month at half price. Two of your students bring you the leaflet.',
    when: [['students', '>=', 3]], why: 'English teaching sells in Tashkent, and others see that too.',
    choices: [
      { id: 'hold', label: 'Change nothing and keep teaching', ok: { text: 'Some students look around. Your lessons will have to make the case.', fx: [{ op: 'everyone', satisfaction: -5, factor: 'The cheaper new center' }] } },
      { id: 'report', label: 'Write each student a progress report', ok: { text: 'It takes two long nights. One mother pins it to the fridge.', tone: 'good', fx: [{ op: 'me', key: 'energy', by: -11 }, { op: 'everyone', satisfaction: 4, factor: 'Personal progress reports' }] } },
      { id: 'gift', label: 'Give everyone a book', ok: { text: 'A kind touch. People like it, though it does not answer the price.', fx: [{ op: 'cash', amount: -600 * K, note: 'Books for students' }, { op: 'everyone', satisfaction: 1, factor: 'A gift from you' }] } },
    ],
  },
  {
    id: 'power_cut', dept: 'teaching', title: 'The internet goes down', weight: 14, cooldown: 90,
    body: 'Fifteen minutes before an online lesson, the connection drops. The provider says “maybe tonight”.',
    when: [['onlineGroups', '>=', 1]], why: 'You teach online, so a bad connection stops the lesson.',
    choices: [
      { id: 'cafe', label: 'Run to a café with a good connection', ok: { text: 'You teach next to a coffee machine. They find it funny.', fx: [{ op: 'cash', amount: -60 * K, note: 'Taxi and café' }, { op: 'me', key: 'energy', by: -4 }] } },
      { id: 'mobile', label: 'Use your phone’s mobile data', chance: { base: 0.55, mods: [] },
        ok: { text: 'It holds. Just.', fx: [] },
        fail: { text: 'You freeze every two minutes and give up halfway.', tone: 'bad', fx: [{ op: 'everyone', satisfaction: -3, factor: 'A broken online lesson' }] } },
      { id: 'move', label: 'Move the lesson', ok: { text: 'Most people are fine with it. One had taken time off work.', fx: [{ op: 'everyone', satisfaction: -2, factor: 'Moved lessons' }] } },
    ],
  },
  {
    id: 'navruz', dept: 'students', title: 'Navruz is coming', weight: 200, cooldown: 300,
    body: 'Families are travelling and nobody is thinking about grammar. Your students ask what the plan is.',
    when: [['month', '>=', 3], ['month', '<=', 3], ['students', '>=', 1]], why: 'It is March.',
    choices: [
      { id: 'break', label: 'Give everyone four days off', ok: { text: 'Sumalak, visitors, sleep. Students come back lighter.', fx: [{ op: 'off', days: 4 }, { op: 'everyone', satisfaction: 4, factor: 'A holiday break' }, { op: 'me', key: 'family', by: 9 }, { op: 'me', key: 'energy', by: 7 }] } },
      { id: 'teach', label: 'Teach as normal', ok: { text: 'Half the chairs are empty, and those who come are glad you did not stop.', fx: [{ op: 'me', key: 'family', by: -7 }, { op: 'everyone', satisfaction: 1, factor: 'Lessons through the holiday' }] } },
      { id: 'party', label: 'Hold one lesson as a small party', ok: { text: 'Everyone has to explain a dish in English. The photos do well in your channel.', tone: 'good', fx: [{ op: 'cash', amount: -250 * K, note: 'Navruz food' }, { op: 'me', key: 'energy', by: -4 }, { op: 'everyone', satisfaction: 5, factor: 'The Navruz party' }, { op: 'business', key: 'audience', by: 10 }] } },
    ],
  },
  // ---------------- one student ----------------
  {
    id: 'brings_friend', dept: 'students', title: '{student} wants to bring a friend', weight: 24, cooldown: 60, subject: 'happy',
    body: '{student} has been telling a friend about your lessons, and the friend wants to join.',
    why: '{student} is happy with the lessons.',
    choices: [
      { id: 'discount', label: 'Give {student} 10% off as a thank-you', hint: 'Every month from now on', ok: { text: '{student} tells everyone about the deal, not only the friend.', fx: [{ op: 'subjectPrice', times: 0.9 }, { op: 'subject', satisfaction: 6, trust: 6, factor: 'A thank-you discount' }, { op: 'enquiry', min: 1, max: 5, trust: 18, source: 'Friend of {student}' }] } },
      { id: 'thanks', label: 'Thank them and meet the friend', ok: { text: '{student} looks proud. The friend will write to you.', fx: [{ op: 'subject', trust: 4, factor: 'Trust' }, { op: 'enquiry', min: 1, max: 6, trust: 14, source: 'Friend of {student}' }] } },
      { id: 'later', label: 'Say you will let them know', ok: { text: 'You mean to come back to it. The friend signs up somewhere else.', fx: [{ op: 'subject', satisfaction: -3, factor: 'You did not follow up' }] } },
    ],
  },
  {
    id: 'progress_complaint', dept: 'students', title: '{student} expected more', weight: 30, cooldown: 50, subject: 'unhappy',
    body: 'A long message arrives late at night.', quote: 'We have paid for months. Where is the result?',
    why: '{student} has been unhappy with recent lessons.',
    choices: [
      { id: 'evidence', label: 'Show first and latest work side by side', chance: { base: 0.6, mods: [{ metric: 'trust', per: 0.008, from: 50, label: 'How much they trust you' }] },
        ok: { text: 'Seeing the two pages together changes the tone. “Send me this every month,” they say.', tone: 'good', fx: [{ op: 'me', key: 'energy', by: -3 }, { op: 'subject', satisfaction: 13, trust: 8, factor: 'You showed clear progress' }] },
        fail: { text: 'They look at the pages and see the mistakes that are still there.', fx: [{ op: 'me', key: 'energy', by: -3 }, { op: 'subject', satisfaction: -2, trust: -2, factor: 'Slow progress' }] } },
      { id: 'extra', label: 'Offer two free extra lessons', ok: { text: 'They accept at once. It helps, and now they know you give things away.', fx: [{ op: 'me', key: 'energy', by: -7 }, { op: 'subject', satisfaction: 9, factor: 'Free extra lessons' }] } },
      { id: 'homework', label: 'Point out the missing homework', chance: { base: 0.3, mods: [{ metric: 'trust', per: 0.01, from: 50, label: 'How much they trust you' }] },
        ok: { text: 'A pause, then: “You are right. We will watch that at home.”', tone: 'good', fx: [{ op: 'subject', satisfaction: 8, trust: 10, factor: 'An honest talk about homework' }] },
        fail: { text: '“So it is our fault?” The conversation ends there.', tone: 'bad', fx: [{ op: 'subject', satisfaction: -12, trust: -10, factor: 'The argument about homework' }] } },
    ],
  },
  {
    id: 'bad_post', dept: 'market', title: 'A post about you', weight: 14, cooldown: 150, major: true,
    body: 'In a neighbourhood Telegram group, someone writes that your lessons are not worth the money. Nineteen people have seen it.',
    when: [['students', '>=', 2], ['reputation', '<=', 62]], why: 'Your reputation is not yet strong enough for others to speak up for you.',
    choices: [
      { id: 'calm', label: 'Reply once, calmly, and offer to talk', chance: { base: 0.6, mods: [{ metric: 'energy', per: 0.005, from: 60, label: 'How rested you were' }] },
        ok: { text: 'You write three polite lines. Two parents answer after you, on your side.', tone: 'good', fx: [{ op: 'business', key: 'reputation', by: 3 }] },
        fail: { text: 'Your reply reads colder than you meant. The thread goes on for a day.', fx: [{ op: 'business', key: 'reputation', by: -3 }] } },
      { id: 'ask', label: 'Ask happy students to reply', chance: { base: 0.5, mods: [{ metric: 'students', per: 0.03, from: 4, label: 'How many students you have' }] },
        ok: { text: 'Several do, in their own words. The post sinks.', tone: 'good', fx: [{ op: 'business', key: 'reputation', by: 4 }] },
        fail: { text: 'Two near-identical replies appear in a minute. People notice.', tone: 'bad', fx: [{ op: 'business', key: 'reputation', by: -6 }] } },
      { id: 'ignore', label: 'Leave it alone', ok: { text: 'It slides down the chat. A few people remember it.', fx: [{ op: 'business', key: 'reputation', by: -3 }] } },
    ],
  },
];

export const EVENTS: EventDef[] = [...CORE, ...MORE_EVENTS, ...SOLO_EVENTS, ...CENTER_EVENTS, ...MARKET_EVENTS, ...LIFE_EVENTS, ...TEAM_EVENTS, ...OFFICE_EVENTS, ...LEADER_EVENTS, ...BIG_EVENTS, ...BOARD_EVENTS];
