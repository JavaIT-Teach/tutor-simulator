/** From a center to a chain: teachers who take students with them, a written method, what each branch really earns, and the ways a career can settle. */
import type { Card, CardView, Cause, Result, Staff, Student, World } from './types';
import { activeStudents, addToFactor, branches, cash, chance, clamp, clone, crewCost, districtName, inOffice, lessonsAMonth, livingNow, log, managerOf, membersOf, money, monthlyPicture, myGroups, newId, num, openGroups, post, roomCostAt, siteOf, sitesOf, working } from './core';
import { addDays, daysBetween } from './dates';
import { roll } from './effects';
import { workplace } from './job';
import { liftDistrict } from './market';
import { partingCost } from './office';
import { closeEmpty, addCard, later } from './sim';
import { shutSite } from './sites';
import { owedLessons, settle } from './solo';
import { goodbye, usual } from './staff';

const round = (n: number, by = 100_000) => Math.round(n / by) * by;

// ---------------- teachers and their students ----------------
/** How likely one student is to follow a teacher who leaves. */
const followChance = (w: World, x: Staff, s: Student) => clamp(num(w, 'staff.follow') / 100 * clamp(1 + (x.warm - 50) * 0.015 + (s.satisfaction - 65) * 0.012, 0.2, 2.2) * (1 - (w.method ?? 0) * 0.004) * clamp(1 - (w.business.reputation - 50) * 0.006, 0.6, 1.3) * (daysBetween(x.from, w.date) < 90 ? 0.4 : 1), 0, 0.8);
const taught = (w: World, x: Staff) => openGroups(w).filter((g) => g.teacher === x.id).flatMap((g) => membersOf(w, g.id).filter((s) => s.status === 'active'));
/** Students you could lose with this teacher. */
export const mayFollow = (w: World, x: Staff) => (w.real && x.role === 'teacher' ? Math.round(taught(w, x).reduce((n, s) => n + followChance(w, x, s), 0)) : 0);
/** Some of them go the same week. They are not unhappy with you. They are happy with somebody else. */
export function follow(w: World, x: Staff, share: number): number {
  if (!w.real || x.role !== 'teacher') return 0;
  const gone = taught(w, x).filter((s) => chance(w, followChance(w, x, s) * share)); if (!gone.length) return 0;
  for (const s of gone) { settle(w, s); s.status = 'left'; for (const e of w.ledger) if (e.studentId === s.id && !e.paidOn) e.void = true; }
  log(w, 'students', `${gone.length} ${gone.length === 1 ? 'student' : 'students'} went with ${x.name}`, { detail: gone.slice(0, 6).map((s) => s.name).join(', ') + (gone.length > 6 ? ' and others' : ''), causes: [{ label: 'They liked their teacher more than your name' }, ...((w.method ?? 0) < 40 ? [{ label: 'The lessons were in the teacher’s head' }] : [])], major: true, tone: 'bad' });
  closeEmpty(w); return gone.length;
}
export const handCost = (w: World, x: Staff) => round(x.wage * lessonsAMonth(w) * Math.max(1, openGroups(w).filter((g) => g.teacher === x.id).length) * 0.3, 50_000);
/** They stay one more month and bring the new teacher in. */
export function handOver(w: World, x: Staff): Result {
  const r = roll(w, 0.68, [{ label: 'How loyal they are', add: (x.loyal - 55) * 0.006 }]);
  if (!r.ok) { goodbye(w, x, `${x.name} left your team`, r.causes); return { title: `${x.name} leaves today`, text: '“I start there on Monday.”', causes: r.causes, tone: 'bad' }; }
  post(w, 'wages', -handCost(w, x), `Handover with ${x.name}`); x.mood = 70; x.going = true; later(w, 30, 'sys:handover', { wid: x.id });
  return { title: 'One more month', text: 'They introduce the next teacher to every group, by name.', causes: r.causes, tone: 'good' };
}
export function handedOver(w: World, wid: number) { const x = w.staff.find((s) => s.id === wid); if (x?.going) goodbye(w, x, `${x.name} left your team`, [{ label: 'They handed over their groups' }], 0, 0.3); }

