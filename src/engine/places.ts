import type { Group, Part, Result, Student, World } from './types';
import { PARTS, still, addToFactor, canTeach, cash, clamp, clone, districtName, freeSpot, groupMax, groupName, isRegistered, num, prepNeeded, spotTaken, week, type Spot, log, membersOf, money, newId, openGroups, post, allSites, farFrom, roomCostAt, roomWord, siteOf, sitesOf, teachers } from './core';
import { daysBetween } from './dates';
import { roll } from './effects';
import { payerOf } from './people';
import { closeEmpty, joinGroup } from './sim';

const LEVEL = { 1: 'A2', 2: 'B1', 3: 'B2' } as const;
export interface Place { id: string; gid?: number; part: Part; place: 'room' | 'online'; /** Which of your places. Missing means the first. */ at?: number; teacher?: number; label: string; hint: string; fit: number; why: string; sure: boolean }

/** Reasons someone might refuse a place. Nothing here means it is exactly what they asked for. */
export function placeOdds(w: World, s: Student, part: Part, place: 'room' | 'online', at?: number) {
  const far = place === 'room' ? farFrom(w, s, at) : 0;
  if (part === s.part && place === 'room' && !far) return undefined;
  const mods = [];
  if (part !== s.part) mods.push({ label: 'Not the time they asked for', add: -0.3 });
  if (far) mods.push({ label: `They live in ${districtName(s.district)}, a long way off`, add: -0.12 * far });
  if (place === 'online') mods.push(s.onlineOk ? { label: 'Online suits them', add: 0.1 } : { label: 'They want lessons in person', add: -0.45 });
  mods.push({ label: 'How much they trust you', add: (s.trust - 50) * 0.006 });
  return mods;
}

/** How well a place suits this person, using only what the player can see on their profile. */
function fit(w: World, s: Student, part: Part, place: 'room' | 'online', group: Student[], fresh: boolean, at?: number) {
  let n = 0; const good: string[] = [];
  const add = (points: number, why?: string) => { n += points; if (points > 0 && why) good.push(why); };
  const off = group.length ? Math.max(...group.map((x) => Math.abs(x.level - s.level))) : 0;
  if (!fresh) add(off === 0 ? 24 : off === 1 ? -6 : -30, 'same level');
  add(part === s.part ? 30 : -14, `the ${part} suits them`);
  if (place === 'online') add(s.onlineOk ? 8 : -45, 'fine with online');
  else { const far = farFrom(w, s, at); add(far ? -6 * far : 4, 'close to home'); }
  if (!fresh && group.some((x) => x.goal === s.goal)) add(5, 'shares their goal');
  if (group.length >= 6) add(-5);
  // a paid room for one person loses money every month
  if (fresh) add(place === 'room' && roomCostAt(w, at) > s.price ? -26 : 2);
  return { n, good };
}

