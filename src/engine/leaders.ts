/**
 * The three people who run a part of the business for you.
 * The marketing director asks people to be filmed, posts the videos and runs adverts inside your budget.
 * The HR director sees who is missing, hires them and talks to people who want to go.
 * A branch manager looks after one branch: its cleaner, its guard, its teachers and what breaks.
 */
import type { Card, CardView, Cause, Result, Role, Staff, World } from './types';
import { supportShort } from './support';
import { adValue, freeSeats, hireAdvice, teacherNeed } from './advice';
import { handled } from './auto';
import { startHours, ROLES, allSites, activeStudents, addToFactor, branches, canAdvertise, cash, clamp, clone, crewCost, crewOf, crewPay, districtName, inOffice, log, managerOf, membersOf, money, monthlyPicture, num, openGroups, per, post, rand, randInt, siteOf, teachers, waiting, DISTRICTS } from './core';
import { dayOf, daysBetween, daysInMonth, monthOf, yearOf } from './dates';
import { roll } from './effects';
import { CHANNELS, campaignBlock, expectedLeads, startCampaign } from './market';
import { askShare, canAsk, outcomes, publish, shareable } from './results';
import { addCard, later } from './sim';
import { siteMoney } from './sites';
import { repNeed, repPlace } from './sales';
import { partingCost } from './office';
import { goodbye, hire, hireBlock, hiring, offers, worth as worthOf } from './staff';

const first = (s: Staff) => s.name.split(' ')[0]!;
const since = (w: World, d?: string) => (d ? daysBetween(d, w.date) : 999);

// ---------------- marketing ----------------
/** Does somebody else ask people for photos, videos and results? */
export const films = (w: World) => w.leave?.film !== false && !!inOffice(w, 'marketing');
export const onFilm = (w: World) => ({ students: activeStudents(w).filter((s) => s.film === 'yes').length, teachers: teachers(w).filter((s) => s.film === 'yes').length, no: activeStudents(w).filter((s) => s.film === 'no').length + teachers(w).filter((s) => s.film === 'no').length });
/** Money the director has put into adverts since the first of the month. */
export const adSpent = (w: World) => w.campaigns.filter((c) => c.team && c.from >= `${w.date.slice(0, 8)}01`).reduce((n, c) => n + c.budget, 0);
/** A few people a week. A no is a no: nobody is asked twice. */
function askToFilm(w: World, x: Staff) {
  const ask = activeStudents(w).filter((s) => !s.film && since(w, s.joinedOn) >= 21 && s.trust >= 45).sort((a, b) => b.trust - a.trust).slice(0, 2);
  for (const s of ask) {
    const r = roll(w, 0.5, [{ label: 'Trust', add: (s.trust - 50) * 0.008 }, { label: first(x), add: (x.warm - 55) * 0.005 }, { label: 'They like to be seen', add: s.mind.priority === 'status' ? 0.2 : 0 }, { label: 'They are private people', add: s.mind.guarded ? -0.2 : 0 }]);
    s.film = r.ok ? 'yes' : 'no'; handled(w, 'film');
    if (!r.ok && x.warm < 40) addToFactor(s, 'Pushed to be on video', -2);
  }
  const t = teachers(w).find((k) => !k.film && since(w, k.from) >= 14); if (t) { t.film = rand(w) < clamp(0.4 + (t.mood - 50) * 0.01, 0.1, 0.9) ? 'yes' : 'no'; handled(w, 'film'); }
  const o = outcomes(w).find((k) => canAsk(w, k)); if (o) { askShare(w, o); handled(w, 'film'); }
}
/** New followers in a week. Real faces work better than pictures of books. */
export const postReach = (w: World, x: Staff) => { const f = onFilm(w); return Math.round((2 + Math.min(14, f.students + f.teachers * 2) * 0.7) * (0.5 + x.skill / 120)); };
/** The advert that should bring most for its price, if there is room for more people. */
export function bestAd(w: World) {
  const left = Math.min((w.adBudget ?? 0) - adSpent(w), cash(w) / 3); if (waiting(w).length > 8 + freeSeats(w)) return undefined;
  const v = adValue(w), season = num(w, `season.m${monthOf(w.date)}`) * (0.5 + w.business.reputation / 100), say = shareable(w).at(-1)?.id, out: { ch: string; d: string; b: number; say?: number; v: number }[] = [];
  for (const ch of CHANNELS) for (const d of DISTRICTS) for (const b of ch.tiers) if (b <= left && !campaignBlock(w, ch, d.id, b)) { const n = expectedLeads(w, ch, d.id, b, say) * season * v.share * v.worth - b; if (n > 0) out.push({ ch: ch.id, d: d.id, b, say, v: n }); }
  return out.sort((a, b) => b.v - a.v)[0];
}
function marketWeek(w: World) {
  const x = inOffice(w, 'marketing'); if (!x) return;
  if (w.leave?.film !== false) askToFilm(w, x);
  if (!canAdvertise(w)) return;
  const o = shareable(w).find((k) => !k.posted); if (o && w.leave?.film !== false) publish(w, o, true);
  w.business.audience += postReach(w, x); handled(w, 'post');
  if (w.leave?.ads === false) return;
  const a = bestAd(w); if (a) { startCampaign(w, a.ch, a.d, a.b, a.say, x); handled(w, 'ads'); }
}
export const setAdBudget = (w0: World, n: number) => { const w = clone(w0); w.adBudget = n; return w; };
export const AD_BUDGETS = [0, 1_000_000, 2_500_000, 5_000_000, 10_000_000];

