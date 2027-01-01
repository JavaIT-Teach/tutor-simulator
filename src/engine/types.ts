import type { Challenge, Measure } from '../data/challenges';
import type { SpaceId } from './core';
export type Role = 'assistant' | 'teacher' | 'marketing' | 'hr' | 'manager' | 'finance' | 'head' | 'sales' | 'support';
/** What the head of teaching runs all year. */
export type Fix = 'extra' | 'mock' | 'calls' | 'dates';
/** People who work in one branch: the day they started, or 'no' if you decided against them. */
export interface Crew { cleaner?: ISODate | 'no'; guard?: ISODate | 'no' }
/** Work the team can take over. */
export type Job = 'enquiry' | 'trial' | 'late' | 'absent' | 'progress' | 'leaving' | 'goal';
import type { EventChoice, EventDef, Rewrite } from '../data/events';

export type ISODate = string; // YYYY-MM-DD
export type Label = 'verified' | 'estimate' | 'guess';
export type Part = 'morning' | 'afternoon' | 'evening';
export type Pattern = 'A' | 'B'; // A: Mon/Wed/Fri, B: Tue/Thu/Sat
export type PrivateWork = 'allowed' | 'noPaidWork' | 'noWorkNoAds';
export type StudentsRule = 'allowed' | 'banned';

export interface Assumption {
  id: string; group: string; name: string; value: number; unit: string;
  label: Label; source?: string; note?: string;
}

/** Everything personal lives here. It is typed in by the player and stays on their device. */
export interface Setup {
  name: string;
  startDate: ISODate;
  yearsTeaching: number;
  monthlyExpenses: number;
  savings: number;
  hasJob: boolean;
  salary: number;
  jobHours: number;
  busyParts: Part[];
  noticeAmount: number;
  noticeUnit: 'days' | 'months';
  privateWork: PrivateWork;
  employerStudents: StudentsRule;
  price: number;
  lessonMinutes: number;
  lessonsPerWeek: 2 | 3;
}

export interface Cause { label: string; points?: number; logId?: number }
export type Dept = 'job' | 'students' | 'money' | 'life' | 'market' | 'legal' | 'teaching' | 'space' | 'team';

export interface LogEntry {
  id: number; date: ISODate; dept: Dept; title: string; detail?: string;
  causes: Cause[]; major?: boolean; tone?: 'good' | 'bad';
}

export type MoneyCategory =
  | 'opening' | 'salary' | 'fees' | 'work' | 'living' | 'room' | 'tax' | 'setup' | 'marketing' | 'wages' | 'event' | 'loan' | 'supplies' | 'office' | 'debt' | 'correction';

export interface LedgerEntry {
  id: number; date: ISODate; category: MoneyCategory; amount: number; // whole sum; minus = money out
  note: string; dueOn: ISODate; paidOn?: ISODate; void?: boolean; studentId?: number; logId?: number;
  /** The days this fee pays for. Lessons after today are still owed. */
  span?: [ISODate, ISODate];
  /** Many old lines of one month, added up. */
  sum?: boolean;
}

/** What a person cares about most. Hidden until the player finds out. */
export type Priority = 'results' | 'price' | 'care' | 'status';
export interface Memory { date: ISODate; text: string; weight: number }
/** The person you deal with: a parent, an adult student or a contact. */
export interface Mind { priority: Priority; quick: boolean; guarded: boolean; known: boolean; memory: Memory[] }

export type ContactKind = 'school' | 'company' | 'landlord' | 'employer' | 'tutor';
export interface Contact {
  id: number; kind: ContactKind; name: string; mind: Mind;
  stance: number; // hidden: how close they are to saying yes
  metOn: ISODate; lastMet?: ISODate; meetings: number; dealUntil?: ISODate; hint?: string;
}

export type Topic = 'price' | 'raise' | 'stay' | 'contact';
/** One conversation in progress. */
export interface Talk {
  id: number; topic: Topic; sid?: number; cid?: number;
  price: number; oldPrice?: number; bonus: number; patience: number; used: string[];
  lines: { me: boolean; text: string; note?: boolean }[]; points: Cause[]; causes: Cause[];
  counter?: number; prepay?: number; halfFirst?: boolean; delay?: boolean; why?: string;
}

