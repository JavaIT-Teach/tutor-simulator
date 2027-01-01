import assumptionsJson from '../data/assumptions.json';
import districtsJson from '../data/districts.json';
import spacesJson from '../data/spaces.json';
import holidaysJson from '../data/holidays.json';
import calendarJson from '../data/calendar.json';
import { paperCost } from './office';
import { onTrack } from './results';
import { growth, lineOf } from './economy';
import type { Knob, Assumption, Cause, Crew, Dept, Fix, Group, ISODate, Job, Lease, LedgerEntry, LogEntry, MoneyCategory, Part, Pattern, Role, Student, World } from './types';
import { addDays, daysBetween, monthOf, weekday } from './dates';

const FIELDS: Record<string, [string, string]> = {
  density: ['How many people look for English', 'x normal'], income: ['What families can pay', 'x normal'], sens: ['How much price matters', 'x normal'],
  rent: ['Room prices', 'x normal'], rivals: ['Other tutors and centers', 'x normal'], west: ['How modern habits are', 'out of 100'],
};
export type DistrictKey = 'density' | 'income' | 'sens' | 'rent' | 'rivals' | 'west';
export interface District { id: string; name: string; col: number; row: number; look: string }
export const DISTRICTS = districtsJson.districts as District[];
export type SpaceId = 'home' | 'cowork' | 'cafe' | 'classroom' | 'own';
export interface Space { id: SpaceId; name: string; short: string; max: number; points: number; why: string }
export const SPACES = spacesJson.spaces as Space[];
export const ASSUMPTIONS: Assumption[] = [
  ...(assumptionsJson as Assumption[]),
  ...districtsJson.districts.flatMap((d) => Object.entries(d.values).map(([k, value]) => ({
    id: `dist.${d.id}.${k}`, group: d.name, name: FIELDS[k]![0], value, unit: FIELDS[k]![1], label: 'guess' as const,
    ...((d.facts as Record<string, object>)[k] ?? {}),
  }))),
];
export const districtName = (id: string) => DISTRICTS.find((d) => d.id === id)?.name ?? id;
/** Rough distance: how many districts you cross. */
export function steps(a: string, b: string): number {
  const x = DISTRICTS.find((d) => d.id === a), y = DISTRICTS.find((d) => d.id === b);
  return x && y ? Math.abs(x.col - y.col) + Math.abs(x.row - y.row) : 0;
}
const defaults = new Map(ASSUMPTIONS.map((a) => [a.id, a.value])), rising = new Map(ASSUMPTIONS.flatMap((a) => { const l = lineOf(a.id); return l ? [[a.id, l] as const] : []; }));

/** Read one tunable number: the player's own figure first, then the weekly update, then the default. Prices are those of January 2027 and rise from there. */
export function num(w: Pick<World, 'overrides' | 'feed'> & Partial<Pick<World, 'seed' | 'date' | 'real'>>, id: string): number {
  const d = defaults.get(id);
  if (d === undefined) throw new Error(`Unknown assumption: ${id}`);
  const v = w.overrides[id] ?? w.feed.values[id] ?? d, line = rising.get(id);
  if (!line || !w.real) return v;
  const up = v * growth(w)[line]; return v >= 1000 ? Math.round(up / 1000) * 1000 : up;
}

/** How much stronger or weaker something is right now. Several changes at once multiply, within limits. */
export const knob = (w: Pick<World, 'twists'>, k: Knob): number => (w.twists ? Math.min(2.2, Math.max(0.35, w.twists.reduce((n, t) => (t.knob === k ? n * t.times : n), 1))) : 1);

// ---- random numbers (mulberry32; the state is saved, so runs can be replayed) ----
export function rand(w: World): number {
  w.rng = (w.rng + 0x6d2b79f5) >>> 0;
  let t = w.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const chance = (w: World, p: number) => rand(w) < p;
export const randInt = (w: World, a: number, b: number) => a + Math.floor(rand(w) * (b - a + 1));
export const pick = <T,>(w: World, xs: readonly T[]): T => xs[Math.floor(rand(w) * xs.length)];
export const clamp = (x: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, x));
export const newId = (w: World) => w.nextId++;