/** Every place that is open to this person, best fit first. */
export const placesFor = (w: World, s: Student): Place[] => still(w, () => listPlaces(w, s));
function listPlaces(w: World, s: Student): Place[] {
  const out: Place[] = [], names = (t?: number) => (t ? ` with ${w.staff.find((x) => x.id === t)?.name.split(' ')[0] ?? 'nobody'}` : '');
  const add = (p: Omit<Place, 'fit' | 'why' | 'sure'>, group: Student[], fresh: boolean) => {
    const f = fit(w, s, p.part, p.place, group, fresh, p.at);
    out.push({ ...p, fit: f.n, why: f.good.slice(0, 3).join(', '), sure: !placeOdds(w, s, p.part, p.place, p.at) });
  };
  for (const g of openGroups(w)) {
    const m = membersOf(w, g.id).filter((x) => x.id !== s.id);
    if (g.id === s.groupId || g.teacher === -1 || m.length >= groupMax(w, g.place, g.at)) continue;
    add({ id: `g:${g.id}`, gid: g.id, part: g.part, place: g.place, at: g.at, teacher: g.teacher, label: `Join ${groupName(w, g)}`, hint: `${g.place === 'room' ? roomWord(w, g.at) : 'Online'}${names(g.teacher)} · ${m.length} student${m.length === 1 ? '' : 's'} (${[...new Set(m.map((x) => LEVEL[x.level]))].sort().join(', ')})` }, m, false);
  }
  // the two places nearest to their home
  const rooms = allSites(w).sort((a, b) => farFrom(w, s, a) - farFrom(w, s, b)).slice(0, 2);
  // the time they asked for; other times too when there is no room left then
  const all = [undefined, ...teachers(w).map((t) => t.id)];
  for (const part of all.some((t) => allSites(w).some((at) => freeSpot(w, s.part, t, 'room', at))) ? [s.part] : [s.part, ...PARTS.filter((p) => p !== s.part)]) for (const [place, at] of [...rooms.map((x) => ['room', x] as const), ['online', undefined] as const]) {
    // you first, then the first teacher who is free
    const who = all.filter((t) => freeSpot(w, part, t, place, at)).slice(0, 2);
    for (const t of who) {
      add({ id: `${place}:${part}${t || at ? `:${t ?? ''}` : ''}${at ? `:${at}` : ''}`, part, place, at, teacher: t, label: `New ${place === 'room' ? 'room' : 'online'} group${place === 'room' && sitesOf(w).length ? ` in ${districtName(siteOf(w, at).base)}` : ''}, ${part}s${names(t)}`, hint: `${place === 'online' ? 'No room cost' : `${siteOf(w, at).space === 'own' ? 'No extra cost' : `Costs ${money(roomCostAt(w, at))} a month · Needs ${Math.ceil(roomCostAt(w, at) / Math.max(1, s.price))} students`}`}` }, [], true);
    }
  }
  return out.sort((a, b) => b.fit - a.fit);
}
/** Worth recommending? Only when it really suits them. */
export const recommended = (list: Place[]) => (list[0] && list[0].fit >= 20 ? list[0] : undefined);

/** Turn a chosen place into a group, opening one when needed. */
export function openPlace(w: World, id: string): number | undefined {
  const [kind, arg, t, a] = id.split(':') as [string, string, string?, string?];
  if (kind === 'g') return w.groups.find((x) => x.id === Number(arg) && !x.closedOn)?.id;
  const teacher = t ? Number(t) : undefined, at = a ? Number(a) : undefined, spot = freeSpot(w, arg as Part, teacher, kind as 'room', at);
  return spot && startGroup(w, spot, kind as 'room' | 'online', teacher, at);
}
function startGroup(w: World, { pattern, part, slot }: Spot, place: 'room' | 'online', teacher?: number, at?: number): number {
  const gid = newId(w);
  w.groups.push({ id: gid, pattern, part, slot, place, openedOn: w.date, roomOwed: 0, lessons: 0, ...(teacher && { teacher }), ...(at && place === 'room' && { at }) });
  return gid;
}