// ---------------- the written method ----------------
export const METHOD_READY = 60, WRITING_HOURS = 4;
export const methodOf = (w: World) => (w.real ? w.method ?? 0 : 100);
export const setWriting = (w0: World, on: boolean): World => { const w = clone(w0); if (on) w.writing = true; else delete w.writing; return w; };
const learnMethod = (w: World, by: number) => {
  const was = w.method ?? 0; w.method = clamp(was + by, 0, 100);
  if (was < METHOD_READY && w.method >= METHOD_READY) log(w, 'teaching', 'Your way of teaching is written down', { detail: 'A new teacher can read it and start.', major: true, tone: 'good' });
  if (w.method >= 99) delete w.writing;
};
export function methodWeek(w: World) {
  if (!w.real) return; const head = inOffice(w, 'head'), by = (w.writing ? num(w, 'method.week') : 0) + (head ? 0.4 + head.skill * 0.012 : 0);
  if (by || w.method) learnMethod(w, by * (1 - (w.method ?? 0) / 130) - 0.05);
}
/** What a branch without rules does to its lessons. */
export function methodParts(w: World, g: { teacher?: number; at?: number; place: string }): Cause[] {
  if (!w.real) return []; const m = w.method ?? 0, out: Cause[] = [], x = g.at ? sitesOf(w).find((s) => s.id === g.at) : undefined;
  if (g.teacher && m >= 5) out.push({ label: 'A written method', points: m * 0.06 });
  if (x && g.teacher && m < METHOD_READY && daysBetween(x.openedOn, w.date) < 365) out.push({ label: 'Every teacher there does it their own way', points: -(METHOD_READY - m) * 0.12 });
  if (!g.at && g.place === 'room' && sitesOf(w).some((s) => s.space === 'own' && daysBetween(s.openedOn, w.date) < 183 && !managerOf(w, s.id))) out.push({ label: 'You are often at the new branch', points: -3 });
  return out;
}

// ---------------- what each branch earns ----------------
export interface Book { at?: number; online?: boolean; name: string; students: number; fees: number; teachers: number; rent: number; people: number; office: number; left: number; /** What a hired teacher would cost for the lessons you give there. */ you: number }
/** A usual month of each place. Shared costs and tax are split by fees, so the places add up to the whole business. */
export function books(w: World): Book[] {
  const pic = monthlyPicture(w), lessons = lessonsAMonth(w), places: { at?: number; online?: boolean }[] = [{}, ...sitesOf(w).map((x) => ({ at: x.id })), { online: true }];
  const l = places.map(({ at, online }): Book => {
    const groups = openGroups(w).filter((g) => (online ? g.place === 'online' : g.place === 'room' && g.at === at)), who = groups.flatMap((g) => membersOf(w, g.id).filter((s) => s.status === 'active'));
    const teachers = groups.reduce((n, g) => n + (w.staff.find((s) => s.id === g.teacher)?.wage ?? 0) * lessons, 0), own = !online && siteOf(w, at).space === 'own';
    return { at, online, name: online ? 'Online' : districtName(siteOf(w, at).base), students: who.length, fees: who.reduce((n, s) => n + s.price, 0), teachers, office: 0, left: 0,
      rent: online ? 0 : (siteOf(w, at).lease?.monthly ?? 0) + groups.length * roomCostAt(w, at),
      people: own ? crewCost(w, at) + (managerOf(w, at)?.wage ?? 0) + w.staff.filter((s) => s.role === 'assistant' && s.at === at).reduce((n, s) => n + s.wage, 0) : 0, you: groups.filter((g) => !g.teacher).length * lessons * usual(w, 'teacher') };
  }).filter((b) => b.students || b.rent || b.people);
  const all = l.reduce((n, b) => n + b.fees, 0), shared = l.reduce((n, b) => n + b.fees - b.teachers - b.rent - b.people, 0) - pic.business;
  for (const b of l) { b.office = Math.round(shared * (all ? b.fees / all : 1 / l.length)); b.left = Math.round(b.fees - b.teachers - b.rent - b.people - b.office); }
  return l;
}
const RED = 3;
export function branchMonth(w: World) {
  if (!w.real || branches(w).length < 2) { delete w.red; return; }
  const red: Record<string, number> = {};
  for (const b of books(w)) {
    if (b.online || siteOf(w, b.at).space !== 'own' || b.left >= 0) continue;
    const x = sitesOf(w).find((s) => s.id === b.at); if (x && daysBetween(x.openedOn, w.date) < 183) continue;
    const k = String(b.at ?? 0), n = red[k] = (w.red?.[k] ?? 0) + 1;
    if (n % RED === 0) addCard(w, 'branchLoss', { at: b.at ?? 0 }, [{ label: `${n} months below zero` }, ...(managerOf(w, b.at) ? [] : [{ label: 'Nobody runs it' }]), ...(methodOf(w) < METHOD_READY ? [{ label: 'No written method' }] : [])]);
  }
  w.red = red;
}
/** Six weeks after the door opens, the differences show. */
export function branchDay(w: World) {
  if (!w.real) return;
  for (const x of sitesOf(w)) if (x.space === 'own' && addDays(x.openedOn, 42) === w.date) {
    if (methodOf(w) >= METHOD_READY) log(w, 'teaching', `${districtName(x.base)} works like your first branch`, { detail: 'The teachers there read the method and used it.', major: true, tone: 'good' }); else addCard(w, 'branchTwo', { at: x.id }, [{ label: 'Your method is not written down' }]);
  }
  if (w.business.form === 'sole' && w.staff.length >= num(w, 'law.staffMax') && (!w.seen.company || daysBetween(w.seen.company, w.date) > 150) && !w.inbox.some((c) => c.def === 'company')) { w.seen.company = w.date; addCard(w, 'company'); }
  if (!w.seen.enough && w.date.endsWith('-15') && ending(w, 'small').ready) { w.seen.enough = w.date; addCard(w, 'enough'); }
}

