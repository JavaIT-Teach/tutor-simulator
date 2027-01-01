/**
 * The account rep looks after the groups: who sits where, online or in a room, and who teaches.
 * The owner's rules: a small group is online, from `rule.room` students it gets a room, and from `rule.teacher` a hired teacher takes it over.
 * Nothing is done that would make a group lose money, and people are always asked before they move.
 */
import type { Cause, Group, Staff, Student, World } from './types';
import { groupMoney } from './advice';
import { handled, mayPlace, queuePlans } from './auto';
import { PARTS, still, addToFactor, allSites, districtName, farFrom, roomWord, siteOf, sitesOf, canTakeGroup, canTeach, freeSpot, groupMax, groupName, isRegistered, log, membersOf, num, openGroups, roomBusy, teachers, waiting, week } from './core';
import { daysBetween } from './dates';
import { roll } from './effects';
import { gather, mergeLocked, mergeTargets, moveAll, movePerson, placeOdds, placesFor, setGroupPlace, type NewGroup, type Place } from './places';
import { repFor } from './sales';
import { addCard, joinGroup } from './sim';

const first = (x: Staff) => x.name.split(' ')[0]!;
const since = (w: World, d?: string) => (d ? daysBetween(d, w.date) : 999);
const lately = (w: World, s: Student) => since(w, s.movedAsk) < 30;
export const roomFrom = (w: World) => num(w, 'rule.room');
export const teacherFrom = (w: World) => num(w, 'rule.teacher');
const roomMax = (w: World) => Math.max(...allSites(w).map((at) => groupMax(w, 'room', at)));
/** The place a group of this size should have. A room you rent by the month is paid anyway, so nobody is sent home from it. */
export function rightPlace(w: World, n: number, now?: 'room' | 'online', at?: number): 'room' | 'online' {
  if (n < roomFrom(w)) return now === 'room' && ['own', 'home'].includes(siteOf(w, at).space) ? 'room' : 'online';
  return n <= (now === 'room' ? groupMax(w, 'room', at) : roomMax(w)) ? 'room' : 'online';
}
/** Do you still have the energy to teach one more group yourself? */
const iCan = (w: World) => week(w).rest - w.setup.lessonsPerWeek * w.setup.lessonMinutes / 60 - num(w, 'time.prepPerGroup') >= num(w, 'time.restNeed') - 5;
const pays = (w: World, g: Group, o: Partial<Pick<Group, 'place' | 'teacher' | 'at'>>) => groupMoney(w, { id: g.id, place: g.place, at: g.at, teacher: g.teacher, ...o }).left > 0;
/** What a trip across the city is worth to them, in sum a month for each step. */
const TRIP = 40_000;
const worth = (w: World, g: Pick<Group, 'teacher'> & { id?: number }, who: Student[], more: Student[], at?: number) => groupMoney(w, { id: g.id, teacher: g.teacher, place: 'room', at }, more).left - TRIP * who.reduce((n, s) => n + farFrom(w, s, at), 0);
/** The best of your places for this group: free then, big enough, and it pays. */
function roomFor(w: World, g: Group, more: Student[] = []): { at?: number; v: number } | undefined {
  const who = [...membersOf(w, g.id), ...more], spot = { ...g, slot: g.slot ?? 0 };
  return allSites(w).filter((at) => who.length <= groupMax(w, 'room', at) && ((g.place === 'room' && g.at === at) || !roomBusy(w, spot, at, g.id)) && groupMoney(w, { id: g.id, place: 'room', teacher: g.teacher, at }, more).left > 0).map((at) => ({ at, v: worth(w, g, who, more, at) })).sort((a, b) => b.v - a.v)[0];
}
/** Groups go where the room is cheaper or closer, once you have more than one place. */
function relocate(w: World, by: string) {
  if (sitesOf(w).length) for (const g of openGroups(w)) {
    const m = membersOf(w, g.id); if (g.place !== 'room' || g.teacher === -1 || !m.length || since(w, g.movedOn) < 28) continue;
    const to = roomFor(w, g); if (!to || to.at === g.at || to.v - worth(w, g, m, [], g.at) < 300_000) continue;
    setGroupPlace(w, g, 'room', by, to.at); handled(w, 'room', false, `${groupName(w, g)}: now in ${districtName(siteOf(w, to.at).base)}`);
  }
}
const suits = (s: Student, m: Student[]) => m.every((x) => Math.abs(x.level - s.level) <= 1);