// ---------------- moving somebody who already studies with you ----------------
export type Ask = 'plain' | 'why' | 'gift';
const GIFT = 0.1;
export const giftCost = (s: Student) => Math.round(s.price * GIFT / 10_000) * 10_000;
function moveMods(w: World, s: Student, p: Place, how: Ask) {
  const from = w.groups.find((g) => g.id === s.groupId)!, here = membersOf(w, from.id).filter((x) => x.id !== s.id), there = p.gid ? membersOf(w, p.gid) : [];
  const off = (xs: Student[]) => (xs.length ? xs.reduce((t, x) => t + Math.abs(x.level - s.level), 0) / xs.length : 0), better = off(here) - off(there);
  const mods = [{ label: 'How much they trust you', add: (s.trust - 50) * 0.008 }];
  if (p.part !== from.part) mods.push(p.part === s.part ? { label: 'The time they first asked for', add: 0.15 } : { label: 'A different time of day', add: -0.35 });
  if (p.place === 'online' && from.place !== 'online') mods.push(s.onlineOk ? { label: 'Online suits them', add: 0.05 } : { label: 'They want lessons in person', add: -0.4 });
  if (p.place === 'room' && from.place === 'room' && p.at !== from.at) { const more = farFrom(w, s, p.at) - farFrom(w, s, from.at); mods.push(more > 0 ? { label: 'Further from their home', add: -0.12 * more } : { label: more ? 'Closer to their home' : 'Another address', add: more ? 0.12 : -0.03 }); }
  if (p.teacher !== from.teacher) mods.push({ label: p.teacher ? 'A teacher they do not know' : 'They would study with you', add: p.teacher ? -0.12 : 0.1 });
  if (how === 'why') mods.push(better > 0 ? { label: 'The new level really fits better', add: 0.2 } : { label: 'They do not see how it helps them', add: -0.05 });
  if (how === 'gift') mods.push({ label: 'Money off next month', add: s.mind.priority === 'price' ? 0.3 : 0.12 });
  return mods;
}
/** What the player can guess before asking. */
export function moveWorries(w: World, s: Student, p: Place): string[] {
  const from = w.groups.find((g) => g.id === s.groupId)!;
  return [p.part !== from.part && 'another time of day', p.place !== from.place ? (p.place === 'online' ? 'moves online' : 'moves to a room') : p.at !== from.at && 'another district', p.teacher !== from.teacher && 'another teacher'].filter(Boolean) as string[];
}
/** Ask first. They move only if they say yes. */
export function askMove(w0: World, sid: number, id: string, how: Ask): { world: World; result: Result } {
  const w = clone(w0), s = w.students.find((x) => x.id === sid)!, p = placesFor(w, s).find((x) => x.id === id);
  if (!p || s.status !== 'active') return { world: w0, result: { title: 'That place is gone', text: 'Choose another group.', causes: [] } };
  if (how === 'gift' && cash(w) < giftCost(s)) how = 'plain';
  if (how === 'why') w.me.energy = clamp(w.me.energy - 1.5);
  const r = roll(w, how === 'plain' ? 0.72 : 0.7, moveMods(w, s, p, how)), who = payerOf(s);
  s.movedAsk = w.date;
  if (!r.ok) {
    if (how === 'plain') addToFactor(s, 'You asked them to change group', -1);
    log(w, 'students', `${s.name} stays in their group`, { detail: 'You asked, and they said no.', causes: r.causes });
    return { world: w, result: { title: `${who} says no`, text: how === 'why' ? '“I understand. But this works for us.” Nobody is upset.' : '“We would rather stay where we are.” Nothing changes.', causes: r.causes } };
  }
  const gid = openPlace(w, id)!;
  s.groupId = gid;
  if (how === 'gift') post(w, 'fees', -giftCost(s), `Money off for ${s.name}, who changed group`);
  log(w, 'students', `${s.name} changed group`, { detail: 'You asked, and they agreed.', causes: r.causes, tone: 'good' });
  closeEmpty(w);
  return { world: w, result: { title: `${who} says yes`, text: `${s.name} starts in the new group at the next lesson.`, causes: r.causes, tone: 'good' } };
}

/** Why nobody can open one more group in this part of the day. */
export function noNewGroup(w: World, part: Part): string | undefined {
  const all = [undefined, ...teachers(w).map((t) => t.id)];
  if (all.some((t) => freeSpot(w, part, t))) return undefined;
  if (spotTaken(w, { pattern: 'A', part, slot: 0 }) === 'job' && all.length === 1) return `Your job fills your ${part}s`;
  return `Every ${part} hour is taken. ${all.length > 1 ? 'Another' : 'A'} teacher could open one`;
}

