export type Currency = 'UZS' | 'USD';
export interface Rate { uzsPerUsd: number; date: string }

const trim = (n: number, d: number) => n.toFixed(d).replace(/\.0+$|(\.\d*?)0+$/, '$1');
const group = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Short form for reading at a glance. `n` is always in sum. */
export function shortMoney(n: number, cur: Currency, rate: Rate): string {
  const sign = n < 0 ? '−' : '';
  const v = Math.abs(cur === 'USD' ? n / rate.uzsPerUsd : n);
  if (cur === 'USD') return sign + '$' + (v >= 99_950 ? trim(v / 1000, 0) + 'k' : v > 0 && v < 10 ? trim(v, 2) : Math.round(v).toLocaleString('en-US'));
  if (v >= 999_500) return sign + trim(v / 1_000_000, v >= 9_995_000 ? 1 : 2) + 'M';
  return sign + (v >= 1000 ? `${Math.round(v / 1000)}k` : String(Math.round(v)));
}
/** Full form for the ledger. */
export function fullMoney(n: number, cur: Currency, rate: Rate): string {
  const sign = n < 0 ? '−' : '';
  if (cur === 'USD') return `${sign}$${(Math.abs(n) / rate.uzsPerUsd).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return `${sign}${group(Math.abs(n))} sum`;
}
/** Swap every marked amount in a text for the chosen currency. */
export const showText = (t: string, cur: Currency, rate: Rate) =>
  t.replace(/⟦(-?\d+)⟧/g, (_, n) => shortMoney(Number(n), cur, rate) + (cur === 'UZS' ? ' sum' : ''));
