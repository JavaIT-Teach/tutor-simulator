/**
 * Support teachers. They help students who fall behind, outside their usual lessons, and stand in when a teacher is away.
 * Both use the same hours: a week full of other people's lessons leaves less help.
 */
import type { Group, Staff, Student, World } from './types';
import { activeStudents, clamp, clone, groupName, inOffice, log, membersOf, num, addToFactor } from './core';
import { daysBetween } from './dates';
import { handled } from './auto';
import { onTrack } from './results';

const first = (s: Staff) => s.name.split(' ')[0]!;
const atWork = (w: World, s: Staff) => !s.offUntil || s.offUntil < w.date;
export const supports = (w: World) => w.staff.filter((s) => s.role === 'support');
export const supportOf = (w: World, s: Student) => (s.support ? w.staff.find((x) => x.id === s.support && x.role === 'support') : undefined);
export const helpedBy = (w: World, id: number) => activeStudents(w).filter((s) => s.support === id);
const room = (w: World, x: Staff) => num(w, 'support.most') - helpedBy(w, x.id).length;
/** The support teacher with the most free places. */
export const supportFree = (w: World) => supports(w).filter((x) => room(w, x) > 0).sort((a, b) => room(w, b) - room(w, a))[0];
export const supportPlaces = (w: World) => supports(w).reduce((n, x) => n + Math.max(0, room(w, x)), 0);
/** Students who will miss their goal and have no extra help yet, the nearest test first. */
export const unhelped = (w: World) => activeStudents(w).filter((s) => s.aim && !supportOf(w, s) && !onTrack(w, s)).sort((a, b) => (a.aim!.by < b.aim!.by ? -1 : 1));
/** How good one hour with them is, on the same scale as a lesson. */
export const supportQuality = (x: Staff) => clamp(50 + x.skill * 0.35);

/** Give somebody a place. False when nobody has one free. */
export function giveSupport(w: World, s: Student, by = 'You'): boolean {
  const x = supportFree(w); if (!x || s.status !== 'active' || supportOf(w, s)) return false;
  s.support = x.id; addToFactor(s, 'Extra help with a support teacher', 4);
  log(w, 'teaching', `${s.name} gets extra help from ${first(x)}`, { detail: `${by} arranged it, outside the usual lessons.`, tone: 'good' });
  return true;
}
/** Send these students, as many as there are places for. */
export const refer = (w0: World, ids: number[]): World => { const w = clone(w0); for (const id of ids) { const s = w.students.find((x) => x.id === id); if (s) giveSupport(w, s); } return w; };
export const endSupport = (w0: World, id: number): World => { const w = clone(w0), s = w.students.find((x) => x.id === id); if (s) delete s.support; return w; };

/** Somebody who can stand in for this lesson. `taken` holds who teaches at which time today. */
export function standIn(w: World, g: Group, taken: Set<string>): Staff | undefined {
  if (w.leave?.stand === false) return undefined;
  const key = (x: Staff) => `${x.id} ${g.part} ${g.slot ?? 0}`;
  const x = supports(w).filter((s) => atWork(w, s) && !taken.has(key(s)) && s.minutes + w.setup.lessonMinutes <= num(w, 'support.hours') * 60).sort((a, b) => b.skill - a.skill)[0];
  if (!x) return undefined;
  taken.add(key(x)); x.minutes += w.setup.lessonMinutes; handled(w, 'stand');
  const k = `stand:${g.id}`; if (!w.seen[k] || daysBetween(w.seen[k]!, w.date) > 14) log(w, 'teaching', `${first(x)} stands in for a teacher`, { detail: `${groupName(w, g)}, ${membersOf(w, g.id).length} students. No lesson is lost.`, tone: 'good' });
  w.seen[k] = w.date; return x;
}

/** Once a week: the extra lessons, then places for new people. `study` adds what was learned. Runs before the hours are set back to zero. */
export function supportWeek(w: World, study: (s: Student, quality: number, lessons: number) => void) {
  for (const s of w.students) if (s.support && (s.status === 'left' || !supportOf(w, s))) delete s.support;
  for (const x of supports(w)) {
    const list = helpedBy(w, x.id), share = clamp(1 - x.minutes / (num(w, 'support.hours') * 60), 0, 1); if (!list.length) continue;
    if (atWork(w, x) && share > 0) for (const s of list) if (s.aim) { study(s, supportQuality(x), num(w, 'support.lessons') * share); addToFactor(s, 'Extra help with a support teacher', 0.15); }
    x.skill = clamp(x.skill + 0.05, 0, 90);
    for (const s of list) if (s.aim && onTrack(w, s, false, false)) { delete s.support; const text = `${s.name} caught up`; log(w, 'teaching', text, { detail: `${first(x)} has a free place again.`, tone: 'good' }); handled(w, 'caught', false, text); }
  }
  const head = inOffice(w, 'head'); if (head && w.leave?.support !== false) for (const s of unhelped(w)) { if (!giveSupport(w, s, first(head))) break; handled(w, 'support'); }
}
