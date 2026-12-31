/**
 * Keep a long career light. Old payments become one line a month for each kind of money, small old news is dropped once there is a lot of it, and people
 * who left long ago go into an archive that the daily work never looks at. Cash, yearly totals and what adverts earned stay exactly the same.
 */
import type { LedgerEntry, Student, World } from './types';
import { addDays } from './dates';
import { adResult } from './market';

/** Days that keep every detail. */
const PAID = 190, SMALL = 120, PERSONAL = 400, GONE = 280, MANY = 3000;
const NAME: Record<string, string> = { fees: 'Fees', wages: 'Pay for your team', living: 'Living costs', room: 'Rooms', tax: 'Tax', salary: 'Salary', work: 'Extra work', marketing: 'Adverts', supplies: 'Supplies', office: 'Papers', event: 'Other', setup: 'Setting up', loan: 'Loan', debt: 'Debts', opening: 'Opening', correction: 'Correction' };

function ledger(w: World) {
  const before = addDays(w.date, -PAID), old = (e: LedgerEntry) => (e.void ? e.date < before : !!e.paidOn && e.paidOn < before && !e.sum);
  if (w.ledger.reduce((n, e) => n + Number(old(e)), 0) < 200) return;
  // what an advert earned must keep its date, before the payments behind it are added up
  for (const c of w.campaigns) if (!c.paidBack) { const back = adResult(w, c).paidBack; if (back) c.paidBack = back; }
  const who = new Map<number, number>(), sums = new Map<string, LedgerEntry>(), keep: LedgerEntry[] = [];
  for (const e of w.ledger) {
    if (!old(e)) { keep.push(e); continue; }
    if (e.void) continue;
    if (e.category === 'fees' && e.studentId !== undefined) who.set(e.studentId, (who.get(e.studentId) ?? 0) + e.amount);
    const thanks = e.category === 'marketing' && e.note.startsWith('Thank-you'), key = `${e.paidOn!.slice(0, 7)} ${e.category} ${thanks} ${e.amount > 0}`, s = sums.get(key);
    if (!s) { const x: LedgerEntry = { id: e.id, date: e.paidOn!, category: e.category, amount: e.amount, note: thanks ? 'Thank-you gifts' : NAME[e.category] ?? 'Other', dueOn: e.paidOn!, paidOn: e.paidOn!, sum: true }; sums.set(key, x); }
    else { s.amount += e.amount; if (e.paidOn! > s.paidOn!) s.date = s.dueOn = s.paidOn = e.paidOn!; }
  }
  const paid = (s: Student) => { const n = who.get(s.id); return n === undefined ? s : { ...s, earned: (s.earned ?? 0) + n }; };
  w.students = w.students.map(paid); if (w.past) w.past = w.past.map(paid);
  // several clean-ups can meet in one month, and stay separate lines
  w.ledger = [...keep.filter((e) => e.sum), ...sums.values(), ...keep.filter((e) => !e.sum)];
}
function people(w: World) {
  const before = addDays(w.date, -GONE), used = new Set<unknown>([...w.inbox, ...w.scheduled, ...(w.projects ?? [])].map((c) => c.ctx.sid)); for (const t of w.talks) used.add(t.sid);
  const owes = new Set(w.ledger.filter((e) => !e.paidOn && !e.void).map((e) => e.studentId)), last = new Map<number, string>(); for (const e of w.ledger) if (e.studentId !== undefined && e.paidOn && !e.void) last.set(e.studentId, e.paidOn);
  const gone = (s: Student) => s.status === 'left' && (s.askedOn ?? '') < before && (!s.joinedOn || s.joinedOn < before) && (!s.aim || s.aim.by < w.date) && !last.has(s.id) && !used.has(s.id) && !owes.has(s.id), out = w.students.filter(gone); if (!out.length) return;
  const slim = out.map((s): Student => { const { aim: _a, ...rest } = s; return { ...rest, factors: {}, mind: { ...s.mind, memory: [] } }; });
  w.past = [...(w.past ?? []), ...slim]; w.students = w.students.filter((s) => !gone(s));
}
function news(w: World) {
  if (w.log.length <= MANY) return; // a short history keeps everything
  const small = addDays(w.date, -SMALL), personal = addDays(w.date, -PERSONAL), keep = w.log.filter((l) => l.date >= small || (l.major && (l.date >= personal || l.dept !== 'students')));
  if (keep.length < w.log.length) w.log = keep;
}
/** Changes the given world, so give it a copy. */
export function tidy(w: World) { ledger(w); people(w); news(w); }
/** Worth doing when a career is opened? */
export const untidy = (w: World) => { const small = addDays(w.date, -SMALL - 45); return w.log.length > MANY && w.log.some((l) => l.date < small && !l.major); };
