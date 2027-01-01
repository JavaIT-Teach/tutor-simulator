import supplies from '../data/supplies.json';
import type { Card, CardView, Cause, Debt, Kit, Result, Staff, World } from './types';
import { activeStudents, addToFactor, canTeach, cash, clamp, clone, districtName, inOffice, isRegistered, isSelf, log, membersOf, money, newId, num, openGroups, papersBy, post, rand, sitesOf, lessonsAMonth, totals, week, livingNow, feeTax } from './core';
import { addDays, addMonths, dayOf, daysBetween, monthOf, showDate, yearOf } from './dates';
import { isAhead } from './solo';
import { addCard, later, studentLeaves } from './sim';
import { roll } from './effects';
import { payerOf, remember } from './people';
import { goodbye } from './staff';
import { shutSite } from './sites';
import { handled } from './auto';

type Act = (w: World) => void;
const act = (w0: World, f: Act): World => { const w = clone(w0); f(w); return w; };
const NOTHING: Result = { title: '', text: '', causes: [] };

// ---------------- things you teach with ----------------
export interface Grade { id: string; name: string; price: number; life: number; points: number }
export interface Kind { id: string; name: string; for: string; why: string; bad: string; grades: Grade[] }
export const KINDS = supplies.kinds as Kind[];
export const PAPER = supplies.paper;
export const kindOf = (id: string) => KINDS.find((k) => k.id === id)!;
export const gradeOf = (k: Kit) => kindOf(k.kind).grades.find((g) => g.id === k.grade)!;
export const priceOf = (w: World, g: Grade) => Math.round(g.price * num(w, 'supplies.scale') / 100 / 1000) * 1000;
export const have = (w: World, kind: string) => w.kit.find((k) => k.kind === kind);
/** What your things add to a lesson. Worn things add less, and then get in the way. */
export function kitParts(w: World, place: 'room' | 'online'): Cause[] {
  const out: Cause[] = [];
  for (const k of w.kit) {
    const kind = kindOf(k.kind); if (kind.for !== 'both' && kind.for !== place) continue;
    out.push(k.wear > 85 ? { label: kind.bad, points: -2 } : { label: kind.why, points: gradeOf(k).points * (k.wear > 60 ? 0.6 : 1) });
  }
  const p = PAPER[w.paper]!; if (p.points && place === 'room') out.push({ label: p.why, points: p.points });
  return out;
}
export const paperCost = (w: World, size: number = w.paper) => Math.round(openGroups(w).filter((g) => g.place === 'room').reduce((n, g) => n + membersOf(w, g.id).length, 0) * PAPER[size]!.pages * lessonsAMonth(w) * num(w, 'supplies.page'));
const resale = (w: World, k: Kit) => Math.round(priceOf(w, gradeOf(k)) * 0.45 * (1 - k.wear / 110) / 10_000) * 10_000;
export const buyKit = (w0: World, kind: string, grade: string) => act(w0, (w) => {
  const g = kindOf(kind).grades.find((x) => x.id === grade)!, price = priceOf(w, g), old = have(w, kind);
  if (cash(w) < price) return;
  if (old) { const back = resale(w, old); if (back > 0) post(w, 'supplies', back, `Sold your old ${kindOf(kind).name.toLowerCase()}`); w.kit = w.kit.filter((k) => k !== old); }
  post(w, 'supplies', -price, `${kindOf(kind).name}: ${g.name.toLowerCase()}`);
  w.kit.push({ id: newId(w), kind, grade, on: w.date, wear: 0 });
});
export const setPaper = (w0: World, n: 0 | 1 | 2) => act(w0, (w) => { w.paper = n; });
/** A branch manager buys a normal new one, if you can easily afford it. */
function repair(w: World, k: Kit): boolean {
  const x = inOffice(w, 'manager'), g = kindOf(k.kind).grades.find((y) => y.id === 'plain'); if (!x || !g || w.leave?.crew === false || cash(w) < priceOf(w, g) * 4) return false;
  const name = kindOf(k.kind).name.toLowerCase(); post(w, 'supplies', -priceOf(w, g), `${kindOf(k.kind).name}: ${g.name.toLowerCase()}`);
  w.kit = w.kit.filter((y) => y !== k); w.kit.push({ id: newId(w), kind: k.kind, grade: g.id, on: w.date, wear: 0 }); handled(w, 'fix', false, `Replaced: ${name}`); return true;
}
/** Once a week things get older. Cheap things sometimes stop without warning. */
function wear(w: World) {
  for (const k of w.kit) {
    const used = openGroups(w).some((g) => kindOf(k.kind).for === 'both' || g.place === kindOf(k.kind).for), was = k.wear;
    k.wear = clamp(k.wear + 100 / (gradeOf(k).life * 4.35) * (used ? 1 : 0.3));
    const gone = k.wear >= 100 && was < 100;
    if ((gone || (used && k.grade === 'used' && rand(w) < 0.006)) && !w.inbox.some((c) => c.def === 'broke')) { k.wear = 100; if (gone && repair(w, k)) return; addCard(w, 'broke', { kid: k.id }, [{ label: gone ? `You bought it on ${showDate(k.on, true)}` : 'You bought a cheap one' }]); return; }
  }
}