/** Papers and rules. Missing papers cost nothing until somebody looks. */
export interface Law {
  files: 'me' | 'accountant'; receipts?: ISODate; notice?: ISODate; agreement: 'none' | 'short' | 'strict';
  /** Income is over the limit for the simple tax. */
  big?: ISODate; checkedOn?: ISODate;
}
export interface Kit { id: number; kind: string; grade: string; on: ISODate; wear: number }
export interface Debt { id: number; kind: 'bank' | 'tax' | 'room' | 'staff'; name: string; left: number; monthly: number; rate: number; missed: number }

/** What they are working towards, on a scale close to the IELTS band. */
export interface Aim {
  goal: string; from: ISODate; by: ISODate; start: number; want: number; extra?: number;
  /** Quality of the lessons they came to: total and count. */
  sum: number; n: number; came: number; missed: number; tries: number; told?: ISODate; hist: [ISODate, number][];
}
/** A test somebody took, for good or bad. */
export interface Outcome { id: number; sid: number; name: string; goal: string; start: number; want: number; got: number; met: boolean; date: ISODate; months: number; teacher?: number; gone?: boolean; share?: 'yes' | 'no'; posted?: ISODate }

export interface Student {
  id: number; name: string; adult: boolean; goal: string; level: 1 | 2 | 3;
  part: Part; status: 'lead' | 'waiting' | 'active' | 'paused' | 'left';
  // hidden from the player
  budget: number; onlineOk: boolean; reliability: number;
  trust: number; satisfaction: number;
  price: number; /** Percent off while their group is online and waits for a class. `price` already has it. */ off?: number; groupId?: number; joinedOn?: ISODate; nextFeeOn?: ISODate; feeCount: number; waitingSince?: ISODate;
  mind: Mind; parent?: { name: string; relation: 'mother' | 'father' };
  progress: number; aim?: Aim;
  /** How fast they learn. 1 is usual. Hidden. */
  flair?: number;
  /** The day of their trial lesson. */
  tried?: ISODate;
  /** The day they first wrote to you. */
  askedOn?: ISODate;
  prepaid?: number; talkedOn?: ISODate;
  district: string;
  /** Where they heard of you: a marketing channel, or friends, people, follow, school, tutor, other. */
  via: string; campaign?: number;
  /** When you last asked them to change group. */
  movedAsk?: ISODate;
  /** Did they, or their parent, agree to be filmed? Missing means nobody asked. */
  film?: 'yes' | 'no';
  /** What they paid long ago, when those payments are no longer single lines. */
  earned?: number;
  /** The account representative who looks after them. */
  rep?: number;
  /** The support teacher who helps them outside their lessons. */
  support?: number;
  /** How often somebody called them again after they went cold. */
  called?: number;
  /** A teacher they do not get on with. */
  dislikes?: number;
  /** Lessons missed in a row. */
  streak?: number;
  source: string; factors: Record<string, number>; attended: number; missed: number;
}

export interface Lease { monthly: number; deposit: number; until: ISODate }
/** Another place where you teach, next to the first one. */
export interface Site { id: number; base: string; space: SpaceId; lease?: Lease; openedOn: ISODate; crew?: Crew; rooms?: number }
export interface Group {
  id: number; pattern: Pattern; part: Part; place: 'room' | 'online';
  openedOn: ISODate; closedOn?: ISODate; roomOwed: number; lessons: number; lastQuality?: number;
  /** First, second or third lesson in that part of the day. Missing means first. */
  slot?: number;
  /** Which other place its room is in. Missing means your first place. */
  at?: number;
  /** It began online at a lower price and moves to class later. `by` is the day you promised, `more` means you asked for more time. */
  start?: { by?: ISODate; more?: boolean; later?: ISODate };
  /** When it last changed between a room and online. */
  movedOn?: ISODate;
  /** Who teaches it: a member of staff, -1 for nobody, or nothing for you. */
  teacher?: number;
}

/** One paid push in one district. */
export interface Campaign { id: number; channel: string; district: string; budget: number; from: ISODate; until: ISODate; expected: number;
  /** What the advert says: nothing special, a low price, or the number of a result. */
  say?: 'price' | number;
  /** Your marketing director runs it. */
  team?: boolean;
  /** The day it had earned its cost. */
  paidBack?: ISODate }
export interface Rival { id: string; name: string; district: string; price: number; strength: number; heat: number; lastMove?: string }