/** Offer someone from the waiting list a free chair in a running group. */
export function offerSeat(w: World, s: Student, causes: Cause[] = []): boolean {
  const x = mayPlace(w) && !lately(w, s) ? repFor(w, s) : undefined; if (!x) return false;
  const p = placesFor(w, s).find((k) => k.gid && k.part === s.part && (k.place === 'room' || s.onlineOk || !!w.groups.find((g) => g.id === k.gid)?.start) && suits(s, membersOf(w, k.gid)) && k.fit >= 10); if (!p) return false;
  const odds = placeOdds(w, s, p.part, p.place, p.at, w.groups.find((g) => g.id === p.gid));
  if (odds) { const r = roll(w, 0.8, odds); if (!r.ok) { s.movedAsk = w.date; log(w, 'students', `${s.name} waits for another group`, { detail: `${first(x)} offered a place, and they said no.`, causes: r.causes }); return false; } causes = [...causes, ...r.causes]; }
  joinGroup(w, s, p.gid!, [...causes, { label: `${first(x)} chose the group: ${p.why || 'it had a free place'}` }]);
  handled(w, 'place'); return true;
}

function give(w: World, g: Group, teacher: number | undefined, by: string) {
  const t = teachers(w).find((x) => x.id === teacher), was = g.teacher;
  if (teacher) g.teacher = teacher; else delete g.teacher;
  if (was !== -1) for (const s of membersOf(w, g.id)) addToFactor(s, 'A new teacher', -2);
  const text = `${groupName(w, g)}: ${t ? `now with ${first(t)}` : 'now with you'}`;
  log(w, 'team', text, { detail: `${by} arranged it. ${membersOf(w, g.id).length} students.` }); handled(w, 'teacher', false, text);
}
/** The teacher with the fewest groups who is free then, if the group can carry the pay. */
const helper = (w: World, g: Group) => teachers(w).map((t) => ({ t, n: openGroups(w).filter((x) => x.teacher === t.id).length })).filter(({ t, n }) => n < 5 && t.id !== g.teacher && canTakeGroup(w, g.id, t.id) && pays(w, g, { teacher: t.id })).sort((a, b) => a.n - b.n)[0]?.t;

