/** From one room to a chain under one name: the road, the brand, and the agency that studies the market for you. */
import type { Card, CardView, Result, World } from './types';
import type { Advice } from './advice';
import { DISTRICTS, activeStudents, allSites, branches, cash, clone, dist, districtName, isRegistered, log, managerOf, money, monthlyPicture, num, openGroups, ownRent, post, siteOf, steps, usedShare, roomsAt, waiting } from './core';
import { addDays, dayOf } from './dates';
import { liftDistrict, pull } from './market';
import { addCard } from './sim';
import { METHOD_READY, methodOf } from './grow';
import { hereAlready, moreRoom, openSite, roomAdvice, roomBlock, roomPrice, siteAdvice, siteBlock, siteCost } from './sites';

// ---------------- the road ----------------
export interface Step { id: string; name: string; done: boolean; how: string; go: 'place' | 'team' | 'people' | 'brand' | 'new' | 'method' }
export function road(w: World): Step[] {
  const n = branches(w).length, has = (r: string) => w.staff.some((s) => s.role === r);
  return [
    { id: 'own', name: 'Your own first branch', done: n > 0, how: 'Rent your own room', go: 'place' },
    { id: 'full', name: 'Fill it', done: branches(w).some((at) => usedShare(w, at) >= 0.5), how: 'Use half of the free hours in your room', go: 'people' },
    { id: 'boss', name: 'A manager runs it', done: branches(w).some((at) => !!managerOf(w, at)), how: 'Hire a branch manager', go: 'team' },
    ...(w.real ? [{ id: 'method', name: 'A written method', done: methodOf(w) >= METHOD_READY, how: 'Write down how you teach', go: 'method' as const }] : []),
    { id: 'heads', name: 'Marketing and HR directors', done: has('marketing') && has('hr'), how: has('marketing') ? 'Hire an HR director' : 'Hire a marketing director', go: 'team' },
    { id: 'brand', name: 'One brand name', done: !!w.brand, how: 'Choose a name', go: 'brand' },
    ...[2, 3, 5, 10].map((k) => ({ id: `n${k}`, name: `${k} branches`, done: n >= k, how: `Open ${k - n} more`, go: 'new' as const })),
  ];
}
export const nextStep = (w: World) => road(w).find((s) => !s.done);

// ---------------- the brand ----------------
export const setBrand = (w0: World, name: string): World => { const n = name.trim().slice(0, 30); if (!n) return w0; const w = clone(w0), was = w.brand; w.brand = { name: n, on: was?.on ?? w.date }; if (was?.name !== n) log(w, 'market', `Your brand is ${n}`, { detail: 'The same name goes over every door.', major: true }); return w; };
const lively = (w: World) => allSites(w).filter((at) => openGroups(w).some((g) => g.place === 'room' && g.at === at));
/** One name on several doors: every place makes the others better known. */
export function brandMonth(w: World) { const l = lively(w); if (w.brand && l.length > 1) for (const at of l) liftDistrict(w, siteOf(w, at).base, Math.min(2, l.length * 0.5)); }

