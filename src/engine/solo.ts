/** Life on your own: fees you have not taught for yet, people who want money back, the summer, and the half-price center down the road. */
import type { Card, CardView, Cause, ChoiceView, ISODate, Result, Student, World } from './types';
import { activeStudents, addToFactor, canAdvertise, canTeach, cash, chance, clamp, districtName, isRegistered, log, money, num, once, post, randInt } from './core';
import { DISTRICTS } from './core';
import { addDays, dayOf, daysBetween, monthOf, yearOf } from './dates';
import { centerDay, centerHere, growth, moodOf } from './economy';
import { contactOf, meet, memoryOf, payerOf, remember } from './people';
import { addCard, later, leaveRisk, studentLeaves } from './sim';
import { handled } from './auto';
import { onTask } from './core';
import { roll } from './effects';

const round = (n: number) => Math.round(n / 10_000) * 10_000;

// ---------------- money for lessons you have not taught ----------------
/** What is left of each paid period, by student. */
const openFees = (w: World) => once(w, 'open fees', () => {
  const m = new Map<number, number>(), here = new Set(w.students.filter((s) => s.status === 'active' || s.status === 'paused').map((s) => s.id));
  for (const e of w.ledger) {
    if (!e.span || !e.paidOn || e.void || e.studentId === undefined || e.span[1] <= w.date || !here.has(e.studentId)) continue;
    const [from, to] = e.span; m.set(e.studentId, (m.get(e.studentId) ?? 0) + e.amount * Math.min(1, daysBetween(w.date, to) / Math.max(1, daysBetween(from, to))));
  }
  return m;
});
export const leftOf = (w: World, sid: number) => Math.max(0, Math.round(openFees(w).get(sid) ?? 0));
/** Everything you would have to give back if you stopped today. */
export const owedLessons = (w: World) => Math.round([...openFees(w).values()].reduce((a, b) => a + Math.max(0, b), 0));
/** Cash that is really yours. */
export const freeCash = (w: World) => cash(w) - owedLessons(w);
/** Paid for longer than the month that is running. */
export const isAhead = (w: World, s: Student) => !!s.nextFeeOn && daysBetween(w.date, s.nextFeeOn) > 33;
/** Lines are shared between copies of a career, so they are replaced and never changed. */
const closeSpan = (w: World, sid: number) => { w.ledger = w.ledger.map((e) => { if (e.studentId !== sid || !e.span) return e; const { span: _s, ...rest } = e; return rest; }); };
/** Somebody leaves. What they paid beyond this month goes back. If you end it yourself, the rest of this month goes back too. */
export function settle(w: World, s: Student, share = 1, yours = false): number {
  const back = (yours || isAhead(w, s)) && share ? round(leftOf(w, s.id) * share) : 0;
  closeSpan(w, s.id);
  if (back) { post(w, 'fees', -back, `Money back for ${s.name}`, { studentId: s.id }); s.feeCount = Math.max(1, s.feeCount - Math.round(back / Math.max(1, s.price))); }
  delete s.nextFeeOn;
  return back;
}
const OWN = ['A change in their schedule', 'A move to another part of the city', 'Money is short at home'], NEW = ['They tried two teachers and chose the other', 'It did not fit their week'];
/** People who paid ahead also change their minds, once a month like everybody else. Then they want the rest back. */
export function wantsBack(w: World, s: Student): boolean {
  if (!s.joinedOn || !isAhead(w, s) || dayOf(s.joinedOn) !== dayOf(w.date) || s.joinedOn === w.date || leftOf(w, s.id) < 10_000) return false;
  const r = leaveRisk(w, s); if (!chance(w, r.own + r.unhappy + r.summer * 0.6)) return false;
  const why = r.unhappy > r.own ? 'They are not happy with the lessons' : r.summer > r.own ? 'Summer plans' : (daysBetween(s.joinedOn, w.date) < 45 ? NEW : OWN)[s.id % 2]!;
  if (onTask(w, 'leaving')) { const n = leftOf(w, s.id); studentLeaves(w, s, [{ label: why }], `Your team gave back ${money(round(n))}.`); handled(w, 'leaving', true, `${s.name}: wanted the money back`); return true; }
  addCard(w, 'refund', { sid: s.id, why }, [{ label: why }]); return true;
}
const refund = {
  view(w: World, c: Card): CardView {
    const s = w.students.find((x) => x.id === c.ctx.sid)!, n = round(leftOf(w, s.id)), strict = w.law.agreement === 'strict';
    return {
      dept: 'money', title: `${payerOf(s)} wants the money back`, body: `${s.name} paid ahead. ${money(n)} is for lessons you have not taught.`,
      choices: [
        { id: 'all', label: `Give back ${money(n)}`, hint: cash(w) < n ? 'You do not have it. You would go below zero' : 'They part as friends' },
        { id: 'half', label: `Offer ${money(round(n / 2))} and explain`, hint: 'Not certain' },
        { id: 'stay', label: 'Ask what would make them stay', hint: 'Not certain · Takes time and energy' },
        { id: 'no', label: strict ? 'Show them the contract' : 'Say paid is paid', hint: 'Not certain' },
      ],
    };
  },
  resolve(w: World, c: Card, id: string): Result {
    const s = w.students.find((x) => x.id === c.ctx.sid)!, n = round(leftOf(w, s.id)), trust = { label: 'How much they trust you', add: (s.trust - 50) * 0.006 }, past = { label: 'What they remember about you', add: memoryOf(w, s.mind) * 0.01 };
    const go = (share: number, rep: number, causes: Cause[], text: string, title: string, tone?: 'bad'): Result => {
      const gone = settle(w, s, share); studentLeaves(w, s, [...c.causes, ...causes], `They got back ${money(gone)}.`); w.business.reputation = clamp(w.business.reputation + rep); return { title, text, causes: [...c.causes, ...causes], tone };
    };
    if (id === 'all') { if (chance(w, 0.3)) later(w, randInt(w, 40, 140), 'sys:return', { sid: s.id }, [{ label: 'You gave their money back without a fight' }]); return go(1, 1, [], 'The same day, without a discussion. They did not expect that.', 'You give it back'); }
    if (id === 'stay') {
      w.me.energy = clamp(w.me.energy - 3); const r = roll(w, 0.36, [trust, past, { label: 'How they feel about the lessons', add: (s.satisfaction - 60) * 0.008 }]);
      if (r.ok) { addToFactor(s, 'You asked and listened', 8); remember(w, s.mind, 'You fought to keep them', 4); log(w, 'students', `${s.name} decided to stay`, { causes: [...c.causes, ...r.causes], tone: 'good' }); return { title: `${s.name} stays`, text: 'It was the time of the lesson, not the lesson. That can be solved.', causes: r.causes, tone: 'good' }; }
      return go(1, 0.5, r.causes, `They thank you for asking. You send ${money(n)} the next morning.`, `${s.name} leaves`);
    }
    const r = roll(w, id === 'half' ? 0.45 : w.law.agreement === 'strict' ? 0.5 : 0.2, [trust, past]);
    if (r.ok) return go(id === 'half' ? 0.5 : 0, id === 'half' ? -1.5 : -4, r.causes, id === 'half' ? 'They take it and say very little.' : 'They read it twice. Then they stop writing, and start talking to others.', id === 'half' ? 'They take half' : 'You keep the money', 'bad');
    const out = go(1, -5, r.causes, `They write a complaint and post it. You give back ${money(n)} anyway.`, 'It gets loud', 'bad'); w.business.audience = Math.max(0, Math.round(w.business.audience * 0.95)); return out;
  },
};

