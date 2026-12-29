import type { Part, Result, Student, World } from './types';
import { PARTS, addToFactor, cash, clamp, clone, districtName, freePattern, groupMax, log, membersOf, money, newId, openGroups, patternName, post, roomCostPerMonth, spaceNow, steps, teachers } from './core';
import { roll } from './effects';
import { payerOf } from './people';
import { closeEmpty } from './sim';

const LEVEL = { 1: 'A2', 2: 'B1', 3: 'B2' } as const;
export interface Place { id: string; gid?: number; part: Part; place: 'room' | 'online'; teacher?: number; label: string; hint: string; fit: number; why: string; sure: boolean }

/** Reasons someone might refuse a place. Nothing here means it is exactly what they asked for. */
export function placeOdds(w: World, s: Student, part: Part, place: 'room' | 'online') {
  const far = place === 'room' ? Math.max(0, steps(s.district, w.business.base) - 1) : 0;
  if (part === s.part && place === 'room' && !far) return undefined;
  const mods = [];
  if (part !== s.part) mods.push({ label: 'Not the time they asked for', add: -0.3 });
  if (far) mods.push({ label: `They live in ${districtName(s.district)}, a long way off`, add: -0.12 * far });
  if (place === 'online') mods.push(s.onlineOk ? { label: 'Online suits them', add: 0.1 } : { label: 'They want lessons in person', add: -0.45 });
  mods.push({ label: 'How much they trust you', add: (s.trust - 50) * 0.006 });
  return mods;
}

/** How well a place suits this person, using only what the player can see on their profile. */
function fit(w: World, s: Student, part: Part, place: 'room' | 'online', group: Student[], fresh: boolean) {
  let n = 0; const good: string[] = [];
  const add = (points: number, why?: string) => { n += points; if (points > 0 && why) good.push(why); };
  const off = group.length ? Math.max(...group.map((x) => Math.abs(x.level - s.level))) : 0;
  if (!fresh) add(off === 0 ? 24 : off === 1 ? -6 : -30, 'same level');
  add(part === s.part ? 30 : -14, `the ${part} suits them`);
  if (place === 'online') add(s.onlineOk ? 8 : -45, 'fine with online');
  else { const far = Math.max(0, steps(s.district, w.business.base) - 1); add(far ? -6 * far : 4, 'close to home'); }
  if (!fresh && group.some((x) => x.goal === s.goal)) add(5, 'shares their goal');
  if (group.length >= 6) add(-5);
  if (fresh) add(place === 'room' && w.business.space !== 'own' ? -6 : 2);
  return { n, good };
}

/** Every place that is open to this person, best fit first. */
export function placesFor(w: World, s: Student): Place[] {
  const out: Place[] = [], names = (t?: number) => (t ? ` with ${w.staff.find((x) => x.id === t)?.name.split(' ')[0] ?? 'nobody'}` : '');
  const add = (p: Omit<Place, 'fit' | 'why' | 'sure'>, group: Student[], fresh: boolean) => {
    const f = fit(w, s, p.part, p.place, group, fresh);
    out.push({ ...p, fit: f.n, why: f.good.slice(0, 3).join(', '), sure: !placeOdds(w, s, p.part, p.place) });
  };
  for (const g of openGroups(w)) {
    const m = membersOf(w, g.id).filter((x) => x.id !== s.id);
    if (g.id === s.groupId || g.teacher === -1 || m.length >= groupMax(w, g.place)) continue;
    add({ id: `g:${g.id}`, gid: g.id, part: g.part, place: g.place, teacher: g.teacher, label: `Join the group on ${patternName(g.pattern, w.setup.lessonsPerWeek)}, ${g.part}`, hint: `${g.place === 'room' ? 'In a room' : 'Online'}${names(g.teacher)} · ${m.length} student${m.length === 1 ? '' : 's'} (${m.map((x) => LEVEL[x.level]).join(', ')})` }, m, false);
  }
  const free = (p: Part) => [undefined, ...teachers(w).map((t) => t.id)].some((t) => freePattern(w, p, t));
  for (const part of free(s.part) ? [s.part] : PARTS.filter(free)) for (const place of ['room', 'online'] as const) {
    // you first, then the first teacher who is free
    const who = [undefined, ...teachers(w).map((t) => t.id)].filter((t) => freePattern(w, part, t, place)).slice(0, 2);
    for (const t of who) {
      const days = patternName(freePattern(w, part, t, place)!, w.setup.lessonsPerWeek);
      add({ id: `${place}:${part}${t ? `:${t}` : ''}`, part, place, teacher: t, label: `Open ${place === 'room' ? 'a room' : 'an online'} group, ${part}s${names(t)}`, hint: `${days} · ${place === 'online' ? 'No room cost' : `${spaceNow(w).name}, ${districtName(w.business.base)} · ${w.business.space === 'own' ? 'No extra cost' : `Costs ${money(roomCostPerMonth(w))} a month`}`}` }, [], true);
    }
  }
  return out.sort((a, b) => b.fit - a.fit);
}
/** Worth recommending? Only when it really suits them. */
export const recommended = (list: Place[]) => (list[0] && list[0].fit >= 20 ? list[0] : undefined);

/** Turn a chosen place into a group, opening one when needed. */
export function openPlace(w: World, id: string): number | undefined {
  const [kind, arg, t] = id.split(':') as [string, string, string?];
  if (kind === 'g') return w.groups.find((x) => x.id === Number(arg) && !x.closedOn)?.id;
  const teacher = t ? Number(t) : undefined, pattern = freePattern(w, arg as Part, teacher, kind as 'room');
  if (!pattern) return undefined;
  const gid = newId(w);
  w.groups.push({ id: gid, pattern, part: arg as Part, place: kind as 'room' | 'online', openedOn: w.date, roomOwed: 0, lessons: 0, ...(teacher && { teacher }) });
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
  if (p.teacher !== from.teacher) mods.push({ label: p.teacher ? 'A teacher they do not know' : 'They would study with you', add: p.teacher ? -0.12 : 0.1 });
  if (how === 'why') mods.push(better > 0 ? { label: 'The new level really fits better', add: 0.2 } : { label: 'They do not see how it helps them', add: -0.05 });
  if (how === 'gift') mods.push({ label: 'Money off next month', add: s.mind.priority === 'price' ? 0.3 : 0.12 });
  return mods;
}
/** What the player can guess before asking. */
export function moveWorries(w: World, s: Student, p: Place): string[] {
  const from = w.groups.find((g) => g.id === s.groupId)!;
  return [p.part !== from.part && 'another time of day', p.place !== from.place && (p.place === 'online' ? 'moves online' : 'moves to a room'), p.teacher !== from.teacher && 'another teacher'].filter(Boolean) as string[];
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