// ---------------- a company ----------------
export const companyBlock = (w: World) => (w.business.form === 'company' ? 'You have one' : cash(w) < num(w, 'reg.company') ? 'Not enough cash' : undefined);
function found(w: World) {
  if (companyBlock(w)) return; post(w, 'setup', -num(w, 'reg.company'), 'Company registration'); w.business.form = 'company'; w.law.files = 'accountant';
  log(w, 'legal', 'You own a company now', { detail: 'You may hire as many people as you need.', major: true, tone: 'good' });
}
export const openCompany = (w0: World): World => { const w = clone(w0); found(w); return w; };

// ---------------- ways it can settle ----------------
export type EndKind = 'small' | 'back' | 'sell' | 'chain';
export interface Ending { kind: EndKind; name: string; short: string; ready: boolean; /** What is missing. */ need?: string; warn?: string }
const since = (w: World) => w.job.endsOn ?? w.setup.startDate;
const income = (w: World) => monthlyPicture(w).business;
/** Buyers pay for profit that does not need you. */
export function sellPrice(w: World): number {
  const l = books(w), clean = l.reduce((n, b) => n + b.left - b.you, 0), b = branches(w), led = b.length ? b.filter((at) => managerOf(w, at)).length / b.length : 0;
  return Math.max(0, round(clean * num(w, 'sale.months') * (0.6 + methodOf(w) / 250 + led * 0.2) - owedLessons(w), 1_000_000));
}
export function ending(w: World, kind: EndKind): Ending {
  const n = branches(w).length, free = !working(w) && daysBetween(since(w), w.date) >= 365, pays = income(w) >= livingNow(w), make = (name: string, short: string, need?: string, warn?: string): Ending => ({ kind, name, short, ready: !need, need, warn });
  switch (kind) {
    case 'small': return make('Stay small', 'A few groups, one place, your own evenings.', w.small ? 'You chose this' : n > 1 ? 'You have more than one branch' : !free ? 'A year on your own first' : !pays ? 'It must pay for your life' : activeStudents(w).length < 8 ? 'At least 8 students' : undefined);
    case 'back': return make('Go back to a job', 'A salary, and somebody else worries about the rent.', working(w) ? 'You have a job' : undefined, 'You close every group, give back what people paid ahead, and pay your team their last money.');
    case 'sell': return make('Sell it', 'Somebody else gets the keys.', !n ? 'You need your own branch' : sellPrice(w) <= 0 ? 'It earns nothing without you yet' : undefined, 'The students, the team and the rooms go to the new owner. Your debts stay with you.');
    case 'chain': return make('Let it run without you', 'Managers, a method and your name on the door.', n < 3 ? 'Three branches' : branches(w).some((at) => !managerOf(w, at)) ? 'A manager in every branch' : methodOf(w) < METHOD_READY ? 'A written method' : myGroups(w).length ? 'No groups of your own' : w.chapters?.some((c) => c.kind === 'chain') ? 'You did this' : undefined);
  }
}
export const endings = (w: World) => (['small', 'chain', 'sell', 'back'] as const).map((k) => ending(w, k));
/** Where this career stands today. */
export function story(w: World): [string, string][] {
  const months = Math.max(0, Math.floor(daysBetween(since(w), w.date) / 30.4)), mine = income(w), job = num(w, workplace('small').pay);
  return [['On your own', working(w) ? 'Not yet' : months >= 24 ? `${Math.floor(months / 12)} years` : `${months} months`], ['Students now', String(activeStudents(w).length)], ['Your team', String(w.staff.length)], ['Left for you a month', money(mine)], ['A teaching job pays', money(job)], ['Cash that is yours', money(cash(w) - owedLessons(w))]];
}
const TITLE: Record<EndKind, string> = { small: 'You stay small', back: 'You go back to a job', sell: 'You sold it', chain: 'It runs without you' };
function emptyOut(w: World) {
  for (const g of openGroups(w)) { if (g.roomOwed) { post(w, 'room', -g.roomOwed, 'Room hire'); g.roomOwed = 0; } g.closedOn = w.date; }
  for (const s of w.students) if (s.status !== 'left') s.status = 'left';
  for (const e of w.ledger) if (e.studentId !== undefined && !e.paidOn) e.void = true;
  for (const c of w.campaigns) if (c.until > w.date) c.until = w.date;
  w.scheduled = w.scheduled.filter((d) => d.ctx.sid === undefined && d.ctx.wid === undefined && d.ctx.gid === undefined && d.def !== 'applicants');
  w.candidates = []; w.talks = []; delete w.agency; delete w.adBudget; delete w.fixes; delete w.quest; delete w.twists; delete w.projects; delete w.red; delete w.writing; delete w.small; delete w.business.crew; delete w.business.rooms; delete w.brand;
  w.business.space = 'home'; w.business.base = w.business.home ?? w.business.base;
}
/** Settle one way. The career goes on afterwards. */
export function settleDown(w0: World, kind: EndKind): { world: World; result: Result } {
  const e = ending(w0, kind); if (!e.ready || w0.inbox.length) return { world: w0, result: { title: 'Not possible now', text: `${e.need ?? 'Answer the open messages first'}.`, causes: [] } };
  const w = clone(w0), stats = story(w0), price = kind === 'sell' ? sellPrice(w) : 0; let text = '';
  if (kind === 'small') { w.small = w.date; text = 'No more plans on the wall. On Friday you are home before dark.'; }
  if (kind === 'chain') { w.business.reputation = clamp(w.business.reputation + 4); w.me.family = clamp(w.me.family + 10); w.me.energy = clamp(w.me.energy + 10); text = 'You walk into one of your own branches. The girl at the desk asks for your name.'; }
  if (kind === 'sell') {
    for (const s of w.staff) if (s.owed) post(w, 'wages', -s.owed, `Last pay for ${s.name}`);
    const dep = (w.business.lease?.deposit ?? 0) + sitesOf(w).reduce((n, x) => n + (x.lease?.deposit ?? 0), 0); if (dep) post(w, 'room', dep, 'Deposits, from the new owner');
    // the buyer teaches the lessons people have paid for
    w.ledger = w.ledger.map((x) => { if (!x.span) return x; const { span: _s, ...rest } = x; return rest; });
    for (const s of w.students) delete s.nextFeeOn;
    w.staff = []; delete w.sites; delete w.business.lease; emptyOut(w); post(w, 'work', price, 'You sold your business');
    text = `${money(price)}. The next morning you wake up at seven and nobody needs you.`; stats.push(['Price', money(price)]);
  }
  if (kind === 'back') {
    for (const s of activeStudents(w)) settle(w, s, 1, true);
    for (const s of [...w.staff]) goodbye(w, s, `You let ${s.name} go`, [{ label: 'You closed the business' }], partingCost(w, s), 0);
    for (const x of [...sitesOf(w)]) shutSite(w, x.id);
    if (w.business.lease) { if (w.business.lease.until <= w.date) post(w, 'room', w.business.lease.deposit, 'Deposit returned'); delete w.business.lease; }
    emptyOut(w); text = 'You send the last message and mute the chats. Choose a job in You.';
  }
  (w.chapters ??= []).push({ kind, on: w.date, stats }); log(w, 'life', TITLE[kind], { major: true, tone: kind === 'back' ? undefined : 'good' });
  return { world: w, result: { title: TITLE[kind], text, causes: [], tone: kind === 'back' ? undefined : 'good' } };
}