// ---------------- opening a group on purpose ----------------
export interface NewGroup { spot: Spot; place: 'room' | 'online'; teacher?: number; at?: number }
/** People who could start a new group: everybody who waits, and students you have not asked lately. Best match first. */
export function starters(w: World, g: NewGroup): { s: Student; fit: number; worry: string[] }[] {
  const { part } = g.spot;
  return w.students.filter((s) => s.status === 'waiting' || (s.status === 'active' && (!s.movedAsk || daysBetween(s.movedAsk, w.date) >= 14))).map((s) => {
    const from = w.groups.find((x) => x.id === s.groupId), here = s.status === 'active';
    const worry = [part !== s.part && (!here || from?.part !== part) && `asked for ${s.part}s`, g.place === 'online' && !s.onlineOk && from?.place !== 'online' && 'wants lessons in person', here && 'has a group now'].filter(Boolean) as string[];
    return { s, worry, fit: fit(w, s, part, g.place, [], true, g.at).n - (here ? 25 : 0) };
  }).sort((a, b) => b.fit - a.fit);
}
/** A sensible first choice: people who wait, want this time and place, and share the most common level. */
export function suggested(w: World, g: NewGroup): number[] {
  const ok = starters(w, g).filter((x) => x.s.status === 'waiting' && !x.worry.length).map((x) => x.s), at = ([1, 2, 3] as const).map((l) => ok.filter((s) => s.level === l));
  return at.reduce((a, b) => (b.length > a.length ? b : a)).slice(0, groupMax(w, g.place, g.at)).map((s) => s.id);
}
/** Hours one more group takes from your week, and the rest that would be left. */
export function groupHours(w: World, g: NewGroup) {
  if (g.teacher) return { hours: 0, rest: week(w).rest };
  const lessons = w.setup.lessonsPerWeek * (w.setup.lessonMinutes + (g.place === 'room' ? num(w, 'time.lessonOverhead') : 0)) / 60;
  return { hours: lessons, rest: week(w).rest - lessons, prep: prepNeeded(w) };
}
/** Ask each person. The group opens if at least one of them says yes. */
export function openGroup(w0: World, g: NewGroup, sids: number[]): { world: World; result: Result } {
  const w = clone(w0), r = gather(w, g, sids);
  return r ? { world: w, result: r } : { world: w0, result: { title: 'That time is gone', text: 'Choose another time.', causes: [] } };
}
/** The same, inside a world that is already being changed. */
export function gather(w: World, g: NewGroup, sids: number[], by = 'You'): Result | undefined {
  if (spotTaken(w, g.spot, g.teacher, g.place, g.at) || !canTeach(w) || !isRegistered(w)) return undefined;
  const gid = startGroup(w, g.spot, g.place, g.teacher, g.at), yes: string[] = [], no: string[] = [];
  for (const sid of sids.slice(0, groupMax(w, g.place, g.at))) {
    const s = w.students.find((x) => x.id === sid); if (!s || (s.status !== 'waiting' && s.status !== 'active')) continue;
    const here = s.status === 'active', p: Place = { id: '', part: g.spot.part, place: g.place, at: g.at, teacher: g.teacher, label: '', hint: '', fit: 0, why: '', sure: false };
    const odds = here ? moveMods(w, s, p, 'plain') : placeOdds(w, s, p.part, p.place, p.at), r = odds ? roll(w, here ? 0.72 : 0.78, odds) : { ok: true, causes: [] };
    if (here) s.movedAsk = w.date;
    if (!r.ok) { no.push(s.name); if (here) addToFactor(s, 'You asked them to change group', -1); else { s.trust = clamp(s.trust - (by === 'You' ? 5 : 1)); if (by !== 'You') s.movedAsk = w.date; } log(w, 'students', `${s.name} did not join the new group`, { causes: r.causes }); continue; }
    yes.push(s.name);
    if (here) { s.groupId = gid; log(w, 'students', `${s.name} changed group`, { detail: `${by} asked, and they agreed.`, causes: r.causes, tone: 'good' }); } else joinGroup(w, s, gid, r.causes);
    w.inbox = w.inbox.filter((c) => !(c.def === 'place' && c.ctx.sid === sid));
  }
  if (!yes.length) w.groups = w.groups.filter((x) => x.id !== gid); else log(w, 'space', `${by} opened a group: ${groupName(w, g.spot)}`, { major: true });
  closeEmpty(w);
  const said = no.length ? ` ${no.join(', ')} said no.` : '';
  return yes.length ? { title: 'Your new group starts', text: `${yes.join(', ')} ${yes.length === 1 ? 'comes' : 'come'} on ${groupName(w, g.spot)}.${said}`, causes: [], tone: 'good' } : { title: 'Nobody wants this time', text: `The group does not open.${said}`, causes: [], tone: 'bad' };
}