// ---------------- the summer ----------------
export const pupils = (w: World) => activeStudents(w).filter((s) => !s.adult);
/** Is this what you decided for this summer? */
export const summerIs = (w: World, plan: string) => w.summer?.year === yearOf(w.date) && w.summer.plan === plan && monthOf(w.date) >= 5 && monthOf(w.date) <= 8;
const holdFee = (w: World, s: Student) => round(s.price * num(w, 'summer.hold') / 100);
/** The family pays a little and the place waits until September. Returns false if they do not want that. */
export function holdPlace(w: World, s: Student): boolean {
  if (s.adult || !summerIs(w, 'hold') || !chance(w, clamp(num(w, 'summer.holdYes') / 100 + (s.trust - 50) * 0.006, 0.1, 0.95))) return false;
  const back = `${yearOf(w.date)}-09-02`; closeSpan(w, s.id); post(w, 'fees', holdFee(w, s), `${s.name}, place kept until September`, { studentId: s.id, span: [w.date, back] });
  s.status = 'paused'; s.nextFeeOn = back; later(w, daysBetween(w.date, back), 'sys:autumn', { sid: s.id });
  log(w, 'students', `${s.name} is away until September`, { detail: `They paid ${money(holdFee(w, s))} to keep the place.` }); return true;
}
export function autumn(w: World, s?: Student) {
  if (s?.status !== 'paused') return;
  if (chance(w, 0.82)) { s.status = 'active'; s.nextFeeOn = w.date; log(w, 'students', `${s.name} is back after the summer`, { tone: 'good' }); }
  else studentLeaves(w, s, [{ label: 'The summer changed their plans' }], 'They did not come back in September.');
}
const summerPlan = {
  view(w: World): CardView {
    const n = pupils(w).length, go = Math.round(n * (1 - (1 - num(w, 'stay.summerLeave') / 100 - num(w, 'stay.baseLeave') / 100) ** 3)), cost = num(w, 'summer.course');
    const choices: ChoiceView[] = [
      { id: 'hold', label: `Let families keep a place for ${num(w, 'summer.hold')}%`, hint: 'Little money now · Most come back in September' },
      { id: 'course', label: 'Run a summer course for pupils', hint: `Costs ${money(cost)} · 6 h a week more · Fewer stop`, locked: cash(w) < cost ? `You need ${money(cost)}` : undefined },
      { id: 'keep', label: 'Carry on as usual' },
    ];
    return { dept: 'students', title: 'School ends in a week', body: 'Families are planning the summer.', stats: [['Your pupils', String(n)], ['Usually stop', `about ${go}`]], choices };
  },
  resolve(w: World, _: Card, id: string): Result {
    w.summer = { year: yearOf(w.date), plan: id as 'hold' };
    if (id === 'course') { post(w, 'supplies', -num(w, 'summer.course'), 'Summer course'); w.commitments.push({ id: w.nextId++, label: 'Summer course', hours: 6, until: `${yearOf(w.date)}-08-15`, weeklyPay: 0 }); for (const s of pupils(w)) addToFactor(s, 'A summer course', 2); return { title: 'The summer course is set', text: 'Songs, films and no grammar before ten. Parents ask for a second copy of the plan.', causes: [] }; }
    return id === 'hold' ? { title: 'You write to the parents', text: 'A small fee keeps the place. Who stops will now mostly stop until September.', causes: [] } : { title: 'Nothing changes', text: 'You will see who is still there in July.', causes: [] };
  },
};