/**
 * A copy that is safe to change. History entries, paid ledger lines and feed events are never
 * edited after they are written, so those are shared instead of copied. This keeps long careers fast.
 */
/** Deep copy of plain data. The world holds only plain objects, lists, text and numbers, so this is safe and about ten times faster than structuredClone. */
function copy<X>(x: X): X {
  if (typeof x !== 'object' || x === null) return x;
  if (Array.isArray(x)) return x.map(copy) as X;
  const o: Record<string, unknown> = {};
  for (const k in x) o[k] = copy(x[k]);
  return o as X;
}
export function clone(w: World): World {
  const { log: l, ledger, feed, students, past, results, ...rest } = w;
  // people who left stay as they are, unless a card, a plan or a conversation still points at them
  const inUse = new Set<unknown>([...w.inbox.map((c) => c.ctx.sid), ...w.scheduled.map((c) => c.ctx.sid), ...w.talks.map((t) => t.sid)]);
  return { ...copy(rest), students: students.map((s) => (s.status === 'left' && !inUse.has(s.id) ? s : copy(s))), feed, ...(past && { past }), ...(results && { results: results.map((o) => ({ ...o })) }), log: l.slice(), ledger: ledger.map((e) => (e.paidOn ? e : { ...e })) };
}

// ---- work out once ----
/**
 * Many screens and decisions ask for the same lists and sums. While nobody changes the world, each one is worked out once.
 * `settled` is for a world on the screen: those are never changed, only replaced. `still` is for a piece of work that only reads.
 */
const answers = new WeakMap<World, Map<string, unknown>>();
export const settled = (w: World): World => { if (!answers.has(w)) answers.set(w, new Map()); return w; };
export function still<X>(w: World, job: () => X): X {
  if (answers.has(w)) return job();
  answers.set(w, new Map()); try { return job(); } finally { answers.delete(w); }
}
export function once<X>(w: World, key: string, make: () => X): X {
  const have = answers.get(w); if (!have) return make();
  if (!have.has(key)) have.set(key, make());
  return have.get(key) as X;
}

// ---- history ----
export function log(w: World, dept: Dept, title: string, o: { detail?: string; causes?: Cause[]; major?: boolean; tone?: 'good' | 'bad' } = {}): LogEntry {
  const e: LogEntry = { id: newId(w), date: w.date, dept, title, causes: o.causes ?? [], detail: o.detail, major: o.major, tone: o.tone };
  w.log.push(e);
  return e;
}

// ---- money: whole sum only ----
export function post(w: World, category: MoneyCategory, amount: number, note: string, o: Partial<LedgerEntry> = {}): LedgerEntry {
  const e: LedgerEntry = { id: newId(w), date: w.date, category, amount: Math.round(amount), note, dueOn: w.date, paidOn: w.date, ...o };
  w.ledger.push(e);
  return e;
}
/** Record money that is owed but has not arrived. */
export function owe(w: World, category: MoneyCategory, amount: number, note: string, o: Partial<LedgerEntry> = {}): LedgerEntry {
  const e = post(w, category, amount, note, o);
  delete e.paidOn;
  return e;
}
export const cash = (w: World) => once(w, 'cash', () => w.ledger.reduce((s, e) => (e.paidOn && !e.void ? s + e.amount : s), 0));
export const unpaid = (w: World) => w.ledger.filter((e) => !e.paidOn && !e.void);

/** Totals of money that really moved between two dates, inclusive. */
export function totals(w: World, from: ISODate, to: ISODate) {
  const by: Partial<Record<MoneyCategory, number>> = {};
  let income = 0, spent = 0;
  for (const e of w.ledger) {
    if (!e.paidOn || e.void || e.paidOn < from || e.paidOn > to) continue;
    if (e.category === 'opening' || e.category === 'correction') continue;
    by[e.category] = (by[e.category] ?? 0) + e.amount;
    if (e.category === 'loan') continue; // borrowing is not income
    if (e.amount > 0) income += e.amount; else spent -= e.amount;
  }
  return { income, spent, net: income - spent, by };
}

