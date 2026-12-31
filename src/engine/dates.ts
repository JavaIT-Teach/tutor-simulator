import type { ISODate } from './types';

const DAY = 86_400_000;
// the same few thousand days are asked for again and again, so each one is worked out once
const known = new Map<ISODate, number>(), names = new Map<number, ISODate>();
const ms = (d: ISODate) => { let t = known.get(d); if (t === undefined) { t = Date.parse(d + 'T00:00:00Z'); if (!Number.isNaN(t)) known.set(d, t); } return t; };
const iso = (t: number) => { let d = names.get(t); if (d === undefined) { d = new Date(t).toISOString().slice(0, 10); names.set(t, d); } return d; };
const day = { timeZone: 'UTC', day: 'numeric', month: 'short' } as const, SHORT = new Intl.DateTimeFormat('en-GB', day), LONG = new Intl.DateTimeFormat('en-GB', { ...day, year: 'numeric' });

export const addDays = (d: ISODate, n: number): ISODate => iso(ms(d) + n * DAY);
export const daysBetween = (a: ISODate, b: ISODate) => Math.round((ms(b) - ms(a)) / DAY);
export const weekday = (d: ISODate) => new Date(ms(d)).getUTCDay(); // 0 = Sunday
export const dayOf = (d: ISODate) => Number(d.slice(8, 10));
export const monthOf = (d: ISODate) => Number(d.slice(5, 7));
export const yearOf = (d: ISODate) => Number(d.slice(0, 4));
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Same day next month. 31 January + 1 month = 28 or 29 February. */
export function addMonths(d: ISODate, n: number): ISODate {
  const total = yearOf(d) * 12 + (monthOf(d) - 1) + n;
  const y = Math.floor(total / 12), m = (total % 12) + 1;
  const day = Math.min(dayOf(d), daysInMonth(y, m));
  return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
/** First day of the month before the one that holds `d`. */
export const prevMonthStart = (d: ISODate) => addMonths(d.slice(0, 8) + '01', -1);
export const validDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(ms(d)) && iso(ms(d)) === d;
export const showDate = (d: ISODate, year = false) => (year ? LONG : SHORT).format(ms(d));
export const showWeekday = (d: ISODate) => new Date(ms(d)).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
export const showMonth = (d: ISODate) => new Date(ms(d)).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' });