function settle(w: World, by: string) {
  for (const g of openGroups(w)) {
    const m = membersOf(w, g.id), n = m.length; if (!n) continue;
    // somebody has to teach it
    if (g.teacher === -1) { if (canTakeGroup(w, g.id) && iCan(w)) give(w, g, undefined, by); else { const t = helper(w, g); if (t) give(w, g, t.id, by); } }
    const to = rightPlace(w, n, g.place, g.at), room = to === 'room' && g.place !== 'room' ? roomFor(w, g) : undefined;
    // an online start keeps its own promise, see early.ts
    if (!g.start && to !== g.place && since(w, g.movedOn) >= 28 && (to === 'online' || room)) {
      setGroupPlace(w, g, to, by, room?.at); handled(w, to, false, `${groupName(w, g)}: ${to === 'room' ? `now ${roomWord(w, g.at).replace('In', 'in')}` : 'now online'}, ${n} ${n === 1 ? 'student' : 'students'}`);
    }
    if (!g.teacher && n >= teacherFrom(w)) { const t = helper(w, g); if (t) give(w, g, t.id, by); }
    // a hired teacher who costs more than the group brings: you take it back, if you can
    else if (g.teacher && g.teacher > 0 && !pays(w, g, {}) && canTakeGroup(w, g.id) && iCan(w)) give(w, g, undefined, by);
  }
  // you cannot teach more than your week holds: the biggest groups go to a teacher sooner
  for (const g of openGroups(w).filter((x) => !x.teacher).sort((a, b) => membersOf(w, b.id).length - membersOf(w, a.id).length)) { if (week(w).rest >= num(w, 'time.restNeed') - 5) break; const t = helper(w, g); if (t) give(w, g, t.id, by); }
}
/** People who wait and could share a lesson: the same time, and levels next to each other. */
function crowds(w: World): Student[][] {
  const out: Student[][] = [], all = waiting(w).filter((s) => !lately(w, s) && !w.inbox.some((c) => c.ctx.sid === s.id));
  for (const part of PARTS) for (const l of [[1], [2], [3], [1, 2], [2, 3]]) out.push(all.filter((s) => s.part === part && l.includes(s.level)));
  return out.filter((x) => x.length).sort((a, b) => b.length - a.length);
}
/** A small online group and the people who want a room can fill a room together. */
function fillRoom(w: World, by: string): boolean {
  for (const g of openGroups(w)) {
    const m = membersOf(w, g.id), max = roomMax(w); if (g.place !== 'online' || g.teacher === -1 || since(w, g.movedOn) < 28 || !m.length) continue;
    const more = waiting(w).filter((s) => !lately(w, s) && s.part === g.part && suits(s, m)).filter((s, _i, l) => suits(s, l)).slice(0, max - m.length), n = m.length + more.length;
    if (!more.length || n > max || rightPlace(w, n) !== 'room') continue;
    const to = roomFor(w, g, more); if (!to) continue;
    setGroupPlace(w, g, 'room', by, to.at); handled(w, 'room', false, `${groupName(w, g)}: now ${roomWord(w, g.at).replace('In', 'in')}, with ${more.length} more`); if (g.closedOn) return true;
    for (const s of more) { joinGroup(w, s, g.id, [{ label: `${by} filled a room` }]); handled(w, 'place'); }
    return true;
  }
  return false;
}
/** The most useful group the waiting list can fill, and who would teach it. */
const bestNew = (w: World) => still(w, () => findNew(w));
function findNew(w: World): { g: NewGroup; ids: number[]; tired: boolean } | undefined {
  const found: { g: NewGroup; ids: number[]; tired: boolean; left: number }[] = [];
  for (const who of crowds(w)) for (const [place, at] of [...allSites(w).map((x) => ['room', x] as const), ['online', undefined] as const]) {
    const l = who.filter((s) => place === 'room' || s.onlineOk || w.real).slice(0, groupMax(w, place, at)), part = who[0]!.part;
    if (!l.length || (place === 'online' && l.length < 2 && since(w, l[0]!.waitingSince) < 21) || rightPlace(w, l.length, place, at) !== place) continue;
    const mine = freeSpot(w, part, undefined, place, at), full = l.length >= teacherFrom(w), can = iCan(w);
    const ts = teachers(w).filter((t) => freeSpot(w, part, t.id, place, at) && openGroups(w).filter((x) => x.teacher === t.id).length < 5);
    for (const t of [...(full || !mine || !can ? ts.map((x) => x.id) : []), ...(mine ? [undefined] : [])]) {
      const left = groupMoney(w, { place, teacher: t, at }, l).left; if (left <= 0) continue;
      found.push({ g: { place, teacher: t, ...(at && { at }), spot: freeSpot(w, part, t, place, at)! }, ids: l.map((s) => s.id), tired: !t && !can, left: left - (place === 'room' ? TRIP * l.reduce((n, s) => n + farFrom(w, s, at), 0) : 0) }); break;
    }
  }
  return found.sort((a, b) => Number(a.tired) - Number(b.tired) || b.ids.length - a.ids.length || b.left - a.left)[0];
}
/** Two small groups that fit together become one. */
function join(w: World): boolean {
  for (const g of openGroups(w).filter((x) => membersOf(w, x.id).length < roomFrom(w)).sort((a, b) => membersOf(w, a.id).length - membersOf(w, b.id).length)) {
    if (membersOf(w, g.id).some((s) => lately(w, s)) || mergeLocked(w, g)) continue;
    const t = mergeTargets(w, g).find((x) => !x.worry.includes('another time of day') && !(x.to.place === 'online' && membersOf(w, g.id).some((s) => !s.onlineOk) && g.place === 'room')); if (!t) continue;
    const n = moveAll(w, g, t.to, 'Your account rep'); handled(w, 'move', false, `${n.yes.length} of ${n.yes.length + n.no.length} moved to ${groupName(w, t.to)}`); return true;
  }
  return false;
}
/** One person who sits with the wrong level or at the wrong time, and would be better off elsewhere. */
function shuffle(w: World) {
  const found = still(w, () => better(w)); if (!found) return;
  const { s, p } = found, ok = movePerson(w, s, p, 'Your account rep'); handled(w, 'move', false, ok ? `${s.name} moved to a better group` : `${s.name} was asked to move, and said no`);
}
function better(w: World): { s: Student; p: Place } | undefined {
  for (const s of w.students) {
    if (s.status !== 'active' || lately(w, s)) continue;
    const g = w.groups.find((x) => x.id === s.groupId), m = g ? membersOf(w, g.id).filter((x) => x.id !== s.id) : []; if (!g) continue;
    if (g.part === s.part && !(m.length && m.every((x) => x.level !== s.level))) continue;
    // leaving must not push the old group below what it needs
    if (m.length && groupMoney(w, g).left > 0 && groupMoney(w, g).left - s.price <= 0) continue;
    const p = placesFor(w, s).find((x) => x.gid && x.part === s.part && (x.place === 'room' || s.onlineOk) && membersOf(w, x.gid).some((k) => k.level === s.level) && x.fit > 40); if (!p) continue;
    return { s, p };
  }
  return undefined;
}

/** Once a week. */
export function arrange(w: World) {
  if (!mayPlace(w) || !canTeach(w) || !isRegistered(w)) return;
  const by = first(w.staff.find((x) => x.role === 'assistant')!);
  for (const s of waiting(w)) if (!w.inbox.some((c) => c.ctx.sid === s.id)) offerSeat(w, s);
  while (fillRoom(w, by));
  for (let i = 0; i < 3; i++) {
    const p = bestNew(w); if (!p) break;
    // your week is full and no teacher is free. With no teacher at all, it is your energy, so you decide. Otherwise somebody new is needed, and HR or a suggestion in Team sees to that
    if (p.tired) { if (!teachers(w).length && since(w, w.seen.queue) >= 41 && queuePlans(w).length && !w.inbox.some((c) => c.def === 'queue')) addCard(w, 'queue'); break; }
    const n = p.ids.length, r = gather(w, p.g, p.ids, by); if (!r || r.tone !== 'good') break;
    handled(w, 'open', false, `${groupName(w, p.g.spot)}: a new ${p.g.place} group for ${n}`);
  }
  join(w); shuffle(w); settle(w, by); relocate(w, by);
}