// ---- calendar ----
export function holiday(d: ISODate): string | undefined {
  return holidaysJson.fixed.find((h) => h.md === d.slice(5))?.name ?? holidaysJson.moving.find((h) => h.date === d)?.name;
}
/** A longer time when the city is different, like Ramadan. */
export const PERIODS = calendarJson.periods;
export const period = (d: ISODate) => PERIODS.find((p) => p.from <= d && d <= p.to);
export function lessonDays(pattern: Pattern, perWeek: number): number[] {
  const all = pattern === 'A' ? [1, 3, 5] : [2, 4, 6];
  return perWeek >= 3 ? all : all.slice(0, 2);
}
export const patternName = (p: Pattern, perWeek: number) =>
  lessonDays(p, perWeek).map((d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(', ');
export const PARTS: Part[] = ['morning', 'afternoon', 'evening'];

// ---- standing facts about the world ----
export const working = (w: World) => w.job.status !== 'left';
export const canTeach = (w: World) => !w.job.next?.strict && (!working(w) || w.setup.privateWork === 'allowed' || !!w.permitOn);
export const canAdvertise = (w: World) => !working(w) || w.setup.privateWork !== 'noWorkNoAds' || !!w.permitOn;
export const isRegistered = (w: World) => !!w.business.registeredOn;
export const isSelf = (w: World) => w.business.form === 'self';
/** Only a sole trader may hire people or rent a place of their own. */
export const isTrader = (w: World) => isRegistered(w) && !isSelf(w);
/** What the job pays in this month. Groups close in summer. */
export const payIn = (w: World, month: number) => Math.round(w.job.salary * (w.job.byGroup && month >= 6 && month <= 8 ? 1 - num(w, 'job.summerCut') / 100 : 1));
// a list that was kept is handed out as a copy, so nobody can disturb it
export const activeStudents = (w: World) => once(w, 'active', () => w.students.filter((s) => s.status === 'active')).slice();
export const waiting = (w: World) => w.students.filter((s) => s.status === 'waiting');
const openNow = (w: World): readonly Group[] => once(w, 'open', () => w.groups.filter((g) => !g.closedOn));
export const openGroups = (w: World) => openNow(w).slice();
const inGroup = (s: Student) => s.status === 'active' || s.status === 'paused';
function byGroup(w: World) { const m = new Map<number, Student[]>(); for (const s of w.students) if (s.groupId !== undefined && inGroup(s)) { const l = m.get(s.groupId); if (l) l.push(s); else m.set(s.groupId, [s]); } return m; }
export const membersOf = (w: World, gid: number) => (answers.has(w) ? once(w, 'members', () => byGroup(w)).get(gid)?.slice() ?? [] : w.students.filter((s) => s.groupId === gid && inGroup(s)));
export const partBusy = (w: World, part: Part) => (working(w) && w.setup.busyParts.includes(part)) || !!w.job.next?.parts.includes(part);
export const isOff = (w: World) => !!w.me.offUntil && w.date <= w.me.offUntil;

/** How many lessons fit into one morning, afternoon or evening. */
export const slotsIn = (w: World) => Math.max(1, Math.min(3, Math.floor(num(w, 'time.partHours') * 60 / w.setup.lessonMinutes)));
const STARTS: Record<Part, number> = { morning: 9 * 60, afternoon: 13 * 60, evening: 17 * 60 + 30 };
export const startTime = (w: World, part: Part, slot = 0) => { const m = STARTS[part] + slot * w.setup.lessonMinutes; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
/** "Mon, Wed, Fri, 19:00" */
export const groupName = (w: World, g: Pick<Group, 'pattern' | 'part' | 'slot'>) => `${patternName(g.pattern, w.setup.lessonsPerWeek)}, ${startTime(w, g.part, g.slot)}`;

export interface Spot { pattern: Pattern; part: Part; slot: number }
/** How many groups can meet in one place at the same time. By the hour there is always one more room. */
export const roomsAt = (w: World, at?: number) => { const x = siteOf(w, at); return x.space === 'own' ? x.rooms ?? 1 : x.space === 'classroom' || x.space === 'home' ? 1 : Infinity; };
/** Every group that meets at this time, anywhere. */
const timeOf = (g: { part: Part; pattern: Pattern; slot?: number }) => `${g.part}${g.pattern}${g.slot ?? 0}`;
const meeting = (w: World, spot: Spot): readonly Group[] => (answers.has(w)
  ? once(w, 'times', () => { const m = new Map<string, Group[]>(); for (const g of openNow(w)) { const k = timeOf(g), l = m.get(k); if (l) l.push(g); else m.set(k, [g]); } return m; }).get(timeOf(spot)) ?? []
  : openNow(w).filter((g) => g.part === spot.part && g.pattern === spot.pattern && (g.slot ?? 0) === spot.slot));
const meetThen = (w: World, spot: Spot, at?: number) => meeting(w, spot).filter((g) => g.place === 'room' && g.at === at);
/** Is every room there taken at this time? */
export const roomBusy = (w: World, spot: Spot, at?: number, but?: number) => meetThen(w, spot, at).filter((g) => g.id !== but).length >= roomsAt(w, at);
/** Groups that have no room, because another group is in it. The smallest one has to go. */
export const clashes = (w: World, at?: number): Group[] => PARTS.flatMap((part) => (['A', 'B'] as Pattern[]).flatMap((pattern) => [0, 1, 2].flatMap((slot) => meetThen(w, { part, pattern, slot }, at).sort((a, b) => membersOf(w, b.id).length - membersOf(w, a.id).length).slice(roomsAt(w, at)))));
/** How much of a branch is in use, from 0 to 1. */
export const usedShare = (w: World, at?: number) => openGroups(w).filter((g) => g.place === 'room' && g.at === at).length / (slotsIn(w) * 6 * Math.min(9, roomsAt(w, at)));
/** What stops this teacher (you, if none is named) from teaching here at this time. One room holds one group at a time. */
export function spotTaken(w: World, spot: Spot, teacher?: number, place?: 'room' | 'online', at?: number): 'job' | 'teacher' | 'room' | undefined {
  if (!teacher && partBusy(w, spot.part)) return 'job';
  if (meeting(w, spot).some((g) => g.teacher === teacher)) return 'teacher';
  return place === 'room' && roomBusy(w, spot, at) ? 'room' : undefined;
}
/** The first free time in one part of the day. */
export const freeSpot = (w: World, part: Part, teacher?: number, place?: 'room' | 'online', at?: number): Spot | undefined => once(w, `spot ${part} ${teacher} ${place} ${at}`, () => findSpot(w, part, teacher, place, at));
function findSpot(w: World, part: Part, teacher?: number, place?: 'room' | 'online', at?: number): Spot | undefined {
  for (let slot = 0; slot < slotsIn(w); slot++) for (const pattern of ['A', 'B'] as Pattern[]) if (!spotTaken(w, { pattern, part, slot }, teacher, place, at)) return { pattern, part, slot };
  return undefined;
}
/** Could this person take this group as well? */
export const canTakeGroup = (w: World, gid: number, teacher?: number) => {
  const g = w.groups.find((x) => x.id === gid)!;
  return (!!teacher || !partBusy(w, g.part)) && !openGroups(w).some((x) => x.id !== gid && x.part === g.part && x.pattern === g.pattern && (x.slot ?? 0) === (g.slot ?? 0) && x.teacher === teacher);
};
export const ROLES: Record<Role, { name: string; a: string; pay: string }> = {
  assistant: { name: 'Account representative', a: 'an account representative', pay: 'staff.assistantMonth' }, teacher: { name: 'Teacher', a: 'a teacher', pay: 'staff.teacherLesson' },
  marketing: { name: 'Marketing director', a: 'a marketing director', pay: 'staff.marketingMonth' }, hr: { name: 'HR director', a: 'an HR director', pay: 'staff.hrMonth' }, manager: { name: 'Branch manager', a: 'a branch manager', pay: 'staff.managerMonth' },
  finance: { name: 'Finance manager', a: 'a finance manager', pay: 'staff.financeMonth' }, head: { name: 'Head of teaching', a: 'a head of teaching', pay: 'staff.headMonth' }, sales: { name: 'Head of sales', a: 'a head of sales', pay: 'staff.salesMonth' },
  support: { name: 'Support teacher', a: 'a support teacher', pay: 'staff.supportMonth' },
};
export const per = (r: Role) => (r === 'teacher' ? 'a lesson' : 'a month');
/** Somebody with this job who is at work today. */
/** The first account rep starts with a quarter of the full hours. */
export const startHours = (w: World) => num(w, 'staff.assistantHours') / 4;
export const inOffice = (w: World, r: Role) => w.staff.find((s) => s.role === r && (!s.offUntil || s.offUntil < w.date));
/** Who does the tax papers. A finance manager does them as part of the job. */
export const papersBy = (w: World): 'me' | 'accountant' | 'finance' => (w.staff.some((s) => s.role === 'finance') ? 'finance' : w.law.files);
/** Does the head of teaching run this now? */
export const on = (w: World, k: Fix) => !!w.fixes?.[k] && !!inOffice(w, 'head');
/** Students who will miss their goal if nothing changes. */
export const behind = (w: World) => still(w, () => once(w, 'behind', () => activeStudents(w).filter((s) => !onTrack(w, s)).length));
/** What the fixes cost in a month. */
export const measureCost = (w: World, f: World['fixes'] = w.fixes) => (f?.extra ? Math.ceil(behind(w) / 8) * num(w, 'staff.teacherLesson') * 52 / 12 : 0) + (f?.mock ? activeStudents(w).filter((s) => s.aim && daysBetween(w.date, s.aim.by) < 60).length * num(w, 'teach.mock') : 0);
/** Branches: places with your own rent and your own door. */
export const branches = (w: World) => allSites(w).filter((at) => siteOf(w, at).space === 'own');
export const managerOf = (w: World, at?: number) => (siteOf(w, at).space === 'own' ? w.staff.find((s) => s.role === 'manager' && s.at === at) : undefined);
export const crewPay = (w: World, k: 'cleaner' | 'guard') => num(w, `staff.${k}Month`);
export const crewOf = (w: World, at?: number) => { const x = siteOf(w, at), on = (d?: string) => x.space === 'own' && !!d && d !== 'no'; return { cleaner: on(x.crew?.cleaner), guard: on(x.crew?.guard) }; };
export const crewCost = (w: World, at?: number) => { const c = crewOf(w, at); return (c.cleaner ? crewPay(w, 'cleaner') : 0) + (c.guard ? crewPay(w, 'guard') : 0); };
/** People you look after yourself. An HR director takes over the account representatives and teachers, a head of teaching the support teachers, a head of sales the account representatives, and a branch manager the teachers in that branch. */
export const underYou = (w: World) => { const hr = inOffice(w, 'hr'), boss = inOffice(w, 'sales'); return w.staff.filter((s) => s.role === 'support' ? !hr && !inOffice(w, 'head') : !(boss && s.role === 'assistant') && (s.role !== 'assistant' && s.role !== 'teacher') || !(hr || (s.role === 'teacher' && openGroups(w).some((g) => g.teacher === s.id && g.place === 'room' && managerOf(w, g.at))))).length; };
/** Hours a week that go into finding people: yours, and those of your marketing director. */
export const outreachNow = (w: World) => { const x = inOffice(w, 'marketing'); return w.plan.outreach + (x ? num(w, 'staff.marketHours') * (0.5 + x.skill / 120) : 0); };
export const teachers = (w: World) => w.staff.filter((s) => s.role === 'teacher');
export const myGroups = (w: World) => openGroups(w).filter((g) => !g.teacher);
/** What it costs to furnish one teaching room. Careers from January 2027 use shop prices. */
export const ownSetup = (w: World) => num(w, w.real ? 'space.setupReal' : 'space.ownSetup');
/** Tax on fees: a company pays more than a sole trader. */
export const feeTax = (w: World) => num(w, w.law.big ? 'tax.big' : w.business.form === 'company' ? 'tax.company' : 'tax.turnover');
export const lessonsAMonth = (w: World) => w.setup.lessonsPerWeek * 52 / 12;

export const dist = (w: Pick<World, 'overrides' | 'feed'>, id: string, key: DistrictKey) => num(w, `dist.${id}.${key}`);
export const sitesOf = (w: World) => w.sites ?? [];
/** Your first place, or the other one with this number. */
export const siteOf = (w: World, at?: number): { base: string; space: SpaceId; lease?: Lease; crew?: Crew; rooms?: number } => (at ? sitesOf(w).find((x) => x.id === at) : undefined) ?? w.business;
/** Every place you teach. Undefined is the first one. */
export const allSites = (w: World): (number | undefined)[] => [undefined, ...sitesOf(w).map((x) => x.id)];
/** From this many students an online start moves to class. Less if your place holds fewer. */
export const earlyAt = (w: World) => Math.min(num(w, 'rule.room'), Math.max(...allSites(w).map((at) => groupMax(w, 'room', at))));
/** What they pay in class. */
export const fullPrice = (s: Student) => (s.off ? Math.round(s.price / (1 - s.off / 100) / 10) * 10 : s.price);
/** What they pay while their group is online and waits for a class. */
export const earlyPrice = (w: World, s: Student) => Math.round(fullPrice(s) * (1 - Math.min(90, num(w, 'early.off')) / 100));
export function setRate(w: World, s: Student, early: boolean) {
  if (early && !s.off) { s.price = earlyPrice(w, s); s.off = Math.min(90, num(w, 'early.off')); } else if (!early && s.off) { s.price = fullPrice(s); delete s.off; }
}
/** Steps between somebody's home and a place. Next door does not count. */
export const farFrom = (w: World, s: Student, at?: number) => Math.max(0, steps(s.district, siteOf(w, at).base) - 1);
/** "In a room", or the name of the district when you have several places. */
export const roomWord = (w: World, at?: number) => (sitesOf(w).length ? `In ${districtName(siteOf(w, at).base)}` : 'In a room');
export const spaceNow = (w: World, at?: number) => SPACES.find((s) => s.id === siteOf(w, at).space)!;
export const ownRent = (w: World, district: string) => Math.round(num(w, 'space.ownMonth') * dist(w, district, 'rent') / 10_000) * 10_000;
/** Most students one group can hold. */
export const groupMax = (w: World, place: 'room' | 'online', at?: number) => Math.min(num(w, 'group.max'), place === 'room' ? spaceNow(w, at).max : 99);

/** Cost of one lesson where you teach now. Your own room costs nothing extra per lesson. */
export function roomCostPerLesson(w: World, space: SpaceId = w.business.space, district = w.business.base): number {
  const rent = dist(w, district, 'rent');
  if (space === 'own' || space === 'home') return 0;
  if (space === 'cafe') return Math.round(num(w, 'space.cafeLesson') * rent);
  if (space === 'classroom') return Math.round((w.setup.lessonMinutes / 60) * num(w, 'space.classroomHour') * rent);
  const step = num(w, 'room.billingStep');
  const minutes = Math.ceil(w.setup.lessonMinutes / step) * step;
  const d = w.business.roomDiscount;
  const off = d && w.date <= d.until ? d.share : 0;
  return Math.round((minutes / 60) * num(w, 'room.hourly') * rent * (1 - off));
}
export const roomCostPerMonth = (w: World, space?: SpaceId, district?: string) => Math.round(roomCostPerLesson(w, space, district) * w.setup.lessonsPerWeek * 52 / 12);

/** The same for one of your places. */
export const roomCostAt = (w: World, at?: number) => { const x = siteOf(w, at); return roomCostPerMonth(w, x.space, x.base); };

// ---- the week ----
export function lessonHours(w: World): number {
  return myGroups(w).reduce((h, g) =>
    h + w.setup.lessonsPerWeek * (w.setup.lessonMinutes + (g.place === 'room' ? num(w, 'time.lessonOverhead') * (siteOf(w, g.at).space === 'home' ? 0.3 : 1) : 0)) / 60, 0);
}
const OFFICE = ['late', 'absent', 'progress', 'leaving'] as const;
export const JOBS: Record<Job, Role> = { enquiry: 'assistant', late: 'assistant', absent: 'assistant', progress: 'assistant', leaving: 'assistant', goal: 'assistant', trial: 'teacher' };
/** Does somebody on the team do this for you? */
export const onTask = (w: World, t: Job) => w.leave?.[t as 'enquiry'] !== false && w.staff.some((s) => s.role === JOBS[t]);
/** Messages, payments and looking after your team. */
const lately = (w: World, d?: ISODate) => !!d && daysBetween(d, w.date) < 28;
export const enquiriesLately = (w: World) => w.students.filter((s) => lately(w, s.askedOn)).length;
export const adminHours = (w: World) =>
  (onTask(w, 'enquiry') ? 0 : enquiriesLately(w) / 4 * num(w, 'time.perEnquiry')) + (onTask(w, 'trial') ? 0 : w.students.filter((s) => lately(w, s.tried)).length / 4 * num(w, 'time.perTrial')) +
  activeStudents(w).length * num(w, 'time.adminPerStudent') * (1 - OFFICE.filter((t) => onTask(w, t)).length / OFFICE.length) + underYou(w) * num(w, 'time.perStaff') + branches(w).filter((at) => !managerOf(w, at)).length * num(w, 'time.perBranch') + (isRegistered(w) && papersBy(w) === 'me' ? num(w, 'time.papers') : 0);
export function week(w: World) {
  const job = working(w) ? w.setup.jobHours : 0;
  const extra = w.commitments.reduce((h, c) => h + c.hours, 0) + (w.writing ? 4 : 0);
  const lessons = lessonHours(w);
  const { prep, outreach, family } = w.plan, coach = w.staff.length ? w.plan.coach ?? 0 : 0, admin = adminHours(w), own = lifeHours(w);
  const rest = num(w, 'time.available') - job - extra - lessons - admin - prep - outreach - family - coach - own;
  return { job, extra, lessons, admin, prep, outreach, family, coach, own, rest };
}
export function prepNeeded(w: World): number {
  return myGroups(w).length * num(w, 'time.prepPerGroup') * (1 - w.business.curriculum / 200);
}
export function nextWeekday(d: ISODate, wd: number): ISODate {
  let x = addDays(d, 1);
  while (weekday(x) !== wd) x = addDays(x, 1);
  return x;
}

// ---- outlook ----
/** Everyday living costs in a month, in today's prices. */
export const everyday = (w: World) => Math.round(w.setup.monthlyExpenses * growth(w).prices * (w.frugal ? 0.8 : 1));
/** Your own monthly list, such as a gym, without what the living costs already hold. */
export const lifeCost = (w: World) => (w.life ?? []).reduce((n, x) => n + (x.inside ? 0 : x.cost), 0);
export const lifeHours = (w: World) => (w.life ?? []).reduce((n, x) => n + x.hours, 0);
/** Everything you need to live for a month. */
export const livingNow = (w: World) => everyday(w) + lifeCost(w);
const leases = (w: World) => (w.business.lease?.monthly ?? 0) + sitesOf(w).reduce((s, x) => s + (x.lease?.monthly ?? 0), 0);
export const monthlyPicture = (w: World) => ({ ...still(w, () => once(w, 'month', () => picture(w))) });
function picture(w: World) {
  const fees = activeStudents(w).reduce((s, x) => s + x.price, 0);
  const room = openGroups(w).filter((g) => g.place === 'room').reduce((s, g) => s + roomCostAt(w, g.at), 0) + (w.business.lease?.monthly ?? 0) + sitesOf(w).reduce((s, x) => s + (x.lease?.monthly ?? 0), 0) + (knob(w, 'rent') - 1) * leases(w);
  const base = isRegistered(w) ? fees * feeTax(w) / 100 + num(w, 'tax.baseUnit') * (isSelf(w) ? num(w, 'tax.selfSocial') / 12 : num(w, 'tax.socialUnits')) : 0;
  const wages = w.staff.reduce((s: number, x) => s + (x.role !== 'teacher' ? x.wage : x.wage * lessonsAMonth(w) * openGroups(w).filter((g) => g.teacher === x.id).length), 0) * knob(w, 'wages') + branches(w).reduce((s: number, at) => s + crewCost(w, at), 0) + (inOffice(w, 'head') ? measureCost(w) : 0);
  const payTax = w.real ? w.staff.filter((x) => x.papers !== 'none').reduce((s, x) => s + (x.role !== 'teacher' ? x.wage : x.wage * lessonsAMonth(w) * openGroups(w).filter((g) => g.teacher === x.id).length), 0) * num(w, 'tax.pay') / 100 : 0;
  const side = w.commitments.reduce((s, c) => s + c.weeklyPay * 52 / 12, 0);
  const salary = working(w) ? payIn(w, monthOf(w.date)) : 0;
  const living = livingNow(w), debts = w.debts.reduce((s, d) => s + Math.min(d.left, d.monthly), 0);
  const tax = base + payTax + (w.business.form === 'company' ? living * num(w, 'tax.dividend') / 100 : 0);
  const office = (isRegistered(w) && papersBy(w) === 'accountant' ? num(w, 'office.accountant') : 0) + paperCost(w) + (w.agency ? num(w, 'office.agency') : 0);
  return { fees, room, tax, wages, office, debts, side, salary, living, business: Math.round(fees - room - tax - wages - office), net: Math.round(fees + side + salary - room - tax - wages - office - debts - living) };
}
/** Straight-line forecast: when does cash run out if nothing changes? */
export const cashRunsOut = (w: World, jobEnds: ISODate | undefined = w.job.endsOn) => once(w, `out ${jobEnds}`, () => runsOut(w, jobEnds));
function runsOut(w: World, jobEnds?: ISODate): ISODate | undefined {
  const m = monthlyPicture(w);
  let c = cash(w);
  for (let i = 1; i <= 730; i++) {
    const d = addDays(w.date, i);
    const salary = working(w) && (!jobEnds || d <= jobEnds) ? m.salary : 0;
    const side = w.commitments.reduce((s, x) => s + (d <= x.until ? x.weeklyPay / 7 : 0), 0);
    c += (salary + m.fees - m.room - m.tax - m.wages - m.office - m.debts - m.living) * 12 / 365 + side;
    if (c < 0) return d;
  }
  return undefined;
}
export const monthsUntil = (w: World, d: ISODate) => daysBetween(w.date, d) / 30.4;

/**
 * Money inside any text is stored as a marked amount in sum, for example ⟦700000⟧.
 * The interface turns it into sum or dollars when it is shown, so old history switches too.
 */
export const money = (n: number) => `⟦${Math.round(n)}⟧`;

/** Change satisfaction and remember why, so a later decision to leave can be explained. */
export function addToFactor(s: { satisfaction: number; factors: Record<string, number> }, factor: string, points: number) {
  if (!points) return;
  const before = s.satisfaction;
  s.satisfaction = clamp(before + points);
  s.factors[factor] = (s.factors[factor] ?? 0) + (s.satisfaction - before);
}
export function factorCauses(s: { factors: Record<string, number> }, sign: 1 | -1, n = 3): Cause[] {
  return Object.entries(s.factors)
    .filter(([, v]) => v * sign >= 0.5)
    .sort((a, b) => (b[1] - a[1]) * sign)
    .slice(0, n)
    .map(([label, v]) => ({ label, points: Math.round(v) }));
}
export const daysIn = (w: World) => daysBetween(w.setup.startDate, w.date);
