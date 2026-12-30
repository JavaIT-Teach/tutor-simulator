import type { SpaceId } from './core';
import type { Role, TaskId, OwnStep } from '../data/sops';
import type { EventDef, Rewrite } from '../data/events';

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
  price: number; groupId?: number; joinedOn?: ISODate; nextFeeOn?: ISODate; feeCount: number; waitingSince?: ISODate;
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
  /** Lessons missed in a row. */
  streak?: number;
  source: string; factors: Record<string, number>; attended: number; missed: number;
}

export interface Group {
  id: number; pattern: Pattern; part: Part; place: 'room' | 'online';
  openedOn: ISODate; closedOn?: ISODate; roomOwed: number; lessons: number; lastQuality?: number;
  /** First, second or third lesson in that part of the day. Missing means first. */
  slot?: number;
  /** Who teaches it: a member of staff, -1 for nobody, or nothing for you. */
  teacher?: number;
}

/** One paid push in one district. */
export interface Campaign { id: number; channel: string; district: string; budget: number; from: ISODate; until: ISODate; expected: number;
  /** What the advert says: nothing special, a low price, or the number of a result. */
  say?: 'price' | number }
export interface Rival { id: string; name: string; district: string; price: number; strength: number; heat: number; lastMove?: string }

export interface Staff {
  id: number; name: string; role: Role; from: ISODate;
  /** Sum a month for an assistant, sum a lesson for a teacher. */
  wage: number; owed: number;
  /** Hours a week for an assistant. Missing means the usual contract. */
  hours?: number;
  /** What they signed. Missing means a normal contract. */
  papers?: 'trial' | 'full' | 'none';
  // hidden until you see them work
  skill: number; warm: number; loyal: number; mood: number;
  seen?: boolean; minutes: number; offUntil?: ISODate; about: string;
}
/** One block of an SOP. */
/** `text` holds the player's own words. Until the weekly review knows them, the ready-made block `a` or `c` still counts ('' when there is none). */
export type Step = { id: number; t: 'do'; a: string; text?: string; k?: 'say' | 'do' | 'hand' } | { id: number; t: 'wait'; days: number } | { id: number; t: 'if'; c: string; text?: string; yes: Step[]; no: Step[] };
export interface SopVersion { n: number; from: ISODate; steps: Step[]; runs: number; ok: number; failed: number; passed: number; /** How often each block was where it went wrong. */ fails: Record<number, number> }
export interface Sop { on: boolean; use: number; versions: SopVersion[] }
export interface Mark { step: number; n: number; date: ISODate; text: string; points?: number; note?: string; gap?: boolean; /** The lines that did harm: the words of the line, the points, and who in a lesson. */ why?: { k: string; by: number; who?: string[] }[]; lack?: string; again?: boolean }
export interface Run {
  id: number; task: TaskId; v: number; staff: number; sid?: number; eid?: number; gid?: number;
  from: ISODate; on: ISODate; pc: number; mood: number; min: number; know: string[]; marks: Mark[];
  state: 'open' | 'ok' | 'failed' | 'boss'; end?: string; bad?: number; /** The chance of a yes, when they were asked. */ odds?: number; /** What weighed besides the steps. */ extra?: Cause[]; /** The steps ended too early. */ out?: boolean; ctx: Record<string, string | number>; causes: Cause[];
}

export interface Commitment { id: number; label: string; hours: number; until: ISODate; weeklyPay: number }

export interface Card { id: number; def: string; date: ISODate; ctx: Record<string, string | number>; causes: Cause[] }
export interface ChoiceView { id: string; label: string; hint?: string; locked?: string; /** Why this one fits best, if it does. */ best?: string }
export interface CardView { dept: Dept; title: string; body: string; quote?: string; choices: ChoiceView[]; /** Short facts shown with a small picture instead of a sentence. */ facts?: [string, string][]; stats?: [string, string][]; lines?: Talk['lines']; /** How a talk is going, from 1 (badly) to 4 (they are ready). */ level?: number }
export interface Result { title: string; text: string; causes: Cause[]; tone?: 'good' | 'bad' }

export interface Scheduled { id: number; on: ISODate; def: string; ctx: Record<string, string | number>; causes: Cause[] }

export interface World {
  schema: 5;
  seed: number; rng: number; nextId: number;
  date: ISODate;
  setup: Setup;
  /** The player's own figures. World updates never touch these. */
  overrides: Record<string, number>;
  /** Figures and events from the weekly world update, copied in so the save works offline. */
  feed: { updatedOn: ISODate; values: Record<string, number>; events: EventDef[]; rewrites?: Rewrite[]; steps?: OwnStep[] };
  me: { energy: number; health: number; family: number; skill: number; offUntil?: ISODate };
  plan: { prep: number; outreach: number; family: number; /** Hours a week you spend training your team. */ coach?: number };
  job: { status: 'employed' | 'notice' | 'left'; salary: number; goodwill: number; noticeGivenOn?: ISODate; endsOn?: ISODate };
  business: {
    price: number; reputation: number; audience: number; curriculum: number;
    registeredOn?: ISODate; registerDoneOn?: ISODate;
    /** Where your room lessons happen. */
    base: string; space: SpaceId;
    lease?: { monthly: number; deposit: number; until: ISODate };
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
  sops: Partial<Record<TaskId, Sop>>;
  results?: Outcome[];
  /** The player's own steps that were already handed in for review. */
  asked?: string[];
  /** The latest pieces of work done by your team, with every step. */
  runs: Run[];
  /** What the team did without you, for the last two months. */
  handled?: { on: ISODate; k: string; bad?: boolean }[];
  /** Decisions the player took back from the team. Missing means the team may decide. */
  leave?: { place?: boolean; tests?: boolean };
  commitments: Commitment[];
  ledger: LedgerEntry[];
  inbox: Card[];
  scheduled: Scheduled[];
  seen: Record<string, ISODate>;
  log: LogEntry[];
}
