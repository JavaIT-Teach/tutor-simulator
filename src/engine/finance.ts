/** The finance manager: does the tax papers and says where money is lost. How much they notice depends on their skill. */
import type { World } from './types';
import { activeStudents, branches, cash, districtName, membersOf, money, monthlyPicture, num, openGroups, siteOf, teachers, unpaid, waiting } from './core';
import { dayOf, daysBetween, monthOf } from './dates';
import { freeSeats, groupMoney } from './advice';
import { adResults } from './market';
import { yearFees } from './office';
import { siteMoney } from './sites';

export interface Finding { id: string; tone: 'good' | 'mid' | 'bad'; text: string; /** Money a month, or once. A rough figure for sorting. */ worth: number; go: string; act?: { label: string; hint: string } }
export const round = (n: number) => Math.round(n / 10_000) * 10_000;
/** Groups that pay much less than a new student would. */
export const cheap = (w: World) => openGroups(w).filter((g) => { if (g.start) return false; const m = membersOf(w, g.id).filter((s) => s.status === 'active' && (!s.talkedOn || daysBetween(s.talkedOn, w.date) > 90)); return m.length > 0 && m.reduce((n, s) => n + s.price, 0) / m.length < w.business.price * (g.place === 'online' ? num(w, 'price.online') / 100 : 1) * 0.88; });
export function findings(w: World): Finding[] {
  const out: Finding[] = [], m = monthlyPicture(w), spend = m.room + m.tax + m.wages + m.office + m.living + m.debts, price = w.business.price, seats = freeSeats(w), wait = waiting(w).length;
  const add = (id: string, tone: Finding['tone'], worth: number, go: string, text: string, act?: Finding['act']) => out.push({ id, tone, worth, go, text, ...(act && { act }) });
  const losing = openGroups(w).map((g) => groupMoney(w, g).left).filter((x) => x < 0); if (losing.length) { const loss = -losing.reduce((a, b) => a + b, 0); add('losing', 'bad', loss, 'people', `${losing.length} ${losing.length === 1 ? 'group loses' : 'groups lose'} ${money(loss)} a month`); }
  for (const at of branches(w)) { const left = siteMoney(w, at).left; if (left < 0) add(`site${at ?? 0}`, 'bad', -left, 'city', `Your branch in ${districtName(siteOf(w, at).base)} loses ${money(-left)} a month`); }
  if (wait > seats + 3 || price < num(w, 'price.market') * 0.9) { const next = round(price * 1.1); add('price', 'good', (next - price) * 6, 'business', wait > seats + 3 ? `${wait} people wait. You can ask for more` : 'You are cheaper than most tutors', { label: `New students pay ${money(next)}`, hint: `Now ${money(price)}` }); }
  const low = cheap(w); if (low.length) { const n = low.reduce((k, g) => k + membersOf(w, g.id).length, 0), up = low.reduce((k, g) => k + membersOf(w, g.id).reduce((x, s) => x + s.price * 0.1, 0), 0); add('old', 'mid', up, 'people', `${n} students still pay an old price`, { label: 'Raise their price by 10%', hint: `About ${money(up)} a month · Some may leave` }); }
  const owed = unpaid(w).filter((e) => e.amount > 0 && e.dueOn && daysBetween(e.dueOn, w.date) > 7).reduce((n, e) => n + e.amount, 0); if (owed > price) add('owed', 'mid', owed / 3, 'business', `${money(owed)} is more than a week late`);
  const ads = adResults(w, `${Number(w.date.slice(0, 4)) - 1}${w.date.slice(4)}`).total; if (ads.spent > price * 5 && ads.earned < ads.spent && (w.adBudget ?? 0) > 0) add('ads', 'bad', (ads.spent - ads.earned) / 12, 'city', `Adverts brought ${money(ads.earned)} for ${money(ads.spent)} this year`, { label: 'Stop paid adverts', hint: `Saves up to ${money(w.adBudget!)} a month` });
  const idle = teachers(w).filter((t) => daysBetween(t.from, w.date) > 30 && !openGroups(w).some((g) => g.teacher === t.id)); if (idle.length) add('idle', 'mid', price, 'team', `${idle[0]!.name} has no groups`);
  if (m.fees > 0 && m.wages / m.fees > 0.5) add('wages', 'mid', m.wages - m.fees * 0.5, 'team', `Your team takes ${Math.round(m.wages / m.fees * 100)}% of all fees`);
  const months = spend ? cash(w) / spend : 99; if (months < 3) add('reserve', 'bad', spend / 3, 'business', `Cash covers ${months < 1 ? 'less than a month' : `${Math.floor(months)} ${Math.floor(months) === 1 ? 'month' : 'months'}`} of costs. Keep three`);
  else if (w.loan > 0) { const pay = Math.min(w.loan, Math.round(cash(w) - spend * 3)); if (pay > 500_000) add('loan', 'good', price, 'business', `You can pay back family now`, { label: `Pay back ${money(pay)}`, hint: 'Three months of costs stay' }); }
  const lim = num(w, 'tax.limit'), far = yearFees(w) / ((monthOf(w.date) - 1 + dayOf(w.date) / 30) || 1) * 12; if (!w.law.big && monthOf(w.date) > 3 && far > lim) add('tax', 'mid', lim * (num(w, 'tax.big') - num(w, 'tax.turnover')) / 1200, 'business', `You will pass ${money(lim)} this year. Your tax goes up then`);
  if (months > 9 && activeStudents(w).length > 30) add('spare', 'good', 1, 'city', `Cash covers ${Math.floor(months)} months. You can invest in a room or a branch`);
  const rank = { bad: 0, mid: 1, good: 1 }; return out.sort((a, b) => rank[a.tone] - rank[b.tone] || b.worth - a.worth);
}
/** What somebody good could save or earn you in a month, with the accountant you would not need. */
const REAL = ['losing', 'price', 'old', 'owed', 'ads'];
export const couldFind = (w: World) => Math.round(findings(w).filter((f) => REAL.includes(f.id) || f.id.startsWith('site')).reduce((n, f) => n + f.worth, 0) + (w.law.files === 'accountant' ? num(w, 'office.accountant') : 0));
/** What this finance manager sees. A weak one misses things. */
export function books(w: World): Finding[] { const x = w.staff.find((s) => s.role === 'finance'); return x ? findings(w).slice(0, 1 + Math.floor(x.skill / 20)) : []; }
/** Cash after some months if nothing changes. */
export const ahead = (w: World, months: number) => Math.round(cash(w) + monthlyPicture(w).net * months);
export const share = (w: World) => { const m = monthlyPicture(w); return m.fees ? Math.round(m.business / m.fees * 100) : 0; };
