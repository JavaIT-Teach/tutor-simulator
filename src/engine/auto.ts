/** Decisions the team takes without asking. Only safe ones: anything that costs money or may be refused still comes to the player. */
import type { Card, Cause, World } from './types';
import { offerSeat } from './arrange';
import { groupAdvice, type Advice } from './advice';
import { PARTS, still, allSites, freeSpot, log, membersOf } from './core';
import { addDays } from './dates';
import { suggested, type NewGroup } from './places';
import { RESULT_CARDS } from './results';
import { supportFree, supportOf } from './support';
import { addCard, newCard } from './sim';

export const handled = (w: World, k: string, bad = false, note?: string) => { (w.handled ??= []).push({ on: w.date, k, ...(bad && { bad }), ...(note && { note }) }); if (w.handled.length > 300) w.handled = w.handled.filter((x) => x.on > addDays(w.date, -60)); };
export const mayPlace = (w: World) => w.leave?.place !== false && w.staff.some((s) => s.role === 'assistant');
/** A teacher keeps an eye on the tests of their own students. A real result always comes to the player. */
export function autoResult(w: World, def: 'soon' | 'ready', ctx: Card['ctx']): boolean {
  if (w.leave?.tests === false) return false;
  const s = w.students.find((x) => x.id === ctx.sid), t = w.staff.find((x) => x.role === 'teacher' && x.id === w.groups.find((g) => g.id === s?.groupId)?.teacher);
  if (!s || !t || !membersOf(w, s.groupId!).length) return false;
  const r = RESULT_CARDS[def]!.resolve(w, newCard(w, def, ctx, []), { soon: supportFree(w) && !supportOf(w, s) ? 'support' : 'tell', ready: 'keep' }[def]);
  log(w, 'team', `${t.name.split(' ')[0]} spoke with ${s.name} about the test`, { detail: r.title, causes: r.causes }); handled(w, 'tests', r.tone === 'bad'); return true;
}
/** Somebody wants to join. The account rep finds a place, or keeps them on the list and asks you about everybody at once. */
export function seat(w: World, sid: number, causes: Cause[] = []) { const s = w.students.find((x) => x.id === sid); if (s && !offerSeat(w, s, causes) && !mayPlace(w)) addCard(w, 'place', { sid }, causes); }
export interface Queue { g: NewGroup; ids: number[]; a: Advice }
/** New groups that the waiting list could fill today, the one that earns most first. */
export const queuePlans = (w: World): Queue[] => still(w, () => plans(w));
function plans(w: World): Queue[] {
  const out: Queue[] = [], who = [undefined, ...w.staff.filter((s) => s.role === 'teacher').map((s) => s.id)];
  for (const part of PARTS) for (const [place, at] of [...allSites(w).map((x) => ['room', x] as const), ['online', undefined] as const]) {
    const teacher = who.find((t) => freeSpot(w, part, t, place, at)), spot = who.some((t) => freeSpot(w, part, t, place, at)) ? freeSpot(w, part, teacher, place, at) : undefined; if (!spot) continue;
    const g = { spot, place, teacher, ...(at && { at }) }, ids = suggested(w, g); if (ids.length) out.push({ g, ids, a: groupAdvice(w, place, teacher, w.students.filter((s) => ids.includes(s.id)), at) });
  }
  const rank = { good: 0, mid: 1, bad: 2 };
  return out.sort((a, b) => rank[a.a.tone] - rank[b.a.tone] || b.ids.length - a.ids.length).slice(0, 3);
}