// ---------------- HR ----------------
export interface Need { role: Role; at?: number; why: string }
/** Who is missing, most useful first. */
export function needs(w: World): Need[] {
  const out: Need[] = [], t = teacherNeed(w), wage = (r: Role) => offers(w, r)[1]!; if (t) out.push({ role: 'teacher', why: t });
  const more = repNeed(w), helpers = w.staff.filter((s) => s.role === 'assistant'), few = startHours(w);
  if (!helpers.length) { if (hireAdvice(w, 'assistant', offers(w, 'assistant', few)[1]!, few).tone !== 'bad') out.push({ role: 'assistant', why: 'Nobody answers messages for you' }); }
  else if (more) out.push({ role: 'assistant', why: more.why, ...(more.at && { at: more.at }) });
  if (helpers.length >= 2 && !w.staff.some((s) => s.role === 'sales') && hireAdvice(w, 'sales', wage('sales')).tone === 'good') out.push({ role: 'sales', why: `${helpers.length} account reps have no head` });
  for (const at of branches(w)) if (!managerOf(w, at) && hireAdvice(w, 'manager', wage('manager'), undefined, at).tone === 'good') out.push({ role: 'manager', at, why: `Nobody runs your branch in ${districtName(siteOf(w, at).base)}` });
  if (!w.staff.some((s) => s.role === 'marketing') && hireAdvice(w, 'marketing', wage('marketing')).tone === 'good') out.push({ role: 'marketing', why: 'You still do the marketing yourself' });
  for (const [role, why] of [['support', 'Students are behind and nobody helps them'], ['head', 'Too many students miss their goals'], ['finance', 'Nobody checks where your money goes']] as const) if ((!w.staff.some((s) => s.role === role) || (role === 'support' && supportShort(w))) && hireAdvice(w, role, wage(role)).tone === 'good') out.push({ role, why });
  return out;
}
/** The first one starts with few hours. Later ones are needed because there is a lot to do. */
const hoursFor = (w: World, r: Role) => (r === 'assistant' && !w.staff.some((s) => s.role === r) ? startHours(w) : undefined);
export function seek(w: World, r: Role, x: Staff, at?: number, old?: Staff) {
  const hours = old ? old.hours : hoursFor(w, r), wage = offers(w, r, hours)[1]!;
  later(w, randInt(w, 3, 8), 'applicants', { role: r, wage, hr: 1, ...(hours && { hours }), ...(at && { at }), ...(old && { old: old.id }) }, [{ label: `${first(x)} looked for somebody` }]);
  log(w, 'team', `${first(x)} is looking for ${ROLES[r].a}`, { detail: `The offer is ${money(wage)} ${per(r)}.` });
}
function hrWeek(w: World) {
  const x = inOffice(w, 'hr'); if (!x || hiring(w) || w.inbox.some((c) => c.def === 'hrAsk')) return;
  const alone = (r: Role) => (r === 'teacher' && w.leave?.hire !== false) || (r === 'assistant' && w.leave?.reps !== false && w.staff.some((s) => s.role === r)), n = needs(w).find((k) => !hireBlock(w, k.role, k.at) && (alone(k.role) || since(w, w.seen[`hr:${k.role}:${k.at ?? 0}`]) > 90)); if (!n) return;
  if (alone(n.role)) seek(w, n.role, x, n.at); else { w.seen[`hr:${n.role}:${n.at ?? 0}`] = w.date; addCard(w, 'hrAsk', { role: n.role, why: n.why, ...(n.at && { at: n.at }) }); }
}
/** How good somebody is at their job, from 0 to 100. */
export const worth = (s: Staff) => (s.role === 'assistant' ? s.warm * 1.4 + s.skill * 0.6 : s.role === 'manager' ? s.skill + s.warm : s.skill * 1.4 + s.warm * 0.6) / 2;
const TRAIN_BELOW = 50, REPLACE_BELOW = 45, FAIR_DAYS = 60;
/** Does the job badly although they had time to learn and a course? */
export const stillWeak = (w: World, s: Staff) => worth(s) < REPLACE_BELOW && !!w.seen[`course:${s.id}`] && since(w, w.seen[`course:${s.id}`]) >= FAIR_DAYS;
/** Weak people get a course first. If they are still weak two months later, somebody better takes over. */
function careWeek(w: World) {
  const x = inOffice(w, 'hr'); if (!x) return;
  const team = w.staff.filter((s) => s !== x && since(w, s.from) >= FAIR_DAYS).sort((a, b) => worth(a) - worth(b));
  const price = num(w, 'teach.course'), pupil = w.leave?.coach === false || cash(w) < price * 5 ? undefined : team.find((s) => worth(s) < TRAIN_BELOW && !w.seen[`course:${s.id}`]);
  if (pupil) {
    const k = num(w, 'teach.courseGain') / 100, was = Math.round(worth(pupil)); post(w, 'wages', -price, `A course for ${pupil.name}`); w.seen[`course:${pupil.id}`] = w.date;
    pupil.skill = clamp(pupil.skill + (95 - pupil.skill) * k, 0, 95); pupil.warm = clamp(pupil.warm + (95 - pupil.warm) * k, 0, 95); pupil.mood = clamp(pupil.mood + 5);
    log(w, 'team', `${pupil.name} went on a course`, { detail: `${first(x)} saw that they need help. At the job: ${was} to ${Math.round(worth(pupil))} out of 100.`, tone: 'good' }); handled(w, 'coach', false, `${pupil.name}: went on a course`);
  }
  if (w.leave?.swap === false || hiring(w) || w.inbox.some((c) => c.def === 'hrWeak')) return;
  const weak = team.find((s) => stillWeak(w, s) && since(w, w.seen[`swap:${s.id}`]) >= 90); if (!weak) return;
  w.seen[`swap:${weak.id}`] = w.date; if (weak.role === 'teacher' || weak.role === 'assistant') seek(w, weak.role, x, weak.at, weak); else addCard(w, 'hrWeak', { wid: weak.id });
}
/** The new person starts first, so no group is ever without a teacher. */
function swap(w: World, x: Staff, old: Staff, best: Staff, v: number, causes: Cause[]) {
  if (v <= worth(old) + 5) { w.candidates = []; log(w, 'team', `${old.name} stays for now`, { detail: `${first(x)} found nobody better.`, causes }); return; }
  hire(w, best, [...causes, { label: `${first(x)} chose them from ${w.candidates.length}` }], true);
  for (const g of openGroups(w)) if (g.teacher === old.id) { g.teacher = best.id; for (const s of membersOf(w, g.id)) addToFactor(s, 'A new teacher', -2); }
  goodbye(w, old, `${old.name} left your team`, [{ label: 'Still weak after a course' }], partingCost(w, old)); for (const s of w.staff) if (s !== best) s.mood = clamp(s.mood - 1);
  handled(w, 'swap', false, `${best.name} took over from ${old.name}`);
}
/** The HR director meets everybody and picks one. How well they judge people depends on their skill. */
export function choose(w: World, x: Staff, causes: Cause[] = [], old?: Staff) {
  const value = (s: Staff) => worth(s) + (rand(w) - 0.5) * (110 - x.skill);
  const top = w.candidates.map((s) => ({ s, v: value(s) })).sort((a, b) => b.v - a.v)[0], best = top?.s; if (!best) return;
  if (old) { swap(w, x, old, best, top.v, causes); return; }
  hire(w, best, [...causes, { label: `${first(x)} chose them from ${w.candidates.length}` }], true); handled(w, 'hired', false, `Hired ${best.name}, ${ROLES[best.role].name.toLowerCase()}`);
}
/** Somebody wants to go. The HR director tries to keep them, and finds a new person if that fails. */
export function keep(w: World, s: Staff, causes: Cause[]): boolean {
  const x = inOffice(w, 'hr'); if (!x || x === s || w.leave?.quits === false) return false;
  const under = 1 - s.wage / worthOf(w, s), r = roll(w, 0.5, [{ label: 'How loyal they are', add: (s.loyal - 55) * 0.006 }, { label: `How ${first(x)} talks to people`, add: (x.warm - 55) * 0.005 }]);
  if (r.ok) {
    if (under > 0.03) { const step = s.role === 'teacher' ? 5_000 : 50_000; s.wage = Math.round(s.wage * 1.1 / step) * step; }
    s.mood = clamp(s.mood + 24); log(w, 'team', `${s.name} decided to stay`, { detail: `${first(x)} spoke with them.${under > 0.03 ? ` They earn ${money(s.wage)} ${per(s.role)} now.` : ''}`, causes: [...causes, ...r.causes], tone: 'good' });
    handled(w, 'keep', false, `${s.name} wanted to leave, and stays`); return true;
  }
  goodbye(w, s, `${s.name} left your team`, [...causes, ...r.causes]); handled(w, 'keep', true, `${s.name} left`);
  if (!hiring(w) && !hireBlock(w, s.role, s.at) && hireAdvice(w, s.role, offers(w, s.role, hoursFor(w, s.role))[1]!, hoursFor(w, s.role), s.at).tone !== 'bad') seek(w, s.role, x, s.at);
  return true;
}

