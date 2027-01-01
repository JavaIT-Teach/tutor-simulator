/** More than one place to teach. The first place lives in `business`; every other one is a Site with its own district, room and rent. */
import type { Card, CardView, Lease, Result, World } from './types';
import { DISTRICTS, activeStudents, crewCost, managerOf, canTeach, cash, clone, districtName, groupMax, isRegistered, isTrader, log, membersOf, money, monthlyPicture, newId, num, openGroups, ownRent, post, inOffice, week, roomBusy, roomsAt, clashes, usedShare, allSites, roomCostPerMonth, siteOf, sitesOf, steps, waiting, type SpaceId, ownSetup } from './core';
import { groupMoney, type Advice } from './advice';
import { addDays } from './dates';
import { setGroupPlace } from './places';
import { goodbye } from './staff';
import { addCard } from './sim';
import { partingCost } from './office';
import { METHOD_READY, methodOf } from './grow';

/** What you must have before you can open one more place. */
export const siteNeeds = (w: World) => ({ student: activeStudents(w).length > 0, assistant: w.staff.some((s) => s.role === 'assistant') });
/** What you pay on the day you open. */
export const siteCost = (w: World, space: SpaceId, d: string) => (space === 'own' ? ownRent(w, d) * 2 + ownSetup(w) : 0);
export const hereAlready = (w: World, d: string) => w.business.base === d || sitesOf(w).some((x) => x.base === d);
export function siteBlock(w: World, space: SpaceId, d: string): string | undefined {
  if (!canTeach(w)) return 'Your contract does not allow it yet';
  if (!isRegistered(w)) return 'Register in Money first';
  const has = siteNeeds(w);
  if (!has.student) return 'You need a student first';
  if (!has.assistant) return 'You need an account rep first';
  if (!DISTRICTS.some((x) => x.id === d) || hereAlready(w, d)) return 'You teach here already';
  if (space === 'classroom' || space === 'home') return 'Only for your first place';
  if (space === 'own' && !isTrader(w)) return 'Become a sole trader first';
  if (cash(w) < siteCost(w, space, d)) return 'Not enough cash';
  return undefined;
}
export function openSite(w0: World, space: SpaceId, d: string): { world: World; result: Result } {
  const no = siteBlock(w0, space, d); if (no) return { world: w0, result: { title: 'Not possible now', text: `${no}.`, causes: [] } };
  const w = clone(w0), rent = ownRent(w, d), name = districtName(d); delete w.small; const paid = siteCost(w, space, d);
  if (space === 'own') { post(w, 'room', -rent, `Deposit, ${name}`); post(w, 'room', -rent, `First month, ${name}`); post(w, 'setup', -(paid - rent * 2), `Desks, board and lamps, ${name}`); }
  (w.sites ??= []).push({ id: newId(w), base: d, space, openedOn: w.date, ...(space === 'own' && { lease: { monthly: rent, deposit: rent, until: addDays(w.date, 182) } }) });
  log(w, 'space', `You opened a place in ${name}`, { detail: paid ? `It cost ${money(paid)} to open.` : 'You pay for each lesson there.', major: true, tone: 'good' });
  return { world: w, result: { title: `${name} is open`, text: w.leave?.place === false ? 'Open a group there in People.' : 'It needs its own account rep. They bring groups there when it pays.', causes: [], tone: 'good' } };
}
/** The deposit comes back only at the end of the lease. */
export function endLease(w: World, x: Lease, name: string) {
  if (x.until <= w.date) post(w, 'room', x.deposit, 'Deposit returned');
  else log(w, 'space', `You left ${name} early`, { detail: `The owner kept the deposit of ${money(x.deposit)}.`, major: true, tone: 'bad' });
}
/** Its groups go to your first place if there is room, and online if not. */
export function shutSite(w: World, id: number) {
  const x = sitesOf(w).find((k) => k.id === id); if (!x) return;
  for (const g of openGroups(w).filter((k) => k.at === id)) {
    const fits = membersOf(w, g.id).length <= groupMax(w, 'room') && !roomBusy(w, { ...g, slot: g.slot ?? 0 }, undefined, g.id);
    if (g.roomOwed) { post(w, 'room', -g.roomOwed, 'Room hire'); g.roomOwed = 0; }
    setGroupPlace(w, g, fits ? 'room' : 'online');
  }
  if (x.lease) endLease(w, x.lease, districtName(x.base));
  for (const k of w.staff) if (k.role === 'assistant' && k.at === id) delete k.at;
  // the manager takes over your first branch if nobody looks after it, or leaves
  const boss = w.staff.find((k) => k.role === 'manager' && k.at === id);
  if (boss) { if (w.business.space === 'own' && !managerOf(w)) delete boss.at; else goodbye(w, boss, `${boss.name} left with the branch`, [{ label: 'You closed their branch' }], partingCost(w, boss)); }
  w.sites = sitesOf(w).filter((k) => k.id !== id);
  log(w, 'space', `You closed your place in ${districtName(x.base)}`, { major: true });
}
export const closeSite = (w0: World, id: number) => { const w = clone(w0); shutSite(w, id); return w; };

