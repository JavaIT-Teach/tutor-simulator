/**
 * Support teachers. They help students who fall behind, outside their usual lessons, and stand in when a teacher is away.
 * Both use the same hours: a week full of other people's lessons leaves less help.
 */
import type { Card, CardView, Group, Result, Staff, Student, World } from './types';
import { addCard } from './sim';
import { offers, worth } from './staff';
import { activeStudents, clamp, money, openGroups, clone, groupName, inOffice, log, membersOf, num, addToFactor } from './core';
import { addDays, dayOf, daysBetween, daysInMonth, monthOf, yearOf } from './dates';
import { handled, mayPlace } from './auto';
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
/** Who sends this student without you: their own teacher, or else the head of teaching. Students in your own groups are yours to send. */
export function sender(w: World, s: Student): Staff | undefined {
  if (w.leave?.support === false) return undefined;
  const id = w.groups.find((g) => g.id === s.groupId)?.teacher, t = w.staff.find((x) => x.id === id && x.role === 'teacher');
  return t && atWork(w, t) ? t : inOffice(w, 'head');
}
/** Would extra help be enough? Places go to these students first. */
function canSave(w: World, s: Student): boolean { const x = supportFree(w); if (!x) return false; const was = s.support; s.support = x.id; const ok = onTrack(w, s); if (was) s.support = was; else delete s.support; return ok; }
/** So many students without a place that one more support teacher would be busy. */
export const supportShort = (w: World) => supports(w).length > 0 && !supportPlaces(w) && unhelped(w).length >= 8;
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
    x.skill = clamp(x.skill + Math.max(0, 80 - x.skill) * 0.01); const list = helpedBy(w, x.id), share = clamp(1 - x.minutes / (num(w, 'support.hours') * 60), 0, 1); if (!list.length) continue;
    if (atWork(w, x) && share > 0) for (const s of list) if (s.aim) { study(s, supportQuality(x), num(w, 'support.lessons') * share); addToFactor(s, 'Extra help with a support teacher', 0.15); }
    for (const s of list) if (s.aim && onTrack(w, s, false, false)) { delete s.support; const text = `${s.name} caught up`; log(w, 'teaching', text, { detail: `${first(x)} has a free place again.`, tone: 'good' }); handled(w, 'caught', false, text); }
  }
  for (const x of supports(w)) if (riseBlock(w, x) === undefined && atWork(w, x) && !w.inbox.some((c) => c.def === 'rise') && (!w.seen[`rise:${x.id}`] || daysBetween(w.seen[`rise:${x.id}`]!, w.date) > 90)) { w.seen[`rise:${x.id}`] = w.date; addCard(w, 'rise', { wid: x.id }); }
  if (!supportFree(w)) return;
  const list = unhelped(w).filter((s) => sender(w, s)), saved = new Map(list.map((s) => [s.id, canSave(w, s)]));
  for (const s of list.sort((a, b) => Number(saved.get(b.id)) - Number(saved.get(a.id)))) { if (!giveSupport(w, s, first(sender(w, s)!))) break; handled(w, 'support'); }
}

// ---------------- from support teacher to teacher ----------------
/** The day they are ready for their own groups. Strong people need less time. */
export const readyOn = (w: World, x: Staff) => { const a = num(w, 'support.from'), b = Math.max(a, num(w, 'support.to')); return addDays(x.from, Math.round((b - (b - a) * clamp((x.skill - 40) / 35, 0, 1)) * 30.4)); };
/** Why not yet, in a few words. */
export function riseBlock(w: World, x: Staff): string | undefined {
  const left = daysBetween(w.date, readyOn(w, x)); if (left <= 0) return undefined;
  const m = Math.ceil(left / 30.4); return `Ready in about ${m} ${m === 1 ? 'month' : 'months'}`;
}
/** What they would ask for one lesson. */
export const risePay = (w: World, x: Staff) => Math.round(worth(w, { ...x, role: 'teacher' }) / 5_000) * 5_000 || offers(w, 'teacher')[1]!;
function rise(w: World, x: Staff): Result {
  const list = helpedBy(w, x.id), pay = risePay(w, x);
  // the month so far is paid at the old rate, on the next payday
  x.owed += Math.round(x.wage * Math.min(dayOf(w.date), daysBetween(x.from, w.date)) / daysInMonth(yearOf(w.date), monthOf(w.date)));
  x.role = 'teacher'; x.wage = pay; x.mood = clamp(x.mood + 15); x.loyal = clamp(x.loyal + 10);
  for (const s of w.students) if (s.support === x.id) delete s.support;
  let moved = 0; for (const s of list) if (giveSupport(w, s)) moved++;
  w.inbox = w.inbox.filter((c) => !(c.def === 'rise' && c.ctx.wid === x.id));
  if (!mayPlace(w)) addCard(w, 'firstDay', { wid: x.id });
  log(w, 'team', `${x.name} is a teacher now`, { detail: `${money(pay)} a lesson, after ${Math.max(1, Math.round(daysBetween(x.from, w.date) / 30.4))} months as a support teacher.`, major: true, tone: 'good' });
  const rest = list.length - moved;
  return { title: `${first(x)} is a teacher now`, text: rest ? `${rest} ${rest === 1 ? 'student has' : 'students have'} no extra help now.` : 'Give them a group in People.', causes: [], tone: 'good' };
}
export function promote(w0: World, id: number): { world: World; result: Result } {
  const w = clone(w0), x = supports(w).find((s) => s.id === id);
  return x && !riseBlock(w, x) ? { world: w, result: rise(w, x) } : { world: w0, result: { title: 'Not yet', text: x ? `${riseBlock(w0, x)}.` : '', causes: [] } };
}
export const SUPPORT_CARDS: Record<string, { view(w: World, c: Card): CardView; resolve(w: World, c: Card, id: string): Result }> = {
  rise: {
    view(w, c) {
      const x = supports(w).find((s) => s.id === c.ctx.wid); if (!x) return { dept: 'team', title: 'This is settled', body: '', choices: [{ id: 'ok', label: 'Carry on' }] };
      const free = openGroups(w).filter((g) => !g.teacher || g.teacher === -1).length, n = helpedBy(w, x.id).length;
      return { dept: 'team', title: `${first(x)} wants to teach`, body: 'They are ready for their own groups.', stats: [['Groups to give', String(free)], ['Helps now', String(n)]], choices: [
        { id: 'yes', label: 'Make them a teacher', hint: `${money(risePay(w, x))} a lesson, no monthly pay` }, { id: 'no', label: 'Ask them to wait', hint: 'They may lose interest' }] };
    },
    resolve(w, c, id) {
      const x = supports(w).find((s) => s.id === c.ctx.wid); if (!x || id === 'ok') return { title: '', text: '', causes: [] };
      if (id === 'yes') return rise(w, x);
      x.mood = clamp(x.mood - 10); return { title: 'Not yet', text: `${first(x)} nods. They will ask again in three months.`, causes: [] };
    },
  },
};