// ---------------- papers ----------------
export const setReceipts = (w0: World) => act(w0, receipts);
const receipts = (w: World) => { if (w.law.receipts) return; w.law.receipts = w.date; log(w, 'legal', 'Every payment has a receipt now', { major: true }); for (const s of activeStudents(w)) s.trust = clamp(s.trust + 1.5); };
export const sendNotice = (w0: World) => act(w0, notice);
const notice = (w: World) => { if (w.law.notice) return; w.law.notice = w.date; w.me.energy = clamp(w.me.energy - 2); log(w, 'legal', 'You told the ministry about your courses', { major: true }); };
export const setAgreement = (w0: World, a: World['law']['agreement']) => act(w0, (w) => { if (w.law.agreement === a) return; w.law.agreement = a; log(w, 'legal', { none: 'You work on your word again', short: 'New students sign one simple page', strict: 'New students sign a full contract' }[a]); });
export const setFiles = (w0: World, f: World['law']['files']) => act(w0, (w) => { if (w.law.big && f === 'me') return; w.law.files = f; log(w, 'legal', f === 'me' ? 'You do your own tax reports' : 'An accountant does your tax reports'); });
/** How much more often people pay on time when they have signed something. */
export const signed = (w: World) => ({ none: 0, short: 0.06, strict: 0.12 })[w.law.agreement];

/** Fees that arrived this calendar year. */
export const yearFees = (w: World, to = w.date) => totals(w, `${to.slice(0, 4)}-01-01`, to).by.fees ?? 0;
export const taxRate = (w: World) => feeTax(w);
/** Self-employed people pay social tax once a year, before the end of December. Since 1 April 2027 they must. */
export const taxBill = (w: World, turnover: number, month: number, /** What you paid your team that month. */ pay = 0) => ({
  turnover: Math.round(turnover * taxRate(w) / 100), social: isSelf(w) ? (month === 12 ? Math.round(num(w, 'tax.baseUnit') * num(w, 'tax.selfSocial')) : 0) : Math.round(num(w, 'tax.baseUnit') * num(w, 'tax.socialUnits')),
  // the yearly payment for staff goes out with the January bill
  staff: w.real ? Math.round(pay * num(w, 'tax.pay') / 100) : month === 1 ? Math.round(num(w, 'tax.baseUnit') * num(w, 'law.staffSocial')) * w.staff.filter((s) => s.papers !== 'none').length : 0,
});
/** Pay that the state knows about. */
export const paid = (w: World, from: string, to: string) => { const all = w.staff.length, known = w.staff.filter((s) => s.papers !== 'none').length; return Math.max(0, -(totals(w, from, to).by.wages ?? 0)) * (all ? known / all : 1); };
export function taxDay(w: World, from: string, to: string, name: string) {
  const b = taxBill(w, Math.max(0, totals(w, from, to).by.fees ?? 0), monthOf(w.date), paid(w, from, to)), sum = b.turnover + b.social + b.staff;
  if (!sum) return;
  if (papersBy(w) === 'me') {
    const tired = Math.max(0, 55 - w.me.energy) * 0.004, busy = week(w).rest < num(w, 'time.restNeed') ? 0.05 : 0;
    if (rand(w) < num(w, 'tax.forget') / 100 + tired + busy) {
      addCard(w, 'taxLate', { sum, name }, [{ label: 'You do your own tax reports' }, ...(tired > 0.02 ? [{ label: 'You were exhausted' }] : []), ...(busy ? [{ label: 'Your week was too full' }] : [])]); return;
    }
  }
  if (cash(w) < sum) { addCard(w, 'taxShort', { sum, name }, [{ label: `Taxes for ${name}` }]); return; }
  payTax(w, b, name);
}
function payTax(w: World, b: ReturnType<typeof taxBill>, name: string) {
  if (b.turnover) post(w, 'tax', -b.turnover, `${w.law.big ? 'Business tax' : 'Turnover tax'} for ${name}`);
  if (b.social) post(w, 'tax', -b.social, isSelf(w) ? 'Social tax for the year' : `Social tax for ${name}`);
  if (b.staff) post(w, 'tax', -b.staff, w.real ? `Social tax for your team, ${name}` : 'Social tax for your team, a year');
}

