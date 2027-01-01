/**
 * How the city changes: prices, rents, pay, demand, and the half-price centers in schools.
 * Everything follows from the seed and the date, so nothing is stored and the player is never told which of the three ways it goes.
 */
import economy from '../data/economy.json';
import districts from '../data/districts.json';
import type { ISODate, World } from './types';
import { addDays, daysBetween } from './dates';

export type Mood = 'good' | 'mid' | 'bad';
export type Line = 'prices' | 'fees' | 'rent' | 'pay' | 'demand';
type Seen = Pick<World, 'seed' | 'date' | 'real'>;
const LINES: Line[] = ['prices', 'fees', 'rent', 'pay', 'demand'];
/** A fixed number from 0 to 1, different for each career and question. */
function draw(seed: number, salt: number) {
  let t = (Math.imul(seed ^ 0x9e3779b9, 2654435761) + Math.imul(salt + 1, 0x6d2b79f5)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function moodOf(w: Seen): Mood {
  const r = draw(w.seed, 0) * 100, m = economy.moods;
  return r < m.good.chance ? 'good' : r < m.good.chance + m.mid.chance ? 'mid' : 'bad';
}
/** Months since January 2027. Prices move on the first day of a month. */
const monthsIn = (d: ISODate) => Math.max(0, (Number(d.slice(0, 4)) - 2027) * 12 + Number(d.slice(5, 7)) - 1);
function build(mood: Mood, months: number): Record<Line, number> {
  const out = {} as Record<Line, number>;
  for (const k of LINES) { const by = economy.moods[mood][k]; let x = 1; for (let m = 0; m < months; m++) x *= (1 + by[Math.min(by.length - 1, Math.floor(m / 12))]! / 100) ** (1 / 12); out[k] = x; }
  return out;
}
const tables = new Map<string, Record<Line, number>>(), FLAT: Record<Line, number> = { prices: 1, fees: 1, rent: 1, pay: 1, demand: 1 };
let lastSeed = NaN, lastMonth = '', lastTable = FLAT;
/** How much higher things are than in January 2027. Careers from before that start stay as they were. */
export function growth(w: Partial<Seen>): Record<Line, number> {
  if (!w.real || !w.date) return FLAT;
  const month = w.date.slice(0, 7); if (w.seed === lastSeed && month === lastMonth) return lastTable;
  const mood = moodOf(w as Seen), n = monthsIn(w.date), key = `${mood} ${n}`;
  if (!tables.has(key)) tables.set(key, build(mood, n));
  lastSeed = w.seed!; lastMonth = month; return (lastTable = tables.get(key)!);
}
/** Which figures rise, and with what. */
export function lineOf(id: string): Line | undefined {
  if (id === 'price.market') return 'fees';
  if (['room.hourly', 'space.cafeLesson', 'space.classroomHour', 'space.ownMonth'].includes(id)) return 'rent';
  if (/^staff\..*Month$/.test(id) || ['staff.teacherLesson', 'job.school', 'job.small', 'job.center', 'job.chain', 'office.accountant', 'job.partTimePay', 'job.backPay'].includes(id)) return 'pay';
  if (['space.ownSetup', 'space.setupReal', 'job.course', 'teach.course', 'supplies.page', 'events.costScale', 'summer.course'].includes(id)) return 'prices';
  return undefined;
}
export const hardTimes = (w: Seen) => (w.real ? economy.moods[moodOf(w)] : { late: 0, leave: 1 });

function openingDay(w: Seen, district: string): ISODate | undefined {
  if (!w.real) return undefined;
  const order = districts.districts.map((d, i) => ({ id: d.id, r: draw(w.seed, i + 10) })).sort((a, b) => a.r - b.r), at = order.findIndex((x) => x.id === district);
  let before = 0;
  for (const [from, to, n] of economy.centres[moodOf(w)] as [string, string, number][]) {
    if (at >= 0 && at < before + n) return addDays(from, Math.round(daysBetween(from, to) * (at - before) / Math.max(1, n - 1)));
    before += n;
  }
  return undefined;
}
const days = new Map<string, ISODate | undefined>();
/** The day a half-price center opens in a district, if it ever does. */
export function centerDay(w: Seen, district: string): ISODate | undefined {
  if (!w.real || w.date < '2027-09-01') return undefined;
  const k = `${w.seed} ${district}`; if (!days.has(k)) { if (days.size > 200) days.clear(); days.set(k, openingDay(w, district)); }
  return days.get(k);
}
/** Is one open there now? */
export const centerHere = (w: Seen, district: string) => { const d = centerDay(w, district); return !!d && d <= w.date; };
export const centerAge = (w: Seen, district: string) => { const d = centerDay(w, district); return d ? daysBetween(d, w.date) : 0; };