// ---------------- cards ----------------
const keyOf = (c: Card) => Number(c.ctx.at) || undefined;
const gone = (): CardView => ({ dept: 'space', title: 'That branch is closed', body: 'Nothing to decide.', choices: [{ id: 'ok', label: 'Carry on' }] });
const alive = (w: World, at?: number) => !at || sitesOf(w).some((x) => x.id === at);
const PUSH = 2_500_000;
const inGroups = (w: World, at: number | undefined, label: string, by: number) => { for (const g of openGroups(w)) if (g.place === 'room' && g.at === at) for (const s of membersOf(w, g.id)) addToFactor(s, label, by); };
export const GROW_CARDS: Record<string, { view(w: World, c: Card): CardView; resolve(w: World, c: Card, id: string): Result }> = {
  branchTwo: {
    view(w, c) {
      const at = keyOf(c); if (!alive(w, at)) return gone(); const boss = managerOf(w, at);
      return { dept: 'teaching', title: 'Two branches, two schools', body: `In ${districtName(siteOf(w, at).base)} they test on other days, use other books and tell parents other things.`, stats: [['Written method', `${Math.round(w.method ?? 0)} of ${METHOD_READY}`], ['Manager', boss ? boss.name.split(' ')[0]! : 'Nobody']], choices: [
        { id: 'write', label: 'Write the rules together', hint: 'Hard weeks now · Helps every later branch' }, { id: 'go', label: 'Work there yourself for a month', hint: '10 h a week more · Your first branch sees you less' }, { id: 'let', label: 'Let them find their own way', hint: 'Not certain' }] };
    },
    resolve(w, c, id) {
      const at = keyOf(c); if (!alive(w, at)) return { title: '', text: '', causes: [] };
      if (id === 'write') { w.me.energy = clamp(w.me.energy - 9); learnMethod(w, 16); return { title: 'Forty pages and one argument', text: 'It was about homework. Now there is a rule for homework.', causes: [], tone: 'good' }; }
      if (id === 'go') { w.commitments.push({ id: newId(w), label: 'Weeks at the new branch', hours: 10, until: addDays(w.date, 30), weeklyPay: 0 }); learnMethod(w, 5); inGroups(w, at, 'You came to help', 5); inGroups(w, undefined, 'You are never there now', -3); return { title: 'You sit in the last row', text: 'They teach better when you watch. You write down why.', causes: [] }; }
      const boss = managerOf(w, at), r = roll(w, 0.25, [{ label: boss ? 'Who runs the branch' : 'Nobody runs the branch', add: boss ? (boss.skill - 30) * 0.007 : -0.1 }]);
      inGroups(w, at, r.ok ? 'A branch with its own good ideas' : 'Confusion at the new branch', r.ok ? 3 : -7); return r.ok ? { title: 'They find one', text: 'Two of their ideas are better than yours.', causes: r.causes, tone: 'good' } : { title: 'Three ways to teach one tense', text: 'Parents compare notes at the gate.', causes: r.causes, tone: 'bad' };
    },
  },
  branchLoss: {
    view(w, c) {
      const at = keyOf(c); if (!alive(w, at)) return gone(); const b = books(w).find((x) => !x.online && x.at === at), x = siteOf(w, at); if (!b) return gone();
      return { dept: 'money', title: `${b.name} has lost money for months`, body: 'The other branches pay for it.', stats: [['Fees', money(b.fees)], ['Teachers and staff', money(b.teachers + b.people)], ['Rent', money(b.rent)], ['Left', money(b.left)]], choices: [
        { id: 'rent', label: 'Ask the owner for a lower rent', hint: 'Not certain', ...(!x.lease && { locked: 'You have no lease there' }) }, { id: 'push', label: 'Advertise in that district', hint: `Costs ${money(PUSH)}`, ...(cash(w) < PUSH && { locked: 'Not enough cash' }) },
        ...(at ? [{ id: 'shut', label: 'Close the branch', hint: x.lease && x.lease.until > w.date ? `You lose the deposit of ${money(x.lease.deposit)}` : 'The deposit comes back' }] : []), { id: 'wait', label: 'Give it three more months', hint: b.left < 0 ? `About ${money(-b.left * 3)} more` : 'It is above zero today' }] };
    },
    resolve(w, c, id) {
      const at = keyOf(c); if (!alive(w, at)) return { title: '', text: '', causes: [] }; const x = at ? sitesOf(w).find((k) => k.id === at)! : w.business, name = districtName(x.base);
      if (id === 'rent' && x.lease) { const r = roll(w, 0.42, [{ label: 'You always paid on time', add: 0.08 }]); if (r.ok) { x.lease.monthly = round(x.lease.monthly * 0.85, 10_000); return { title: 'Fifteen percent less', text: 'An empty room earns him nothing, and he knows it.', causes: r.causes, tone: 'good' }; } return { title: 'He shows you the market', text: 'A pharmacy has already asked about your room.', causes: r.causes, tone: 'bad' }; }
      if (id === 'push') { post(w, 'marketing', -PUSH, `Adverts for ${name}`); liftDistrict(w, x.base, 9); return { title: 'Your name is on every gate', text: 'You will see in a month if anybody reads gates.', causes: [] }; }
      if (id === 'shut' && at) { shutSite(w, at); return { title: `${name} is closed`, text: 'You take the sign home. It does not fit in the lift.', causes: c.causes }; }
      return { title: 'Three more months', text: 'You write the date on the wall where only you can see it.', causes: [] };
    },
  },
  company: {
    view: (w) => ({ dept: 'legal', title: 'Five people is the limit', body: 'A sole trader may not employ more. A company may, and pays more tax.', stats: [['Tax on fees', `${num(w, 'tax.company')}%, not ${num(w, 'tax.turnover')}%`], ['More a month', money(monthlyPicture(w).fees * (num(w, 'tax.company') - num(w, 'tax.turnover')) / 100)], ['Tax on your own pay', `${num(w, 'tax.dividend')}%`]],
      choices: [{ id: 'open', label: 'Open a company', hint: `Costs ${money(num(w, 'reg.company'))}`, ...(companyBlock(w) && { locked: companyBlock(w) }) }, { id: 'stay', label: 'Stay with five people', hint: 'You can change this in Money' }] }),
    resolve(w, _c, id) { if (id === 'open') { found(w); return { title: 'A company', text: 'You have a stamp now. You use it twice for no reason.', causes: [], tone: 'good' }; } return { title: 'Five is enough', text: 'You know all their birthdays.', causes: [] }; },
  },
  enough: {
    view: (w) => ({ dept: 'life', title: 'Is this enough?', body: 'It pays for your life, and you still know every name.', stats: story(w).slice(0, 4), choices: [{ id: 'small', label: 'Yes. I want to stay small', hint: 'A calmer life. You can change your mind' }, { id: 'grow', label: 'No. I want to build more' }, { id: 'later', label: 'Not sure yet' }] }),
    resolve(w, _c, id) {
      if (id === 'small') { const s = story(w); w.small = w.date; (w.chapters ??= []).push({ kind: 'small', on: w.date, stats: s }); log(w, 'life', TITLE.small, { major: true, tone: 'good' }); return { title: TITLE.small, text: 'No more plans on the wall. On Friday you are home before dark.', causes: [], tone: 'good' }; }
      return { title: id === 'grow' ? 'You want more' : 'You leave it open', text: id === 'grow' ? 'Most owners earn less for a while when they grow. You read that line twice.' : 'Some questions can wait for spring.', causes: [] };
    },
  },
};
