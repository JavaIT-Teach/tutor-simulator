/** Small daily problems the team solves without you. Who does what is in data/duties.ts. */
import { DUTIES } from '../data/duties';
import { handled } from './auto';
import { choiceLock, findEvent, resolveEvent, roll } from './effects';
import type { Card, Role, Staff, World } from './types';

const free = (w: World, s: Staff) => !s.offUntil || s.offUntil < w.date;
/** Who would take this, if anybody. Nobody handles a problem about themselves, unless it comes from their own work. */
export function onDuty(w: World, c: Card): Staff | undefined {
  const d = DUTIES[c.def]; if (!d || w.leave?.daily === false) return undefined;
  const own = findEvent(w, c.def)?.staff, g = w.groups.find((x) => x.id === w.students.find((s) => s.id === c.ctx.sid)?.groupId);
  const fits = (role: Role) => (s: Staff) => s.role === role && free(w, s) && (role !== 'teacher' || s.id === g?.teacher) && (s.id !== c.ctx.wid || own === role);
  for (const role of d.who) { const l = w.staff.filter(fits(role)), x = (g?.place === 'room' && l.find((s) => role === 'manager' && s.at === g.at)) || l.sort((a, b) => a.minutes - b.minutes)[0]; if (x) return x; }
  return undefined;
}
/** Solve it if somebody can. False means it stays with the player. */
export function solve(w: World, c: Card): boolean {
  const x = onDuty(w, c), def = findEvent(w, c.def), d = DUTIES[c.def]; if (!x || !def || !d) return false;
  const can = [d.does, d.slip].filter((id) => { const k = def.choices.find((q) => q.id === id); return k && !choiceLock(w, k); }); if (!can.includes(d.does)) return false;
  const name = x.name.split(' ')[0]!, r = roll(w, 0.82, [{ label: `How good ${name} is at the job`, add: ((x.skill + x.warm) / 2 - 58) / 100 }]);
  const res = resolveEvent(w, c, def, r.ok || can.length < 2 ? d.does : d.slip, name), bad = !r.ok || res.tone === 'bad';
  if (x.role === 'assistant') x.minutes += 15;
  handled(w, 'daily', bad, `${name}. ${def.title.includes('{') ? '' : `${def.title}: `}${res.title}`); return true;
}