// ---------------- branches ----------------
const crewBox = (w: World, at?: number) => { const x = at ? w.sites!.find((k) => k.id === at)! : w.business; return (x.crew ??= {}); };
const CREW = { cleaner: 'a cleaner', guard: 'a security guard' } as const;
export const setCrew = (w0: World, k: keyof typeof CREW, on: boolean, at?: number): World => { const w = clone(w0); crew(w, k, on, at); return w; };
function crew(w: World, k: keyof typeof CREW, on: boolean, at?: number, by = 'You') {
  if (siteOf(w, at).space !== 'own' || crewOf(w, at)[k] === on) return;
  const box = crewBox(w, at), was = box[k];
  if (!on && was && was !== 'no') payCrew(w, k, was, at);
  box[k] = on ? w.date : 'no'; log(w, 'team', on ? `${by} hired ${CREW[k]}` : `You let ${CREW[k]} go`, { detail: `${districtName(siteOf(w, at).base)}, ${money(crewPay(w, k))} a month.` });
}
/** Pay for the month so far, or for the month that just ended. */
function payCrew(w: World, k: keyof typeof CREW, from: string, at?: number) {
  const day = dayOf(w.date), all = daysInMonth(yearOf(w.date), monthOf(w.date)), days = Math.min(daysBetween(from, w.date), day === 1 ? all : day - 1), pay = Math.round(crewPay(w, k) * days / all);
  if (pay > 0) post(w, 'wages', -pay, `${k === 'cleaner' ? 'Cleaner' : 'Security'}, ${districtName(siteOf(w, at).base)}`);
}
/** On the first of the month. */
export function crewDay(w: World) { for (const at of branches(w)) for (const k of ['cleaner', 'guard'] as const) { const d = siteOf(w, at).crew?.[k]; if (d && d !== 'no') payCrew(w, k, d, at); } }
const pupilsAt = (w: World, at?: number) => openGroups(w).filter((g) => g.place === 'room' && g.at === at).flatMap((g) => membersOf(w, g.id));
function branchWeek(w: World) {
  if (w.leave?.crew === false) return;
  for (const at of branches(w)) {
    const x = managerOf(w, at); if (!x || (x.offUntil && x.offUntil >= w.date)) continue;
    const have = crewOf(w, at), box = siteOf(w, at).crew, left = siteMoney(w, at).left, n = pupilsAt(w, at).length;
    if (!have.cleaner && box?.cleaner !== 'no' && n >= 10 && left > crewPay(w, 'cleaner') * 3) { crew(w, 'cleaner', true, at, first(x)); handled(w, 'crew', false, `Hired a cleaner, ${districtName(siteOf(w, at).base)}`); }
    else if (!have.guard && box?.guard !== 'no' && n >= 25 && left > crewPay(w, 'guard') * 3) { crew(w, 'guard', true, at, first(x)); handled(w, 'crew', false, `Hired security, ${districtName(siteOf(w, at).base)}`); }
    for (const t of teachers(w)) if (t !== x && openGroups(w).some((g) => g.teacher === t.id && g.place === 'room' && g.at === at)) t.mood = clamp(t.mood + (x.warm - 40) * 0.012);
  }
}
export const idleManager = (w: World) => w.staff.find((s) => s.role === 'manager' && managerOf(w, s.at) !== s);
export const moveManager = (w0: World, id: number, at?: number): World => { const w = clone(w0), s = w.staff.find((x) => x.id === id); if (!s || managerOf(w, at) || siteOf(w, at).space !== 'own') return w0; if (at) s.at = at; else delete s.at; log(w, 'team', `${s.name} runs ${districtName(siteOf(w, at).base)} now`); return w; };
export const branchCosts = (w: World, at?: number) => ({ crew: crewCost(w, at), boss: managerOf(w, at)?.wage ?? 0 });