// ---------------- more rooms ----------------
export const MOST_ROOMS = 6;
const oneMore = (w: World, at?: number) => Math.round(ownRent(w, siteOf(w, at).base) * num(w, 'space.moreRoom') / 100 / 10_000) * 10_000;
export const roomPrice = (w: World, at?: number) => ({ month: oneMore(w, at), today: oneMore(w, at) * 2 + ownSetup(w) });
export const roomBlock = (w: World, at?: number) => (siteOf(w, at).space !== 'own' || !siteOf(w, at).lease ? 'Only in a place you rent yourself' : roomsAt(w, at) >= MOST_ROOMS ? 'The building has no more rooms' : cash(w) < roomPrice(w, at).today ? 'Not enough cash' : undefined);
export function moreRoom(w: World, at?: number) {
  if (roomBlock(w, at)) return; const p = roomPrice(w, at), x = at ? sitesOf(w).find((k) => k.id === at)! : w.business, name = districtName(x.base);
  post(w, 'room', -p.month, `Deposit for one more room, ${name}`); post(w, 'room', -p.month, `First month of one more room, ${name}`); post(w, 'setup', -ownSetup(w), `Desks, board and lamps, ${name}`);
  x.rooms = roomsAt(w, at) + 1; x.lease!.monthly += p.month; x.lease!.deposit += p.month; log(w, 'space', `${name} has ${x.rooms} rooms now`, { major: true, tone: 'good' });
}
export const addRoom = (w0: World, at?: number): World => { const w = clone(w0); moreRoom(w, at); return w; };
/** Give one room back. Its deposit is lost before the end of the lease. */
export const dropRoom = (w0: World, at?: number): World => {
  const w = clone(w0), x = at ? sitesOf(w).find((k) => k.id === at)! : w.business, n = roomsAt(w, at); if (!x.lease || n < 2 || x.space !== 'own') return w0;
  const part = Math.round(x.lease.deposit / n), rent = Math.round(x.lease.monthly / n); if (x.lease.until <= w.date) post(w, 'room', part, 'Deposit returned');
  x.lease.deposit -= part; x.lease.monthly -= rent; x.rooms = n - 1; log(w, 'space', `You gave back one room in ${districtName(x.base)}`, { major: true }); clashCards(w); return w;
};
export function roomAdvice(w: World, at?: number): Advice {
  const p = roomPrice(w, at), need = Math.max(1, Math.ceil(p.month / Math.max(1, w.business.price))), used = usedShare(w, at), full = Math.min(100, Math.round(used * 100)), wait = waiting(w).length, no = clashes(w, at).length, nums: Advice['nums'] = [['Today', money(p.today)], ['A month', money(p.month)], ['Needs', `${need} ${need === 1 ? 'student' : 'students'}`]];
  const lines = [`Your rooms there are ${full}% full.`, `${wait} wait for a group.`, 'You pay the rent even when it is empty.'];
  if (cash(w) - p.today < p.month * 2) return { tone: 'bad', word: 'Too risky', nums, key: 'Too little cash would be left.', lines };
  const hands = inOffice(w, 'hr') || week(w).rest >= num(w, 'time.restNeed') || w.staff.some((s) => s.role === 'teacher' && openGroups(w).filter((g) => g.teacher === s.id).length < 5);
  if (!no && used >= 0.7 && !hands) return { tone: 'mid', word: 'Hire a teacher first', nums, key: 'Nobody has time to teach in it.', lines };
  if (no || (used >= 0.7 && wait >= need / 2)) return { tone: 'good', word: 'Good idea', nums, key: no ? `${no} ${no === 1 ? 'group has' : 'groups have'} no room.` : `It is ${full}% full and ${wait} people wait.`, lines };
  return used >= 0.7 ? { tone: 'mid', word: 'Soon', nums, key: 'Find more people first.', lines } : { tone: 'bad', word: 'Not yet', nums, key: `You use ${full}% of what you have.`, lines };
}
/** Two groups cannot sit in one room. You decide what happens. */
export function clashCards(w: World) { for (const at of allSites(w)) if (clashes(w, at).length && !w.inbox.some((c) => c.def === 'clash')) addCard(w, 'clash', at ? { at } : {}); }
export const SITE_CARDS: Record<string, { view(w: World, c: Card): CardView; resolve(w: World, c: Card, id: string): Result }> = {
  clash: {
    view(w, c) {
      const at = c.ctx.at ? Number(c.ctx.at) : undefined, n = clashes(w, at).length, own = siteOf(w, at).space === 'own', no = roomBlock(w, at), p = roomPrice(w, at);
      return { dept: 'space', title: n ? 'Two groups, one room' : 'The room is free again', body: n ? `In ${districtName(siteOf(w, at).base)}, ${n} ${n === 1 ? 'group has' : 'groups have'} no room, because another group is in it.` : 'Nothing to decide.', choices: n ? [
        ...(own ? [{ id: 'room', label: 'Rent one more room', hint: `Costs ${money(p.today)} today, ${money(p.month)} a month`, ...(no ? { locked: no } : { best: 'nobody has to move' }) }] : []),
        { id: 'online', label: `Move ${n === 1 ? 'the smaller group' : 'the smaller groups'} online`, hint: 'Those who want a room will be unhappy' }] : [{ id: 'ok', label: 'Carry on' }] };
    },
    resolve(w, c, id) {
      const at = c.ctx.at ? Number(c.ctx.at) : undefined;
      if (id === 'room') { moreRoom(w, at); const left = clashes(w, at).length; if (left) clashCards(w); return { title: 'One more room', text: left ? `${left} ${left === 1 ? 'group still has' : 'groups still have'} no room.` : 'Everybody has a place.', causes: [], tone: 'good' }; }
      if (id === 'online') { for (const g of clashes(w, at)) setGroupPlace(w, g, 'online'); return { title: 'Moved online', text: 'You send everyone the link.', causes: [] }; }
      return { title: '', text: '', causes: [] };
    },
  },
};

