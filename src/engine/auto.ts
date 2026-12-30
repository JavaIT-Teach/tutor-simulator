/** Decisions the team takes without asking. Only safe ones: anything that costs money or may be refused still comes to the player. */
import type { Card, Cause, World } from './types';
import { groupAdvice, type Advice } from './advice';
import { PARTS, freeSpot, log, membersOf } from './core';
import { addDays, daysBetween } from './dates';
import { placesFor, recommended, suggested, type NewGroup } from './places';
import { RESULT_CARDS } from './results';
import { addCard, joinGroup, newCard } from './sim';

export const handled = (w: World, k: string, bad = false, note?: string) => { (w.handled ??= []).push({ on: w.date, k, ...(bad && { bad, ...(note && { note }) }) }); if (w.handled.length > 300) w.handled = w.handled.filter((x) => x.on > addDays(w.date, -60)); };
export const mayPlace = (w: World) => w.leave?.place !== false && w.staff.some((s) => s.role === 'assistant');
/** Put someone into a running group that suits them, or say no and let the player decide. */
export function autoPlace(w: World, sid: number, causes: Cause[] = []): boolean {
  const s = w.students.find((x) => x.id === sid); if (!s || !mayPlace(w)) return false;
  const p = recommended(placesFor(w, s)); if (!p?.gid || !p.sure) return false;
  const by = w.staff.find((x) => x.role === 'assistant')!.name.split(' ')[0];
  joinGroup(w, s, p.gid, [...causes, { label: `${by} chose the group: ${p.why || 'it had a free place'}` }]); handled(w, 'place'); return true;
}
/** A teacher keeps an eye on the tests of their own students. A real result always comes to the player. */
export function autoResult(w: World, def: 'soon' | 'ready', ctx: Card['ctx']): boolean {
  if (w.leave?.tests === false) return false;
  const s = w.students.find((x) => x.id === ctx.sid), t = w.staff.find((x) => x.role === 'teacher' && x.id === w.groups.find((g) => g.id === s?.groupId)?.teacher);
  if (!s || !t || !membersOf(w, s.groupId!).length) return false;
  const r = RESULT_CARDS[def]!.resolve(w, newCard(w, def, ctx, []), { soon: 'tell', ready: 'keep' }[def]);
  log(w, 'team', `${t.name.split(' ')[0]} spoke with ${s.name} about the test`, { detail: r.title, causes: r.causes }); handled(w, 'tests', r.tone === 'bad'); return true;
}
/** Somebody wants to join. The assistant finds a place, or keeps them on the list and asks you about everybody at once. */
export function seat(w: World, sid: number, causes: Cause[] = []) { if (!autoPlace(w, sid, causes) && !mayPlace(w)) addCard(w, 'place', { sid }, causes); }
export interface Queue { g: NewGroup; ids: number[]; a: Advice }
/** New groups that the waiting list could fill today, the one that earns most first. */
export function queuePlans(w: World): Queue[] {
  const out: Queue[] = [], who = [undefined, ...w.staff.filter((s) => s.role === 'teacher').map((s) => s.id)];
  for (const part of PARTS) for (const place of ['room', 'online'] as const) {
    const teacher = who.find((t) => freeSpot(w, part, t, place)), spot = who.some((t) => freeSpot(w, part, t, place)) ? freeSpot(w, part, teacher, place) : undefined; if (!spot) continue;
    const g = { spot, place, teacher }, ids = suggested(w, g); if (ids.length) out.push({ g, ids, a: groupAdvice(w, place, teacher, w.students.filter((s) => ids.includes(s.id))) });
  }
  const rank = { good: 0, mid: 1, bad: 2 };
  return out.sort((a, b) => rank[a.a.tone] - rank[b.a.tone] || b.ids.length - a.ids.length).slice(0, 3);
}
/** Once a week everybody who waits gets another look. What is left becomes one question, not one for each person. */
export function autoWaiting(w: World) {
  if (!mayPlace(w)) return;
  for (const s of w.students) if (s.status === 'waiting' && !w.inbox.some((c) => c.ctx.sid === s.id)) autoPlace(w, s.id);
  const last = w.seen.queue; if (w.students.some((s) => s.status === 'waiting') && (!last || daysBetween(last, w.date) >= (queuePlans(w)[0]?.a.tone === 'bad' ? 41 : 13)) && queuePlans(w).length && !w.inbox.some((c) => c.def === 'queue')) addCard(w, 'queue');
}