export interface Staff {
  id: number; name: string; role: Role; from: ISODate;
  /** Their picture, such as cf12. */
  face?: string;
  /** Sum a lesson for a teacher, sum a month for everybody else. */
  wage: number; owed: number;
  /** Hours a week for an account representative. Missing means the usual contract. */
  hours?: number;
  /** The branch a manager or an account representative works in. Missing means the first one. */
  at?: number;
  /** Did they agree to be filmed? */
  film?: 'yes' | 'no';
  /** What they signed. Missing means a normal contract. */
  papers?: 'trial' | 'full' | 'none';
  // hidden until you see them work
  skill: number; warm: number; loyal: number; mood: number;
  /** How an account representative spent last week, in minutes: everyday contact, problems and new people, finding students. */
  week?: { care: number; tasks: number; find: number };
  seen?: boolean; minutes: number; offUntil?: ISODate; about: string;
  /** They are leaving and hand over their groups this month. */
  going?: boolean;
}
export interface Commitment { id: number; label: string; hours: number; until: ISODate; weeklyPay: number }

export interface Card { id: number; def: string; date: ISODate; ctx: Record<string, string | number>; causes: Cause[] }
export interface ChoiceView { /** The person on the team this answer is about. */ who?: number; /** Opens this page after the choice. */ go?: string; id: string; label: string; hint?: string; locked?: string; /** Why this one fits best, if it does. */ best?: string }
export interface CardView { dept: Dept; title: string; body: string; quote?: string; choices: ChoiceView[]; /** Short facts shown with a small picture instead of a sentence. */ facts?: [string, string][]; stats?: [string, string][]; lines?: Talk['lines']; /** Questions you may still ask before you choose. */ asks?: ChoiceView[]; left?: number; /** Opinions of your managers. */ views?: { id: number; name: string; role: string; text: string }[]; /** How a talk is going, from 1 (badly) to 4 (they are ready). */ level?: number }
export interface Result { title: string; text: string; causes: Cause[]; tone?: 'good' | 'bad' }

export interface Scheduled { id: number; on: ISODate; def: string; ctx: Record<string, string | number>; causes: Cause[] }

/** Something in the city that is stronger or weaker for a while. 1 is normal. */
export type Knob = 'demand' | 'leave' | 'wages' | 'rent';
export interface Twist { knob: Knob; times: number; until: ISODate; label: string }
/** A plan from a meeting that somebody is running now. `who` 0 is the player. `trouble` is missing until the report from halfway. */
export interface Project { id: number; title: string; about: string; dept: Dept; choice: EventChoice; who: number; on: ISODate; next: ISODate; ctx: Card['ctx']; mods: { label: string; add: number }[]; trouble?: boolean }
export interface Quest { id: string; title: string; kind: Measure; how: 'grow' | 'keep'; base: number; goal: number; from: ISODate; until: ISODate; prize: number }