// ---------------- joining two small groups ----------------
export interface Merge { to: Group; n: number; worry: string[]; saves: number }
/** Running groups that could take everybody from this one. The easiest to agree to comes first. */
export function mergeTargets(w: World, g: Group): Merge[] {
  const m = membersOf(w, g.id); if (!m.length) return [];
  return openGroups(w).filter((x) => x.id !== g.id && x.teacher !== -1).map((to) => ({ to, there: membersOf(w, to.id) })).filter(({ to, there }) => there.length && there.length + m.length <= groupMax(w, to.place, to.at) && there.every((a) => m.every((b) => Math.abs(a.level - b.level) <= 1)))
    .map(({ to }) => ({ to, n: m.length, saves: g.place === 'room' ? roomCostAt(w, g.at) : 0, worry: [to.part !== g.part && 'another time of day', to.place !== g.place ? (to.place === 'online' ? 'moves online' : 'moves to a room') : to.at !== g.at && 'another district', to.teacher !== g.teacher && 'another teacher'].filter(Boolean) as string[] }))
    .sort((a, b) => a.worry.length - b.worry.length).slice(0, 3);
}
export const mergeLocked = (w: World, g: Group) => membersOf(w, g.id).some((s) => s.movedAsk && daysBetween(s.movedAsk, w.date) < 14);
/** Ask each of them. Whoever says no stays where they are. */
export function moveAll(w: World, g: Group, to: Group, by: string): { yes: string[]; no: string[] } {
  const yes: string[] = [], no: string[] = [], p: Place = { id: '', gid: to.id, part: to.part, place: to.place, at: to.at, teacher: to.teacher, label: '', hint: '', fit: 0, why: '', sure: false };
  for (const s of membersOf(w, g.id)) {
    const r = roll(w, 0.8, moveMods(w, s, p, 'plain')); s.movedAsk = w.date;
    if (r.ok) { s.groupId = to.id; yes.push(s.name); } else { no.push(s.name); addToFactor(s, 'You asked them to change group', -1); }
    log(w, 'students', r.ok ? `${s.name} changed group` : `${s.name} stays in their group`, { detail: `${by} asked.`, causes: r.causes });
  }
  closeEmpty(w); return { yes, no };
}
/** Ask one person to change to a running group that suits them better. */
export function movePerson(w: World, s: Student, p: Place, by: string, extra: { label: string; add: number }[] = []): boolean {
  const r = roll(w, 0.7, [...moveMods(w, s, p, 'why'), ...extra]); s.movedAsk = w.date;
  if (r.ok) s.groupId = p.gid;
  log(w, 'students', r.ok ? `${s.name} changed group` : `${s.name} stays in their group`, { detail: `${by} asked.`, causes: r.causes }); closeEmpty(w); return r.ok;
}
export function setGroupPlace(w: World, g: Group, place: 'room' | 'online', by = 'You', at?: number) {
  const was = g.place, old = g.at; g.place = place; g.movedOn = w.date;
  if (at && place === 'room') g.at = at; else delete g.at;
  for (const s of membersOf(w, g.id)) {
    if (place === 'online') addToFactor(s, 'Lessons moved online', s.onlineOk ? 0 : -9);
    else if (was === 'room') { const more = farFrom(w, s, at) - farFrom(w, s, old); if (more) addToFactor(s, more > 0 ? 'You moved further from their home' : 'You moved closer to their home', more > 0 ? -4 * more : 2); }
  }
  log(w, 'space', place === 'online' ? `${by} moved a group online` : was === 'room' ? `${by} moved a group to ${districtName(siteOf(w, at).base)}` : `${by} moved a group into a room`, { detail: `${groupName(w, g)}.` });
}
/** Ask everybody in one small group to join another one. Those who say no stay where they are. */
export function mergeInto(w0: World, gid: number, toId: number): { world: World; result: Result } {
  const w = clone(w0), g = w.groups.find((x) => x.id === gid)!, to = mergeTargets(w, g).find((x) => x.to.id === toId)?.to;
  if (!to || mergeLocked(w, g)) return { world: w0, result: { title: 'Not possible now', text: 'Choose another group, or ask again in two weeks.', causes: [] } };
  const saved = g.place === 'room' ? roomCostAt(w, g.at) : 0, { yes, no } = moveAll(w, g, to, 'You'), shut = !!w.groups.find((x) => x.id === gid)?.closedOn;
  return { world: w, result: { title: shut ? 'Two groups became one' : yes.length ? 'Some of them moved' : 'Nobody wants to move', text: `${yes.length ? `${yes.join(', ')} said yes. ` : ''}${no.length ? `${no.join(', ')} said no, so the old group stays open.` : g.place === 'room' ? `You save ${money(saved)} a month in room hire.` : ''}`, causes: [], tone: shut ? 'good' : yes.length ? undefined : 'bad' } };
}
