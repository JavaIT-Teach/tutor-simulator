/** More than one place to teach. The first place lives in `business`; every other one is a Site with its own district, room and rent. */
import type { Lease, Result, World } from './types';
import { DISTRICTS, activeStudents, canTeach, cash, clone, districtName, groupMax, isRegistered, log, membersOf, money, monthlyPicture, newId, num, openGroups, ownRent, post, roomCostPerMonth, siteOf, sitesOf, slotsIn, spotTaken, steps, waiting, type SpaceId } from './core';
import { groupMoney, type Advice } from './advice';
import { addDays } from './dates';
import { setGroupPlace } from './places';

/** What you must have before you can open one more place. */
export const siteNeeds = (w: World) => ({ student: activeStudents(w).length > 0, assistant: w.staff.some((s) => s.role === 'assistant') });
/** What you pay on the day you open. */
export const siteCost = (w: World, space: SpaceId, d: string) => (space === 'own' ? ownRent(w, d) * 2 + num(w, 'space.ownSetup') : 0);
export const hereAlready = (w: World, d: string) => w.business.base === d || sitesOf(w).some((x) => x.base === d);
export function siteBlock(w: World, space: SpaceId, d: string): string | undefined {
  if (!canTeach(w)) return 'Your contract does not allow it yet';
  if (!isRegistered(w)) return 'Register in Money first';
  const has = siteNeeds(w);
  if (!has.student) return 'You need a student first';
  if (!has.assistant) return 'You need an assistant first';
  if (!DISTRICTS.some((x) => x.id === d) || hereAlready(w, d)) return 'You teach here already';
  if (space === 'classroom') return 'Only for your first place';
  if (cash(w) < siteCost(w, space, d)) return 'Not enough cash';
  return undefined;
}
export function openSite(w0: World, space: SpaceId, d: string): { world: World; result: Result } {
  const no = siteBlock(w0, space, d); if (no) return { world: w0, result: { title: 'Not possible now', text: `${no}.`, causes: [] } };
  const w = clone(w0), rent = ownRent(w, d), name = districtName(d), paid = siteCost(w, space, d);
  if (space === 'own') { post(w, 'room', -rent, `Deposit, ${name}`); post(w, 'room', -rent, `First month, ${name}`); post(w, 'setup', -(paid - rent * 2), `Desks, board and lamps, ${name}`); }
  (w.sites ??= []).push({ id: newId(w), base: d, space, openedOn: w.date, ...(space === 'own' && { lease: { monthly: rent, deposit: rent, until: addDays(w.date, 182) } }) });
  log(w, 'space', `You opened a place in ${name}`, { detail: paid ? `It cost ${money(paid)} to open.` : 'You pay for each lesson there.', major: true, tone: 'good' });
  return { world: w, result: { title: `${name} is open`, text: w.leave?.place === false ? 'Open a group there in People.' : 'Your assistant will bring groups there when it pays.', causes: [], tone: 'good' } };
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
    const fits = membersOf(w, g.id).length <= groupMax(w, 'room') && spotTaken(w, { ...g, slot: g.slot ?? 0 }, undefined, 'room') !== 'room';
    if (g.roomOwed) { post(w, 'room', -g.roomOwed, 'Room hire'); g.roomOwed = 0; }
    setGroupPlace(w, g, fits ? 'room' : 'online');
  }
  if (x.lease) endLease(w, x.lease, districtName(x.base));
  w.sites = sitesOf(w).filter((k) => k.id !== id);
  log(w, 'space', `You closed your place in ${districtName(x.base)}`, { major: true });
}
export const closeSite = (w0: World, id: number) => { const w = clone(w0); shutSite(w, id); return w; };

/** What one place brings in a month, before tax. */
export function siteMoney(w: World, at?: number) {
  const groups = openGroups(w).filter((g) => g.place === 'room' && g.at === at), x = siteOf(w, at);
  return { groups: groups.length, students: groups.reduce((n, g) => n + membersOf(w, g.id).length, 0), left: groups.reduce((n, g) => n + groupMoney(w, g).left, 0) - (x.lease?.monthly ?? 0) };
}
/** Is one more place a good idea? */
export function siteAdvice(w: World, space: SpaceId, d: string): Advice {
  const fixed = space === 'own', rent = fixed ? ownRent(w, d) : roomCostPerMonth(w, space, d), today = siteCost(w, space, d), need = Math.max(1, Math.ceil(rent / Math.max(1, w.business.price)));
  const bases = [w.business.base, ...sitesOf(w).map((x) => x.base)], nearer = (s: { district: string }) => steps(s.district, d) < Math.min(...bases.map((b) => steps(s.district, b)));
  const wait = waiting(w), near = [...activeStudents(w), ...wait].filter(nearer).length, used = openGroups(w).filter((g) => g.place === 'room' && !g.at).length / (slotsIn(w) * 6), full = w.business.space === 'own' && used >= 0.7;
  const nums: Advice['nums'] = [['Today', money(today)], ['A month', money(rent)], ['Needs', `${need} ${need === 1 ? 'student' : 'students'}`]];
  const lines = [`${near} of your people live nearer to it. ${wait.length} wait for a group.`, fixed ? 'You pay the rent even when it is empty.' : 'You pay only for the lessons you give there.'];
  if (fixed && cash(w) - today < Math.max(rent, rent - monthlyPicture(w).net) * 2) return { tone: 'bad', word: 'Too risky', nums, key: 'Too little cash would be left.', lines };
  if (!fixed) return near + wait.length ? { tone: 'good', word: 'Little risk', nums, key: `${near} of your people live nearer to it.`, lines } : { tone: 'mid', word: 'Not needed yet', nums, key: 'Nobody lives nearer to it yet.', lines };
  if (wait.length >= need || (full && wait.length > 0)) return { tone: 'good', word: 'Good idea', nums, key: `${wait.length} people wait for a group.`, lines };
  if (w.business.space === 'own' && used < 0.5) return { tone: 'bad', word: 'Not yet', nums, key: 'Your first room is still half empty.', lines };
  return near >= need ? { tone: 'mid', word: 'Could work', nums, key: `${near} of your people live nearer to it.`, lines } : { tone: 'bad', word: 'Not yet', nums, key: 'Too few people for it yet.', lines };
}