/** Once a week, before the hours of the week are counted again. */
export function leadersWeek(w: World) { marketWeek(w); careWeek(w); hrWeek(w); branchWeek(w); }

// ---------------- cards ----------------
export const LEADER_CARDS: Record<string, { view(w: World, c: Card): CardView; resolve(w: World, c: Card, id: string): Result }> = {
  adBudget: {
    view(w) { const net = monthlyPicture(w).net; return { dept: 'market', title: 'How much may they spend on adverts?', body: `A month, on top of their pay. Your month ends ${money(net)} ${net < 0 ? 'down' : 'up'} now.`, choices: AD_BUDGETS.slice(0, 4).map((n) => ({ id: String(n), label: n ? money(n) : 'Nothing, only free posts', ...(n && n === [...AD_BUDGETS].reverse().find((k) => k && k <= net * 0.2 && k <= 5_000_000) && { best: 'it is under a fifth of what you keep' }) })) }; },
    resolve(w, _c, id) { w.adBudget = Number(id); return { title: 'Agreed', text: 'You can change it in Team.', causes: [] }; },
  },
  hrWeak: {
    view(w, c) {
      const s = w.staff.find((k) => k.id === c.ctx.wid); if (!s) return { dept: 'team', title: 'They have already left', body: '', choices: [{ id: 'no', label: 'OK' }] };
      return { dept: 'team', title: `HR: replace ${s.name}?`, body: `${ROLES[s.role].name}. Still weak after a course.`, stats: [['At the job', `${Math.round(worth(s))} of 100`], ['Leaving pay', money(partingCost(w, s))]], choices: [{ id: 'yes', label: 'Find somebody better', hint: 'They leave when the new person starts', best: 'the course did not help enough' }, { id: 'no', label: 'Keep them', hint: 'HR asks again in three months' }] };
    },
    resolve(w, c, id) {
      const s = w.staff.find((k) => k.id === c.ctx.wid), x = inOffice(w, 'hr') ?? w.staff.find((k) => k.role === 'hr'); if (id !== 'yes' || !s || !x) return { title: 'They stay', text: 'You keep things as they are.', causes: [] };
      seek(w, s.role, x, s.at, s); return { title: 'The search starts', text: `${s.name} stays until somebody better is found.`, causes: [], tone: 'good' };
    },
  },
  hrAsk: {
    view(w, c) {
      const r = c.ctx.role as Role, at = c.ctx.at ? Number(c.ctx.at) : undefined, hours = hoursFor(w, r), wage = offers(w, r, hours)[1]!, a = hireAdvice(w, r, wage, hours, at), no = hireBlock(w, r, at);
      return { dept: 'team', title: `HR: we need ${ROLES[r].a}`, body: `${String(c.ctx.why)}.`, stats: a.nums, choices: [
        { id: 'yes', label: 'Hire one', hint: `${money(wage)} ${per(r)}`, ...(no ? { locked: no } : a.tone === 'good' && { best: a.word.toLowerCase() }) }, { id: 'no', label: 'Not now', hint: 'HR asks again in three months' }] };
    },
    resolve(w, c, id) {
      const x = inOffice(w, 'hr') ?? w.staff.find((s) => s.role === 'hr'); if (id === 'no' || !x) return { title: 'Not now', text: 'You keep things as they are.', causes: [] };
      seek(w, c.ctx.role as Role, x, c.ctx.at ? Number(c.ctx.at) : undefined); return { title: 'The search starts', text: `${first(x)} chooses, and signs the contract.`, causes: [], tone: 'good' };
    },
  },
};