const hasRoom = (w: World) => w.business.space === 'own' || sitesOf(w).some((x) => x.space === 'own');
const INSPECT = {
  receipts: { is: (w: World) => !w.law.receipts, label: 'Payments with no receipts', cost: (w: World) => num(w, 'tax.receiptFine'), fix: receipts },
  staff: { is: (w: World) => w.staff.some((s) => s.papers === 'none'), label: 'People working without papers', cost: (w: World) => num(w, 'law.staffFine') * w.staff.filter((s) => s.papers === 'none').length, fix: (w: World) => { for (const s of w.staff) if (s.papers === 'none') s.papers = 'full'; } },
  notice: { is: (w: World) => !w.law.notice && (hasRoom(w) || w.staff.some((s) => s.role === 'teacher')), label: 'Courses the ministry never heard about', cost: (w: World) => num(w, 'law.noticeFine'), fix: notice },
  books: { is: (w: World) => have(w, 'books')?.grade === 'used', label: 'Copied books', cost: () => 1_000_000, fix: (w: World) => { w.kit = w.kit.filter((k) => !(k.kind === 'books' && k.grade === 'used')); } },
};
export const findings = (w: World) => Object.values(INSPECT).filter((f) => f.is(w));
/** An inspector comes. With clean papers it is a cup of tea; otherwise it is a card. */
export function inspect(w: World, causes: Cause[] = []) {
  w.law.checkedOn = w.date;
  if (!findings(w).length) { log(w, 'legal', 'An inspector came and found nothing', { detail: 'Ten minutes, one stamp and a cup of tea.', causes, tone: 'good' }); w.business.reputation = clamp(w.business.reputation + 1); return; }
  addCard(w, 'inspector', { sum: findings(w).reduce((n, f) => n + f.cost(w), 0) }, [...causes, ...findings(w).map((f) => ({ label: f.label }))]);
}

// ---------------- staff papers ----------------
export const papersOf = (s: Staff) => s.papers ?? 'full';
const monthPay = (w: World, s: Staff) => s.role !== 'teacher' ? s.wage : s.wage * lessonsAMonth(w) * Math.max(1, openGroups(w).filter((g) => g.teacher === s.id).length);
/** What it costs to let somebody go: notice paid out, and a part of a month's pay. */
export const partingCost = (w: World, s: Staff) => papersOf(s) !== 'full' ? 0 : Math.round(monthPay(w, s) * (num(w, 'law.severance') / 100 + num(w, 'law.notice') / 30) / 10_000) * 10_000;

// ---------------- debts ----------------
export function addDebt(w: World, kind: Debt['kind'], name: string, sum: number, months: number, rate: number) {
  const left = Math.round(sum), r = rate / 100, monthly = Math.ceil((r ? left * r / (1 - (1 + r) ** -months) : left / months) / 10_000) * 10_000;
  w.debts.push({ id: newId(w), kind, name, left, monthly, rate, missed: 0 });
}
export const DEBT_DAY = 10;
function payDebts(w: World) {
  for (const d of [...w.debts]) {
    d.left += Math.round(d.left * d.rate / 100);
    const due = Math.min(d.left, d.monthly);
    if (cash(w) < due) {
      d.missed++; d.left += Math.round(due * 0.05);
      if (!w.inbox.some((c) => c.def === 'debtMissed')) addCard(w, 'debtMissed', { did: d.id }, [{ label: `${d.name}: ${money(due)} was due today` }]);
      continue;
    }
    d.missed = 0; d.left -= due; post(w, 'debt', -due, d.name);
    if (d.left <= 0) { w.debts = w.debts.filter((x) => x !== d); log(w, 'money', `Paid off: ${d.name}`, { major: true, tone: 'good' }); w.me.energy = clamp(w.me.energy + 4); }
  }
}
export const payOff = (w0: World, id: number) => act(w0, (w) => { const d = w.debts.find((x) => x.id === id); if (!d || cash(w) < d.left) return; post(w, 'debt', -d.left, `${d.name}, the rest`); w.debts = w.debts.filter((x) => x !== d); log(w, 'money', `Paid off: ${d.name}`, { major: true, tone: 'good' }); });