// ---------------- half-price centers in schools ----------------
export const centerPrice = (w: World) => round(num(w, 'price.market') * num(w, 'center.price') / 100);
/** How strongly the center in this district pulls pupils away from you. 0 is nothing, 1 is all of it. */
export const centerPull = (w: World, d: string) => (centerHere(w, d) ? { proof: 0.45, cut: 0.6, run: 0.2 }[w.centers?.[d] as 'proof'] ?? 1 : 0);
const pupilsIn = (w: World, d: string) => pupils(w).filter((s) => s.district === d);
const schoolCenter = {
  view(w: World, c: Card): CardView {
    const d = String(c.ctx.d), n = pupilsIn(w, d).length;
    return {
      dept: 'market', title: `A half-price center opens in ${districtName(d)}`, body: 'It is inside a school.', stats: [['Their price', money(centerPrice(w))], ['Your price', money(w.business.price)], ['Your pupils there', String(n)]],
      choices: [
        { id: 'proof', label: 'Show parents what your lessons do better', hint: 'Takes time and energy', locked: canAdvertise(w) || n ? undefined : 'Your contract does not allow advertising' },
        { id: 'cut', label: 'Take 20% off for pupils from there', hint: 'They keep this price', locked: n ? undefined : 'You have no pupils there' },
        { id: 'run', label: 'Ask to run the classes there', hint: 'Takes time and energy · Not certain', locked: !isRegistered(w) ? 'Register first' : !canTeach(w) ? 'Your contract does not allow private work yet' : undefined },
        { id: 'none', label: 'Do nothing' },
      ],
    };
  },
  resolve(w: World, c: Card, id: string): Result {
    const d = String(c.ctx.d), mine = pupilsIn(w, d), set = (k: 'proof' | 'cut' | 'run') => { w.centers = { ...w.centers, [d]: k }; };
    if (id === 'proof') { set('proof'); w.me.energy = clamp(w.me.energy - 5); for (const s of mine) s.trust = clamp(s.trust + 4); return { title: 'You show the difference', text: 'Six in a room instead of fifteen, and a teacher who knows every name.', causes: [] }; }
    if (id === 'cut') { set('cut'); for (const s of mine) { s.price = round(s.price * 0.8); addToFactor(s, 'You lowered their price', 5); } return { title: 'You lower the price there', text: `${mine.length} ${mine.length === 1 ? 'family pays' : 'families pay'} less from next month.`, causes: [] }; }
    if (id === 'run') {
      w.me.energy = clamp(w.me.energy - 5);
      const r = roll(w, { good: 0.42, mid: 0.27, bad: 0.15 }[moodOf(w)], [{ label: 'Your reputation', add: (w.business.reputation - 50) * 0.008 }, { label: 'Your teaching', add: (w.me.skill - 60) * 0.006 }, { label: 'People you know in schools', add: ((contactOf(w, 'school')?.stance ?? 20) - 20) * 0.004 }]);
      if (!r.ok) return { title: 'They chose someone else', text: 'A bigger center got the rooms. They keep your papers.', causes: r.causes };
      set('run'); const k = meet(w, 'school', 25); k.stance = Math.max(k.stance, 60); k.dealUntil = addDays(w.date, 365); log(w, 'market', `You may teach in a school in ${districtName(d)}`, { detail: 'The school recommends you for a year, and you can move into a classroom.', causes: r.causes, major: true, tone: 'good' });
      return { title: 'They choose you', text: 'For a year the school sends you people, and you can rent a classroom there. Change your room in City.', causes: r.causes, tone: 'good' };
    }
    return { title: 'You wait and see', text: 'Some parents do the sums. Others do not trust anything that cheap.', causes: [] };
  },
};