/** Who works where. A teacher belongs to the branch with most of their groups; people who work for every branch come first. */
export interface Crowd { id: string; name: string; people: { s: Staff; /** Other branches where they teach too. */ also: string[] }[] }
export function teamByPlace(w: World): Crowd[] {
  const town = (at?: number) => districtName(siteOf(w, at).base), out: Crowd[] = [{ id: 'all', name: 'For every branch', people: [] }, ...allSites(w).map((at) => ({ id: `b${at ?? 0}`, name: town(at), people: [] })), { id: 'online', name: 'Online', people: [] }, { id: 'none', name: 'No group or branch yet', people: [] }];
  const rank = (s: Staff) => (s.role === 'manager' ? 2 : s.role === 'assistant' ? 1 : 0);
  const put = (id: string, s: Staff, also: string[] = []) => (out.find((x) => x.id === id) ?? out.at(-1)!).people.push({ s, also });
  for (const s of w.staff) {
    if (s.role === 'manager') { put(managerOf(w, s.at) === s ? `b${s.at ?? 0}` : 'none', s); continue; }
    if (s.role === 'assistant') { put(`b${repPlace(w, s) ?? 0}`, s); continue; }
    if (s.role !== 'teacher') { put('all', s); continue; }
    const mine = openGroups(w).filter((g) => g.teacher === s.id), n = (at?: number) => mine.filter((g) => g.place === 'room' && g.at === at).length, at = allSites(w).filter((x) => n(x)).sort((a, b) => n(b) - n(a));
    if (at.length) put(`b${at[0] ?? 0}`, s, at.slice(1).map(town)); else put(mine.length ? 'online' : 'none', s);
  }
  for (const c of out) c.people.sort((a, b) => rank(b.s) - rank(a.s));
  return out.filter((c) => c.people.length);
}