// ---------------- ways to find money ----------------
export const bankSum = (w: World) => Math.min(60_000_000, Math.floor(totals(w, addDays(w.date, -180), w.date).income / 6 * 2 / 1_000_000) * 1_000_000);
export const bankBlock = (w: World) => !isRegistered(w) ? 'Only for registered businesses' : w.debts.some((d) => d.kind === 'bank') ? 'You already have a loan' : daysBetween(w.business.registeredOn!, w.date) < 180 ? 'The bank wants six months of history' : bankSum(w) < 2_000_000 ? 'Your income is too small for the bank' : w.seen.bankNo && daysBetween(w.seen.bankNo, w.date) < 90 ? 'They said no. Try again later' : undefined;
function bank(w: World, causes: Cause[] = []): Result {
  const n = bankSum(w), short = w.debts.some((d) => d.missed) ? -0.25 : 0;
  const r = roll(w, 0.62, [{ label: w.law.receipts ? 'They can see your payments' : 'Your income is not on paper', add: w.law.receipts ? 0.18 : -0.3 }, { label: 'Missed payments', add: short }, { label: 'Your balance today', add: cash(w) < 0 ? -0.12 : 0.05 }]);
  if (!r.ok) { w.seen.bankNo = w.date; return { title: 'The bank says no', text: 'A polite letter with one long sentence in it.', causes: [...causes, ...r.causes], tone: 'bad' }; }
  post(w, 'loan', n, 'Bank loan'); addDebt(w, 'bank', 'Bank loan', n, num(w, 'loan.months'), num(w, 'loan.rate') / 12);
  log(w, 'money', `You borrowed ${money(n)} from a bank`, { detail: `${money(w.debts.at(-1)!.monthly)} a month from now on.`, major: true, causes });
  return { title: `The bank lends you ${money(n)}`, text: `You pay back ${money(w.debts.at(-1)!.monthly)} on day ${DEBT_DAY} of every month.`, causes: r.causes, tone: 'good' };
}
export const aheadBlock = (w: World) => !activeStudents(w).some((s) => !isAhead(w, s)) ? 'No students to ask' : w.seen.ahead && daysBetween(w.seen.ahead, w.date) < 120 ? 'You asked them not long ago' : undefined;
/** Offer everybody 10% off for paying the next three months today. The money is earned later, so later is thinner. */
function ahead(w: World, causes: Cause[] = []): Result {
  w.seen.ahead = w.date; let n = 0, sum = 0;
  for (const s of activeStudents(w)) {
    if (isAhead(w, s)) continue;
    if (rand(w) > clamp(0.22 + (s.trust - 50) * 0.008 + (s.mind.priority === 'price' ? 0.18 : 0), 0.03, 0.75)) { s.trust = clamp(s.trust - 1.5); continue; }
    const pay = Math.round(s.price * 3 * 0.9 / 10_000) * 10_000; post(w, 'fees', pay, `${s.name}, three months ahead`, { studentId: s.id, span: [s.nextFeeOn!, addMonths(s.joinedOn!, s.feeCount + 3)] });
    s.feeCount += 3; s.nextFeeOn = addMonths(s.joinedOn!, s.feeCount); n++; sum += pay;
  }
  log(w, 'money', `${n} paid three months ahead`, { detail: n ? `${money(sum)} today, and nothing from them until then.` : 'Nobody took the offer.', causes });
  return { title: n ? `${n} say yes` : 'Nobody takes it', text: n ? `${money(sum)} arrives today. You still owe those lessons.` : 'Three people ask if everything is all right.', causes };
}
export const kitValue = (w: World) => w.kit.reduce((n, k) => n + Math.max(0, resale(w, k)), 0);
function sellKit(w: World): Result { const n = kitValue(w); post(w, 'supplies', n, 'Sold your teaching things'); w.kit = []; return { title: `You sell it all for ${money(n)}`, text: 'The shelf looks strange with nothing on it.', causes: [] }; }
const WAYS = { bank, ahead, sellKit };
export function findMoney(w0: World, way: keyof typeof WAYS): { world: World; result: Result } { const w = clone(w0); return { result: WAYS[way](w), world: w }; }

// ---------------- the calendar of the office ----------------
export function officeDay(w: World) {
  const day = dayOf(w.date);
  if (w.date.slice(5) === '01-01' && w.law.big && (totals(w, `${yearOf(w.date) - 1}-01-01`, addDays(w.date, -1)).by.fees ?? 0) < num(w, 'tax.limit')) { delete w.law.big; log(w, 'legal', 'You are back on the simple tax', { detail: 'Last year stayed under the limit.' }); }
  if (day === 1) {
    if (papersBy(w) === 'accountant' && isRegistered(w)) post(w, 'office', -num(w, 'office.accountant'), 'Accountant');
    const p = paperCost(w); if (p) post(w, 'supplies', -p, 'Printing');
    for (const s of w.staff) if (s.papers === 'trial' && daysBetween(s.from, w.date) >= num(w, 'law.trial') * 30) { s.papers = 'full'; log(w, 'team', `${s.name}’s trial period is over`, { detail: 'They have a normal contract now.' }); }
  }
  if (day === DEBT_DAY) payDebts(w);
  if (day % 7 === 0) wear(w);
  if (isRegistered(w) && !w.law.big && yearFees(w) > num(w, 'tax.limit')) { w.law.big = w.date; w.law.files = 'accountant'; addCard(w, 'outgrown', {}, [{ label: `${money(yearFees(w))} in fees this year` }]); }
  if (day === 20 && isRegistered(w) && activeStudents(w).length && (!w.law.checkedOn || daysBetween(w.law.checkedOn, w.date) > 150) && rand(w) < num(w, 'tax.check') / 100 * (1 + activeStudents(w).length / 25 + (hasRoom(w) ? 1 : 0))) inspect(w, [{ label: 'You are easier to notice now' }]);
}

