/** The road from a hired teacher to a chain, and what leaving the job would really mean. */
import type { World } from './types';
import { activeStudents, branches, canTeach, cash, clamp, groupMax, isRegistered, isTrader, livingNow as living, managerOf, monthlyPicture, num, payIn, period, roomCostPerMonth, teachers, totals, usedShare, waiting, working, ownSetup } from './core';
import { addDays, monthOf } from './dates';
import { enquiryRate } from './sim';
import { freeCash } from './solo';
import { METHOD_READY, methodOf } from './grow';

export const STEPS = ['Hired', 'Job and own students', 'On your own', 'Own room or first teacher', 'Center', 'Second branch', 'Chain'] as const;
export function stepNow(w: World): number {
  const n = branches(w).length, all = activeStudents(w).length;
  if (n >= 3) return 6;
  if (n === 2) return 5;
  if (n && teachers(w).length >= 2 && all >= 40) return 4;
  if (n || teachers(w).length) return 3;
  if (!working(w)) return 2;
  return all ? 1 : 0;
}
/** One thing the next step needs, and how far along it is, from 0 to 1. */
export interface Need { label: string; now: number; text: string }
const need = (label: string, have: number, want: number, text?: string): Need => ({ label, now: clamp(want ? have / want : 1, 0, 1), text: text ?? `${Math.min(Math.round(have), 999)} of ${Math.round(want)}` });
const yes = (label: string, ok: boolean): Need => ({ label, now: ok ? 1 : 0, text: ok ? 'Yes' : 'Not yet' });
/** What your own students leave you in a month. */
export const ownIncome = (w: World) => Math.max(0, monthlyPicture(w).business);
/** Money for lessons you have not taught is not savings. */
const months = (w: World, cost: number) => Math.max(0, freeCash(w)) / Math.max(1, cost);
export function needs(w: World, step = stepNow(w)): Need[] {
  const n = activeStudents(w).length, saved = (m: number) => need(`Savings for ${m} months`, months(w, living(w)), m, `${Math.min(99, Math.round(months(w, living(w)) * 10) / 10)} of ${m}`);
  switch (step) {
    case 0: return [yes('Private lessons allowed', canTeach(w)), yes('Registered', isRegistered(w)), need('First student', n + waiting(w).length, 1)];
    case 1: return [need('Own income pays for your life', ownIncome(w), living(w), `${Math.round(clamp(ownIncome(w) / living(w), 0, 9.99) * 100)}%`), saved(3)];
    case 2: return [need('Students', n, 25), yes('Sole trader', isTrader(w)), need('Savings for a room', cash(w), num(w, 'space.ownMonth') * 2 + ownSetup(w) + living(w) * 2, `${Math.round(clamp(cash(w) / (num(w, 'space.ownMonth') * 2 + ownSetup(w) + living(w) * 2), 0, 1) * 100)}%`)];
    case 3: return [need('Students', n, 40), need('Teachers', teachers(w).length, 2), yes('Your own room', branches(w).length > 0)];
    default: {
      const full = Math.round(Math.max(0, ...branches(w).map((at) => usedShare(w, at))) * 100), bosses = branches(w).filter((at) => managerOf(w, at)).length, cost = monthlyPicture(w), month = cost.room + cost.wages + cost.office + cost.tax + living(w);
      return step === 6 ? [] : [...(w.real ? [need('Written method', methodOf(w), METHOD_READY)] : []), need('Fullest branch in use', full, 70, `${full}% of 70%`), need('Branches with a manager', bosses, branches(w).length), need('Savings for 4 months of costs', months(w, month), 4, `${Math.min(99, Math.round(months(w, month) * 10) / 10)} of 4`)];
    }
  }
}

export interface Leap {
  /** A usual month now: salary over the whole year, and your own students. */ now: number;
  /** A usual month in the first year after leaving. */ low: number; high: number;
  /** Savings you would use up if it goes slowly. */ burn: number;
  /** Month in which you could run out of money, if it goes slowly. */ out?: number;
  living: number; tone: 'good' | 'mid' | 'bad'; word: string;
}
/** Twelve months after the job, month by month, with fewer or more new students than expected. */
function year(w: World, luck: number) {
  const hours = Math.max(12, w.plan.outreach), here = num(w, `season.m${monthOf(w.date)}`) * (period(w.date)?.demand ?? 1);
  // what one enquiry a day is worth in this district now, before the season
  const { rate, parts } = enquiryRate(w), scale = rate / Math.max(1e-6, parts.reduce((s, p) => s + p.add, 0)) / Math.max(0.1, here);
  const room = w.business.space === 'own' ? 0 : roomCostPerMonth(w), size = Math.min(5, groupMax(w, 'room')), price = w.business.price, seats = 24, fixed = w.business.lease?.monthly ?? 0;
  let n = activeStudents(w).length, sum = 0, left = 0, low = 0, out: number | undefined, known = w.business.audience, fresh = waiting(w).length * 0.5;
  for (let i = 1; i <= 12; i++) {
    const m = (monthOf(w.date) + i - 1) % 12 + 1, leave = 0.04 + num(w, 'stay.baseLeave') / 100 + (m >= 6 && m <= 8 ? num(w, 'stay.summerLeave') / 130 : 0);
    n = Math.min(seats, n + fresh); const income = n * price * 0.9 * 0.99 - Math.ceil(n / size) * room - fixed; sum += income; left += income - living(w);
    if (left < low) low = left; if (out === undefined && freeCash(w) + left < 0) out = i;
    n = Math.max(0, n * (1 - leave) - fresh * Math.max(0, num(w, 'stay.firstLeave') / 100 - leave)); known += hours * 4.3 * num(w, 'demand.followersPerHour');
    const day = num(w, 'demand.base') + hours * num(w, 'demand.perOutreachHour') + known * num(w, 'demand.perFollower') + n * 0.6 * num(w, 'demand.perHappyStudent');
    // a name grows slowly
    fresh = Math.max(0, day) * scale * (1 + i * 0.03) * num(w, `season.m${m}`) * 30.4 * num(w, 'demand.convert') / 100 * luck;
  }
  return { month: sum / 12, burn: -low, out };
}
export function leap(w: World): Leap {
  const pay = Array.from({ length: 12 }, (_, i) => payIn(w, i + 1)).reduce((a, b) => a + b, 0) / 12, slow = year(w, 0.7), fast = year(w, 1.7), own = monthlyPicture(w).business;
  const ready = own >= living(w) && freeCash(w) >= living(w) * 3, can = freeCash(w) >= slow.burn;
  return { now: Math.round(pay + own), low: Math.round(slow.month), high: Math.round(fast.month), burn: Math.round(slow.burn), out: slow.out, living: living(w), ...(ready ? { tone: 'good' as const, word: 'You can leave' } : can ? { tone: 'mid' as const, word: 'Possible, but thin' } : { tone: 'bad' as const, word: 'Too early' }) };
}
/** Fees you really received in the last 30 days. */
export const feesLately = (w: World) => totals(w, addDays(w.date, -30), w.date).by.fees ?? 0;