/** What something in your own life is good for. */
export type Good = 'health' | 'energy' | 'family' | 'none';
/** Something you pay for every month, such as a gym. `inside` means the living costs already hold the money. */
export interface LifeItem { id: number; name: string; cost: number; hours: number; good: Good; day: number; inside?: boolean }
export interface World {
  schema: 6;
  seed: number; rng: number; nextId: number;
  date: ISODate;
  setup: Setup;
  /** The player's own figures. World updates never touch these. */
  overrides: Record<string, number>;
  /** Figures and events from the weekly world update, copied in so the save works offline. */
  feed: { updatedOn: ISODate; values: Record<string, number>; events: EventDef[]; rewrites?: Rewrite[]; challenges?: Challenge[] };
  me: { energy: number; health: number; family: number; skill: number; offUntil?: ISODate };
  plan: { prep: number; outreach: number; family: number; /** Hours a week you spend training your team. */ coach?: number };
  job: { status: 'employed' | 'notice' | 'left'; salary: number; goodwill: number; noticeGivenOn?: ISODate; endsOn?: ISODate;
    /** The kind of workplace, from jobs.json. */ kind?: string; /** First day there, when it is not the job you began with. */ from?: ISODate;
    /** Paid by group, so summer pays less. */ byGroup?: boolean; askedOn?: ISODate; raisedOn?: ISODate; lookedOn?: ISODate; warnedOn?: ISODate;
    /** A job you accepted and have not started. */ next?: { kind: string; salary: number; on: ISODate; parts: Part[]; /** They forbid private lessons, so nobody new may start. */ strict: boolean } };
  business: {
    price: number; reputation: number; audience: number; curriculum: number;
    registeredOn?: ISODate; registerDoneOn?: ISODate;
    /** Self-employed is free and simple, but without staff or your own rented room. Missing means sole trader. */
    form?: 'self' | 'sole' | 'company'; upgradeOn?: ISODate;
    /** The district you live in, once you teach at home. */
    home?: string;
    /** Where your room lessons happen. */
    base: string; space: SpaceId;
    lease?: Lease;
    crew?: Crew;
    /** Rooms you rent there. Missing means one. */
    rooms?: number;
    /** Money off for a student who brings a friend. */
    thanks: number;
    roomDiscount?: { share: number; until: ISODate };
  };
  frugal: boolean;
  loan: number;
  law: Law; kit: Kit[]; debts: Debt[]; paper: 0 | 1 | 2;
  /** How many times you have sold belongings. There is less to sell each time. */
  sold: number;
  students: Student[];
  groups: Group[];
  sites?: Site[];
  contacts: Contact[];
  talks: Talk[];
  /** Set when your employer agrees in writing to private teaching. */
  permitOn?: ISODate;
  campaigns: Campaign[];
  rivals: Rival[];
  /** Your name in each district, and among pupils and adults. 50 is unknown. */
  standing: Record<string, number>;
  staff: Staff[];
  /** People who want to work for you, until you decide. */
  candidates: Staff[];
  results?: Outcome[];
  /** What the team did without you, for the last two months. */
  handled?: { on: ISODate; k: string; bad?: boolean; note?: string }[];
  /** Decisions the player took back from the team. Missing means the team may decide. */
  leave?: { place?: boolean; tests?: boolean; enquiry?: boolean; trial?: boolean; leaving?: boolean; film?: boolean; ads?: boolean; hire?: boolean; quits?: boolean; cover?: boolean; crew?: boolean; goal?: boolean; debts?: boolean; daily?: boolean; coach?: boolean; swap?: boolean; reps?: boolean; refer?: boolean; support?: boolean; stand?: boolean };
  /** Fixes the player picked, and since when. */
  fixes?: Partial<Record<Fix, ISODate>>;
  /** What the marketing director may spend on adverts in a month. */
  adBudget?: number;
  /** The name over every door. */
  brand?: { name: string; on: ISODate };
  /** A consulting agency, paid by the month. */
  agency?: { from: ISODate };
  /** The big goal you are working on, and the ones behind you. */
  /** What your account representatives spend their time on. Missing means both. */
  sales?: 'find' | 'both' | 'keep';
  /** Account representatives without own hours work full-time. Missing in games from before that. */
  fullTime?: boolean;
  /** Careers that began with the checked numbers of January 2027. */
  real?: boolean;
  /** What you decided for the summer of this year. */
  summer?: { year: number; plan: 'hold' | 'course' | 'keep' };
  /** How much of your teaching is written down, out of 100, and whether you are writing now. */
  method?: number; writing?: boolean;
  /** Months in a row that a branch lost money, by branch. 0 is the first one. */
  red?: Record<string, number>;
  /** Your name at the start of this month. It can only rise a little from there. */
  nameWas?: number;
  /** The last time you promised a class and did not move. */
  brokeOn?: ISODate;
  life?: LifeItem[];
  bought?: { id: number; name: string; cost: number; good: Good; on: ISODate; gain: number }[];
  /** Since when you chose to stay small. */
  small?: ISODate;
  /** Parts of the career you finished. It always goes on. */
  chapters?: { kind: 'small' | 'back' | 'sell' | 'chain'; on: ISODate; stats: [string, string][] }[];
  /** What you did about a half-price center, by district. */
  centers?: Record<string, 'proof' | 'cut' | 'run'>;
  /** People who left long ago. Never changed, only added to. */
  past?: Student[];
  quest?: Quest; projects?: Project[]; quests?: { id: string; title: string; on: ISODate; won: boolean; goal: string }[];
  /** How hard the game pushes: 1 is normal. It rises when you win and falls when you lose. */
  hard?: number;
  /** Things that are different in the city for a while. */
  twists?: Twist[];
  commitments: Commitment[];
  ledger: LedgerEntry[];
  inbox: Card[];
  scheduled: Scheduled[];
  seen: Record<string, ISODate>;
  log: LogEntry[];
}