/** Hit the bottom: many short months in a row. */
export const sinking = (w: World) => w.log.filter((l) => l.title === 'You ran out of cash' && daysBetween(l.date, w.date) < 120).length >= 3;
export const crisisCard = (w: World) => sinking(w) && (!w.seen.bottom || daysBetween(w.seen.bottom, w.date) > 200) ? 'bottom' : 'crisis';
export const practiceValue = (w: World) => Math.round(activeStudents(w).reduce((n, s) => n + s.price * (0.35 + s.satisfaction / 200), 0) / 100_000) * 100_000;
const drop = (w: World) => { // costs that stop when you start again
  for (const s of [...w.staff]) { const n = partingCost(w, s); if (n) addDebt(w, 'staff', `Last pay for ${s.name}`, n, 4, 0); goodbye(w, s, `You let ${s.name} go`, [{ label: 'You could not pay them' }]); }
  if (w.business.lease) { addDebt(w, 'room', 'Rent you still owe', w.business.lease.monthly, 4, 0); delete w.business.lease; w.business.space = w.business.home === w.business.base ? 'home' : 'cowork'; }
  for (const x of [...sitesOf(w)]) { if (x.lease) { addDebt(w, 'room', `Rent you still owe, ${districtName(x.base)}`, x.lease.monthly, 4, 0); delete x.lease; } shutSite(w, x.id); }
  delete w.business.crew; delete w.business.rooms; delete w.agency; delete w.adBudget; delete w.fixes;
  w.law.files = w.law.big ? 'accountant' : 'me'; w.frugal = true;
};