// ---------------- the agency ----------------
export interface Pick { d: string; near: number; a: Advice; score: number }
/** Where a new branch makes most sense: people you have, people who look for lessons, and the rent. */
export function bestPlaces(w: World): Pick[] {
  const rank = { good: 2, mid: 1, bad: 0 }, bases = allSites(w).map((at) => siteOf(w, at).base);
  return DISTRICTS.filter((d) => !hereAlready(w, d.id)).map(({ id: d }) => {
    const near = [...activeStudents(w), ...waiting(w)].filter((s) => steps(s.district, d) < Math.min(...bases.map((b) => steps(s.district, b)))).length, a = siteAdvice(w, 'own', d);
    return { d, near, a, score: rank[a.tone] + near * 0.08 + pull(w, d) * dist(w, d, 'density') - dist(w, d, 'rent') * 0.6 };
  }).sort((a, b) => b.score - a.score);
}
export const agencyBlock = (w: World) => (!isRegistered(w) ? 'Register in Money first' : w.agency ? 'They work for you already' : cash(w) < num(w, 'office.agency') ? 'Not enough cash' : undefined);
export function agencyAdvice(w: World): Advice {
  const fee = num(w, 'office.agency'), net = monthlyPicture(w).net, n = activeStudents(w).length, nums: Advice['nums'] = [['A month', money(fee)], ['You keep now', money(net)], ['Costs', `${Math.ceil(fee / Math.max(1, w.business.price))} students`]];
  const lines = ['They study every district and tell you where to open next, and when to wait.', 'People already know your name a little when you open where they say.', 'They bring no students by themselves.'];
  if (!branches(w).length || n < 25) return { tone: 'bad', word: 'Too early', nums, key: branches(w).length ? 'Useful from about 25 students.' : 'Rent your own room first.', lines };
  if (net < fee * 2) return { tone: 'bad', word: 'Too expensive now', nums, key: 'It would take half of what you keep, or more.', lines };
  return net > fee * 4 ? { tone: 'good', word: 'Good idea if you want to grow', nums, key: 'Stop it when you stop opening branches.', lines } : { tone: 'mid', word: 'Only if you open soon', nums, lines };
}
export function hireAgency(w0: World): { world: World; result: Result } {
  const w = clone(w0); if (agencyBlock(w)) return { world: w0, result: { title: 'Not possible now', text: '', causes: [] } };
  post(w, 'office', -num(w, 'office.agency'), 'Consulting agency'); w.agency = { from: w.date }; log(w, 'market', 'An agency studies the market for you', { detail: `${money(num(w, 'office.agency'))} a month.`, major: true });
  return { world: w, result: { title: 'They start today', text: 'The first report comes in two weeks, then one every month.', causes: [], tone: 'good' } };
}
const stop = (w: World) => { delete w.agency; log(w, 'market', 'You stopped working with the agency'); };
export const stopAgency = (w0: World): World => { const w = clone(w0); stop(w); return w; };
export function agencyDay(w: World) {
  if (!w.agency || w.inbox.some((c) => c.def === 'agency')) return;
  if (w.date === addDays(w.agency.from, 14) || (dayOf(w.date) === 5 && w.date > addDays(w.agency.from, 30))) addCard(w, 'agency');
}
/** What they would do in your place this month. */
export function counsel(w: World): { text: string; open?: Pick; /** One more room here. */ room?: { at?: number }; /** What has to come first. */ first?: Step } {
  // a missing name is worth a reminder, but it is no reason to wait
  const step = road(w).find((s) => !s.done && s.go !== 'brand'), top = bestPlaces(w)[0]; if (!top) return { text: 'You are in every district. Make each branch better.' };
  if (step && step.go !== 'new') return { text: `Too early for a new branch. First, ${step.how.charAt(0).toLowerCase()}${step.how.slice(1)}.`, first: step };
  const all = branches(w).map((at) => ({ at, u: usedShare(w, at), name: districtName(siteOf(w, at).base) })).sort((a, b) => a.u - b.u), low = all[0], tight = all.find((x) => x.u >= 0.7 && roomsAt(w, x.at) < 3);
  if (low && low.u < 0.6) return { text: `Fill ${low.name} before you open more.` };
  if (tight) return roomAdvice(w, tight.at).tone === 'good' ? { text: `Rent one more room in ${tight.name}. It is cheaper than a new branch.`, room: { at: tight.at } } : { text: `${tight.name} is nearly full. Find more people, then rent one more room there.` };
  const cost = siteCost(w, 'own', top.d); if (cash(w) < cost * 2) return { text: `Save ${money(cost * 2)} first. A new branch needs months to fill.` };
  return top.a.tone === 'bad' ? { text: `Wait. ${top.a.key ?? ''}`.trim() } : { text: `Open in ${districtName(top.d)} next.`, open: top };
}
/** People there have heard of you before the door opens. */
const PREPARED = 8;
export const CHAIN_CARDS: Record<string, { view(w: World, c: Card): CardView; resolve(w: World, c: Card, id: string): Result }> = {
  agency: {
    view(w) {
      const k = counsel(w), t = k.open ?? bestPlaces(w)[0], no = k.open && siteBlock(w, 'own', k.open.d);
      return { dept: 'market', title: 'The agency’s report', body: k.text, ...(t && !k.room && { stats: [[k.open ? 'Best district' : 'Best district, for later', districtName(t.d)], ['Your people nearby', String(t.near)], ['Rent a month', money(ownRent(w, t.d))]] as [string, string][] }), choices: [
        ...(k.open ? [{ id: `open:${k.open.d}`, label: `Open in ${districtName(k.open.d)}`, hint: `Costs ${money(siteCost(w, 'own', k.open.d))}`, ...(no ? { locked: no } : k.open.a.tone === 'good' && { best: 'the figures fit' }) }] : []),
        ...(k.room ? [{ id: `room:${k.room.at ?? 0}`, label: 'Rent the room', hint: `Costs ${money(roomPrice(w, k.room.at).today)}`, ...(roomBlock(w, k.room.at) ? { locked: roomBlock(w, k.room.at) } : { best: 'you have people for it' }) }] : []),
        ...(k.first ? [{ id: 'first', label: k.first.how, hint: 'Opens the right page', go: { place: 'city', team: 'team', people: 'people', brand: 'growth', new: 'growth', method: 'growth' }[k.first.go] }] : []),
        ...(!w.brand ? [{ id: 'name', label: 'Choose a brand name', hint: 'One name for all your branches', go: 'growth' }] : []),
        { id: 'ok', label: k.open || k.room ? 'Not this month' : 'OK' }, { id: 'stop', label: 'End the contract', hint: `Saves ${money(num(w, 'office.agency'))} a month` }] };
    },
    resolve(w, _c, id) {
      if (id === 'stop') { stop(w); return { title: 'The contract ends', text: 'The last report stays with you.', causes: [] }; }
      if (id.startsWith('room:')) { moreRoom(w, Number(id.slice(5)) || undefined); return { title: 'One more room', text: 'New groups can start this week.', causes: [], tone: 'good' }; }
      if (!id.startsWith('open:')) return { title: '', text: '', causes: [] };
      const d = id.slice(5), r = openSite(w, 'own', d), done = r.world.sites?.find((x) => x.base === d); if (!done) return r.result;
      Object.assign(w, r.world); liftDistrict(w, d, PREPARED); return { ...r.result, text: `${r.result.text} People there have heard of you already.` };
    },
  },
};