/** Once a day: what the city does to somebody who works alone. */
export function soloDay(w: World) {
  if (!w.real) return;
  if (w.date.slice(5) === '05-18' && canTeach(w) && pupils(w).length) addCard(w, 'summerPlan');
  if (w.date < '2027-09-01') return;
  if (w.date.slice(5) === '01-08' && activeStudents(w).length) addCard(w, 'newPrices');
  for (const d of DISTRICTS) {
    if (centerDay(w, d.id) !== w.date) continue;
    log(w, 'market', `A half-price center opened in ${d.name}`, { detail: `It is in a school and costs ${money(centerPrice(w))} a month.`, major: true });
    if (pupilsIn(w, d.id).length || (d.id === w.business.base && activeStudents(w).length)) addCard(w, 'schoolCenter', { d: d.id }, [{ label: 'The city plans centers in 79 schools' }]);
  }
}

// ---------------- a new year, new prices ----------------
const upBy = (w: World, line: 'prices' | 'rent' | 'fees') => Math.round((growth(w)[line] / growth({ ...w, date: addDays(w.date, -365) })[line] - 1) * 100);
const nextPrice = (w: World) => round(w.business.price * (1 + upBy(w, 'fees') / 100));
const newPrices = {
  view(w: World): CardView {
    return {
      dept: 'money', title: 'Everything costs more this year', body: 'This is what changed in the city in twelve months.',
      stats: [['Living', `+${upBy(w, 'prices')}%`], ['Rooms', `+${upBy(w, 'rent')}%`], ['Others charge', `+${upBy(w, 'fees')}%`]],
      choices: [
        { id: 'raise', label: `New students pay ${money(nextPrice(w))}`, hint: `${money(w.business.price)} today` },
        { id: 'more', label: `Or ask for ${money(round(nextPrice(w) * 1.1))}`, hint: 'Fewer people say yes' },
        { id: 'keep', label: 'Keep your price', hint: 'You earn less in real money' },
      ],
    };
  },
  resolve(w: World, _: Card, id: string): Result {
    if (id === 'keep') return { title: 'Your price stays', text: 'New people will like it. Your landlord will not notice.', causes: [] };
    const was = w.business.price; w.business.price = id === 'raise' ? nextPrice(w) : round(nextPrice(w) * 1.1); log(w, 'money', `Your price is ${money(w.business.price)} now`, { detail: `It was ${money(was)}. Current students keep theirs.` });
    return { title: 'A new price', text: 'Current students still pay the old one. You can ask them in People.', causes: [] };
  },
};
export const SOLO_CARDS: Record<string, { view(w: World, c: Card): CardView; resolve(w: World, c: Card, id: string): Result }> = { newPrices, refund, summerPlan, schoolCenter };
export type Span = [ISODate, ISODate];