type Handler = { view: (w: World, c: Card) => CardView; resolve: (w: World, c: Card, id: string) => Result };
export const OFFICE_CARDS: Record<string, Handler> = {
  receipts: {
    view: () => ({ dept: 'legal', title: 'How will people pay you?', body: 'You are a business now. Money can arrive with a receipt or without one.', choices: [
      { id: 'yes', label: 'A payment code, with a receipt every time', hint: 'Free' }, { id: 'no', label: 'Cash or a card transfer, no receipts', hint: 'Nothing to set up' }] }),
    resolve(w, _c, id) { if (id === 'yes') { receipts(w); return { title: 'The code is on your phone', text: 'The first payment makes a small, official sound.', causes: [] }; } return { title: 'As people always did', text: 'You can still set up receipts in Money.', causes: [] }; },
  },
  papers: {
    view(w, c) { const s = w.staff.find((x) => x.id === c.ctx.wid); return { dept: 'team', title: `What does ${s?.name ?? 'your new colleague'} sign?`, body: `They start ${s ? 'today' : 'soon'}. With papers, ${num(w, 'law.incomeTax')}% income tax comes out of their pay.`, choices: [
      { id: 'trial', label: `A contract with a ${num(w, 'law.trial')}-month trial`, hint: 'Easy to part during the trial' }, { id: 'full', label: 'A normal contract', hint: 'They feel safe from the first day' }, { id: 'none', label: 'Nothing, paid in cash', hint: 'They take home more' }] }; },
    resolve(w, c, id) { const s = w.staff.find((x) => x.id === c.ctx.wid); if (!s) return NOTHING; s.papers = id as Staff['papers']; s.mood = clamp(s.mood + { trial: 0, full: 7, none: 4 }[id as 'trial']); if (id === 'none') s.loyal = clamp(s.loyal - 12);
      return { title: { trial: 'Three months to find out', full: 'Signed, with two copies', none: 'A handshake' }[id as 'trial'], text: { trial: `${s.name} reads every line, which you like.`, full: `${s.name} photographs the last page and sends it to somebody.`, none: 'Nothing on paper, for either of you.' }[id as 'trial'], causes: [] }; },
  },
  taxLate: {
    view(w, c) { return { dept: 'legal', title: 'You forgot the tax report', body: `It was due yesterday. The bill for ${c.ctx.name} is still ${money(Number(c.ctx.sum))}.`, choices: [
      { id: 'pay', label: 'Send it now and pay the fine', hint: `Costs ${money(Number(c.ctx.sum) + num(w, 'tax.lateFine') * num(w, 'tax.baseUnit'))}` }, { id: 'help', label: 'Pay, and give it to an accountant from now on', hint: `Costs ${money(num(w, 'office.accountant'))} more a month` }, { id: 'wait', label: 'Leave it for next month' }] }; },
    resolve(w, c, id) {
      const sum = Number(c.ctx.sum), fine = Math.round(num(w, 'tax.lateFine') * num(w, 'tax.baseUnit'));
      if (id === 'wait') { addDebt(w, 'tax', `Taxes for ${c.ctx.name}, with fines`, sum + fine * 2, 2, num(w, 'tax.lateInterest')); later(w, 45, 'sys:inspect', {}, [{ label: 'A tax report never arrived' }]); return { title: 'Next month, then', text: 'The bill grows a little in the dark.', causes: c.causes, tone: 'bad' }; }
      post(w, 'tax', -sum, `Taxes for ${c.ctx.name}`); post(w, 'tax', -fine, 'Fine for a late report'); if (id === 'help') w.law.files = 'accountant';
      return { title: 'Sent and paid', text: id === 'help' ? 'The accountant asks for a photo of everything, including things you threw away.' : 'You set three alarms for next month.', causes: c.causes };
    },
  },
  taxShort: {
    view(w, c) { return { dept: 'legal', title: 'Tax day, and not enough money', body: `${money(Number(c.ctx.sum))} is due today. You have ${money(Math.max(0, cash(w)))}.`, choices: [
      { id: 'parts', label: 'Ask to pay in three parts', hint: 'Not certain' }, { id: 'pay', label: 'Pay it all and be short', hint: `Costs ${money(Number(c.ctx.sum))}` }, { id: 'late', label: 'Pay when there is money' }] }; },
    resolve(w, c, id) {
      const sum = Number(c.ctx.sum);
      if (id === 'pay') { post(w, 'tax', -sum, `Taxes for ${c.ctx.name}`); return { title: 'Paid', text: 'The rest of the month will be thin.', causes: c.causes }; }
      if (id === 'parts') { const r = roll(w, 0.6, [{ label: w.law.receipts ? 'Your payments are easy to check' : 'They cannot see your income', add: w.law.receipts ? 0.2 : -0.15 }]);
        addDebt(w, 'tax', `Taxes for ${c.ctx.name}`, sum * (r.ok ? 1 : 1.1), r.ok ? 3 : 1, num(w, 'tax.lateInterest')); return { title: r.ok ? 'Three parts' : 'One month, not three', text: r.ok ? 'The woman at the window has heard this before. She stamps it.' : '“Everybody asks.” You have until next month, with something added.', causes: r.causes, tone: r.ok ? 'good' : 'bad' }; }
      addDebt(w, 'tax', `Taxes for ${c.ctx.name}, with fines`, sum + num(w, 'tax.lateFine') * num(w, 'tax.baseUnit'), 2, num(w, 'tax.lateInterest') * 2); return { title: 'Later', text: 'It is on the calendar in red.', causes: c.causes, tone: 'bad' };
    },
  },
  inspector: {
    view(w, c) { return { dept: 'legal', title: 'An inspector is at the door', body: findings(w).length ? 'Polite, with a tablet. The list above is not in order.' : 'Polite, with a tablet. Everything is in order now.', facts: findings(w).map((f): [string, string] => ['warn', f.label]), stats: [['Fines', money(Number(c.ctx.sum))]], choices: [
      { id: 'pay', label: 'Accept it, pay and put it right', hint: `Costs ${money(Number(c.ctx.sum))}` }, { id: 'parts', label: 'Put it right, and pay in six parts' }, { id: 'argue', label: 'Say it is a mistake', hint: 'Takes time and energy · Not certain' }] }; },
    resolve(w, c, id) {
      let sum = Number(c.ctx.sum), causes = c.causes, won = false;
      if (id === 'argue') { w.me.energy = clamp(w.me.energy - 8); const r = roll(w, 0.3, [{ label: 'How many things were wrong', add: -(findings(w).length - 1) * 0.08 }, { label: 'Your reputation', add: (w.business.reputation - 50) * 0.003 }]); won = r.ok; sum = Math.round(sum * (r.ok ? 0.4 : 1.25)); causes = [...causes, ...r.causes]; }
      for (const f of findings(w)) f.fix(w);
      if (id === 'parts' || cash(w) < sum) addDebt(w, 'tax', 'Fines after an inspection', sum, 6, num(w, 'tax.lateInterest')); else post(w, 'tax', -sum, 'Fines after an inspection');
      log(w, 'legal', 'An inspector found problems', { detail: `Fines of ${money(sum)}. Everything is in order now.`, causes, major: true, tone: 'bad' });
      return { title: won ? 'They cross out half the page' : id === 'argue' ? 'They have all day' : 'Signed and stamped', text: won ? 'Your notebook with dates turned out to be worth a lot.' : id === 'argue' ? 'Every sentence you add becomes a line in the report.' : 'It is over. You sleep better than you expected.', causes, tone: won ? 'good' : 'bad' };
    },
  },
  outgrown: {
    view(w) { return { dept: 'legal', title: 'You are too big for the simple tax', body: `You passed ${money(num(w, 'tax.limit'))} in one year. An accountant has to do your papers now, and you pay about ${num(w, 'tax.big')}% instead of ${num(w, 'tax.turnover')}%.`, choices: [
      { id: 'ok', label: 'Pay more and keep growing' }, { id: 'raise', label: 'Raise your price for new students by a tenth', hint: 'Fewer people will ask' }, { id: 'slow', label: 'Stop looking for students this year', hint: 'Your adverts end' }] }; },
    resolve(w, _c, id) { if (id === 'raise') w.business.price = Math.round(w.business.price * 1.1 / 10_000) * 10_000; if (id === 'slow') { w.plan.outreach = 0; for (const x of w.campaigns) if (x.until > w.date) x.until = w.date; } return { title: 'A strange kind of good news', text: 'The accountant congratulates you and sends the first bill.', causes: [] }; },
  },
  broke: {
    view(w, c) { const k = w.kit.find((x) => x.id === c.ctx.kid); if (!k) return { dept: 'space', title: 'A false alarm', body: 'It works after all.', choices: [{ id: 'none', label: 'Good' }] };
      const kind = kindOf(k.kind), g = kind.grades.slice(0, 2); return { dept: 'space', title: `${kind.name}: finished`, body: { laptop: 'The screen goes blue in the middle of a sentence.', sound: 'They see you talking. They hear a storm.', board: 'Last week’s lesson will not come off.', books: 'Unit 7 is missing from five of them.', screen: 'A line, a smell, and then nothing.' }[kind.id] ?? 'It has done its work.', choices: [
        ...g.map((x) => ({ id: `buy:${x.id}`, label: x.name, hint: `Costs ${money(priceOf(w, x))}`, locked: cash(w) < priceOf(w, x) ? `You need ${money(priceOf(w, x))}` : undefined })), { id: 'fix', label: 'Try to repair it', hint: `Costs ${money(Math.round(priceOf(w, gradeOf(k)) * 0.12 / 1000) * 1000)} · Not certain`, locked: cash(w) < priceOf(w, gradeOf(k)) * 0.12 ? 'Not enough money' : undefined }, { id: 'none', label: 'Teach without one' }] }; },
    resolve(w, c, id) {
      const k = w.kit.find((x) => x.id === c.ctx.kid); if (!k) return NOTHING;
      const kind = kindOf(k.kind);
      if (id === 'fix') { post(w, 'supplies', -Math.round(priceOf(w, gradeOf(k)) * 0.12 / 1000) * 1000, `Repair: ${kind.name.toLowerCase()}`); const ok = rand(w) < 0.55; if (ok) { k.wear = 55; return { title: 'It lives', text: 'The man at the market says it has a year left. He says that every time.', causes: [], tone: 'good' }; } }
      w.kit = w.kit.filter((x) => x !== k);
      if (id.startsWith('buy:')) { const g = kind.grades.find((x) => x.id === id.slice(4))!; post(w, 'supplies', -priceOf(w, g), `${kind.name}: ${g.name.toLowerCase()}`); w.kit.push({ id: newId(w), kind: k.kind, grade: g.id, on: w.date, wear: 0 }); return { title: 'A new one', text: 'It smells of plastic and good intentions.', causes: [] }; }
      return { title: id === 'fix' ? 'It is really dead' : 'Without, then', text: 'Lessons will be a little plainer until you buy another.', causes: c.causes };
    },
  },
  debtMissed: {
    view(w, c) { const d = w.debts.find((x) => x.id === c.ctx.did); if (!d) return { dept: 'money', title: 'A payment you already made', body: 'Nothing to do here.', choices: [{ id: 'ok', label: 'Good' }] };
      return { dept: 'money', title: 'You missed a payment', body: `${d.name}. ${money(d.left)} is left.${d.missed > 1 ? ` This is number ${d.missed}.` : ''}`, choices: [
        { id: 'smaller', label: 'Ask for smaller payments, for longer', hint: 'Not certain' }, { id: 'family', label: `Ask family for ${money(d.monthly)}`, hint: 'Weighs on home life until you pay it back' }, { id: 'next', label: 'Pay twice next month' }] }; },
    resolve(w, c, id) {
      const d = w.debts.find((x) => x.id === c.ctx.did); if (!d) return NOTHING;
      if (id === 'smaller') { const r = roll(w, 0.62, [{ label: 'Payments you missed', add: -(d.missed - 1) * 0.12 }]); if (r.ok) { d.monthly = Math.max(50_000, Math.round(d.monthly * 0.6 / 10_000) * 10_000); d.left = Math.round(d.left * 1.03); d.missed = 0; } else later(w, 12, 'collector', { did: d.id }, r.causes); return { title: r.ok ? 'They agree' : 'They would rather have it now', text: r.ok ? `${money(d.monthly)} a month from now on. It takes longer and costs more.` : 'Somebody will call you.', causes: r.causes, tone: r.ok ? 'good' : 'bad' }; }
      if (id === 'family') { w.loan += d.monthly; w.me.family = clamp(w.me.family - 6); post(w, 'loan', d.monthly, 'Borrowed from family'); const pay = Math.min(d.left, d.monthly); d.left -= pay; d.missed = 0; post(w, 'debt', -pay, d.name); if (d.left <= 0) w.debts = w.debts.filter((x) => x !== d); return { title: 'One debt becomes another', text: 'Your brother transfers it before you finish the sentence.', causes: c.causes }; }
      if (d.missed >= 2) later(w, 9, 'collector', { did: d.id }, [{ label: `${d.missed} missed payments` }]); return { title: 'Next month', text: 'You write it on your hand, and then on paper.', causes: c.causes };
    },
  },
  collector: {
    view(w, c) { const d = w.debts.find((x) => x.id === c.ctx.did); return { dept: 'money', title: d ? 'They have started calling' : 'A late phone call', body: d ? `Twice a day, always friendly, about ${d.name.toLowerCase()}. Yesterday they called a parent by mistake.` : 'They apologise. Your account is clear.', choices: d ? [
      { id: 'half', label: 'Pay half of it today', hint: `Costs ${money(Math.round(d.left / 2))}`, locked: cash(w) < d.left / 2 ? `You need ${money(Math.round(d.left / 2))}` : undefined }, { id: 'meet', label: 'Go there and make a new plan', hint: 'Takes time and energy' }, { id: 'ignore', label: 'Stop answering unknown numbers' }] : [{ id: 'ok', label: 'Good' }] }; },
    resolve(w, c, id) { const d = w.debts.find((x) => x.id === c.ctx.did); if (!d) return NOTHING;
      if (id === 'half') { const n = Math.round(d.left / 2); post(w, 'debt', -n, `${d.name}, half`); d.left -= n; d.missed = 0; return { title: 'Quiet', text: 'The phone rings that evening. It is your mother.', causes: c.causes }; }
      if (id === 'meet') { w.me.energy = clamp(w.me.energy - 7); d.monthly = Math.max(50_000, Math.round(d.monthly * 0.55 / 10_000) * 10_000); d.left = Math.round(d.left * 1.06); d.missed = 0; return { title: 'A table, two chairs, one hour', text: `${money(d.monthly)} a month. They were less frightening in person.`, causes: c.causes }; }
      w.business.reputation = clamp(w.business.reputation - 5); d.left = Math.round(d.left * 1.08); w.me.family = clamp(w.me.family - 4); return { title: 'Silence, on your side', text: 'They find your page and leave a comment under a photo.', causes: c.causes, tone: 'bad' }; },
  },
  bottom: {
    view(w) { const n = practiceValue(w); return { dept: 'money', title: 'This is not a bad week any more', body: `Your third empty month close together. You are ${money(Math.max(0, -cash(w)))} short. It is time to choose a shape for what comes next.`, choices: [
      { id: 'small', label: 'Shrink to what you can teach yourself', hint: 'No team, no rented room' }, { id: 'work', label: 'Take a full-time job for four months', hint: `Pays ${money(num(w, 'job.backPay'))} a week, 35 h`, locked: !canTeach(w) ? 'Your contract does not allow other work' : w.commitments.some((x) => x.label === 'Full-time job') ? 'You are already doing this' : undefined }, { id: 'hand', label: 'Hand your students to another tutor and start again', hint: n ? `Brings in about ${money(n)}` : 'You have no students to hand over', locked: activeStudents(w).length ? undefined : 'You have no students' }, { id: 'family', label: 'Tell your family everything', hint: 'Weighs on home life until you pay it back' }] }; },
    resolve(w, c, id) {
      const end = (title: string, text: string): Result => { log(w, 'money', { small: 'You made the practice small again', work: 'You went back to a job for a while', hand: 'You handed your students over', family: 'Your family paid your debts' }[id]!, { detail: text, causes: c.causes, major: true }); return { title, text, causes: c.causes }; };
      if (id === 'small') { drop(w); return end('Small again', 'One bag, one notebook, and only the groups you teach yourself. It is lighter than you expected.'); }
      if (id === 'work') { drop(w); w.commitments = w.commitments.filter((x) => x.label !== 'Part-time work'); w.commitments.push({ id: newId(w), label: 'Full-time job', hours: 35, until: addDays(w.date, 120), weeklyPay: Math.round(num(w, 'job.backPay')) }); return end('A badge on a string', 'The coffee is free. You mark homework on the bus.'); }
      if (id === 'hand') { const n = practiceValue(w); for (const s of activeStudents(w)) { s.satisfaction = Math.max(s.satisfaction, 60); studentLeaves(w, s, [{ label: 'You handed your students over' }], 'They have a new tutor now.'); } drop(w); post(w, 'event', n, 'Another tutor took over your students'); w.me.energy = clamp(w.me.energy + 15); return end('An empty calendar', 'You introduce everyone to their new tutor, one by one. Two of them cry, and one of those is you.'); }
      const need = Math.ceil((Math.max(0, -cash(w)) + livingNow(w) * 2) / 500_000) * 500_000; w.loan += need; post(w, 'loan', need, 'Borrowed from family'); w.me.family = clamp(w.me.family - 22);
      return end('Everybody is at the table', `Nobody shouts, which is worse. They find ${money(need)}. Your uncle has opinions about spreadsheets.`);
    },
  },
};
/** A student who leaves without warning pays half a month if there is a contract and they accept it. */
export function leavingFee(w: World, s: Parameters<typeof payerOf>[0] & { price: number; satisfaction: number; name: string; id: number; mind: World['students'][number]['mind']; trust: number; factors: Record<string, number> }) {
  const p = { none: 0, short: 0.2, strict: 0.55 }[w.law.agreement];
  if (!p || rand(w) > p) return;
  post(w, 'fees', Math.round(s.price / 2 / 10_000) * 10_000, `${s.name}, last two weeks under the contract`, { studentId: s.id });
  if (w.law.agreement === 'strict' && s.satisfaction < 55) { remember(w, s.mind, 'You made them pay on the way out', -8); w.business.reputation = clamp(w.business.reputation - 0.8); }
  addToFactor(s, 'The contract', -2);
}