/** What one place brings in a month, before tax. */
export function siteMoney(w: World, at?: number) {
  const groups = openGroups(w).filter((g) => g.place === 'room' && g.at === at), x = siteOf(w, at);
  return { groups: groups.length, students: groups.reduce((n, g) => n + membersOf(w, g.id).length, 0), left: groups.reduce((n, g) => n + groupMoney(w, g).left, 0) - (x.lease?.monthly ?? 0) - crewCost(w, at) - (managerOf(w, at)?.wage ?? 0) };
}
/** Is one more place a good idea? */
export function siteAdvice(w: World, space: SpaceId, d: string): Advice {
  const fixed = space === 'own', rent = fixed ? ownRent(w, d) : roomCostPerMonth(w, space, d), today = siteCost(w, space, d), need = Math.max(1, Math.ceil(rent / Math.max(1, w.business.price)));
  const bases = [w.business.base, ...sitesOf(w).map((x) => x.base)], nearer = (s: { district: string }) => steps(s.district, d) < Math.min(...bases.map((b) => steps(s.district, b)));
  const wait = waiting(w), near = [...activeStudents(w), ...wait].filter(nearer).length, used = usedShare(w), full = w.business.space === 'own' && used >= 0.7;
  const nums: Advice['nums'] = [['Today', money(today)], ['A month', money(rent)], ['Needs', `${need} ${need === 1 ? 'student' : 'students'}`]];
  const lines = [`${near} of your people live nearer to it. ${wait.length} wait for a group.`, fixed ? 'You pay the rent even when it is empty.' : 'You pay only for the lessons you give there.'];
  if (fixed && w.real && w.business.space === 'own' && methodOf(w) < METHOD_READY) return { tone: 'bad', word: 'Write your method first', nums, key: 'Nobody else knows how you teach.', lines: ['Without it, a second branch teaches in its own way and people leave.', ...lines] };
  if (fixed && w.real && w.business.space === 'own' && !managerOf(w)) return { tone: 'mid', word: 'Hire a manager first', nums, key: 'Your first branch still needs you every day.', lines };
  if (fixed && cash(w) - today < Math.max(rent, rent - monthlyPicture(w).net) * 2) return { tone: 'bad', word: 'Too risky', nums, key: 'Too little cash would be left.', lines };
  if (!fixed) return near + wait.length ? { tone: 'good', word: 'Little risk', nums, key: `${near} of your people live nearer to it.`, lines } : { tone: 'mid', word: 'Not needed yet', nums, key: 'Nobody lives nearer to it yet.', lines };
  if (wait.length >= need || (full && wait.length > 0)) return { tone: 'good', word: 'Good idea', nums, key: `${wait.length} people wait for a group.`, lines };
  if (w.business.space === 'own' && used < 0.5) return { tone: 'bad', word: 'Not yet', nums, key: 'Your first room is still half empty.', lines };
  return near >= need ? { tone: 'mid', word: 'Could work', nums, key: `${near} of your people live nearer to it.`, lines } : { tone: 'bad', word: 'Not yet', nums, key: 'Too few people for it yet.', lines };
}
