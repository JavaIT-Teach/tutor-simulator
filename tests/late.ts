/** A rich, well-run school, and players who only answer the cards. Used by the weekly review and by the tests. */
import { readFileSync } from 'node:fs';
import { viewCard, decide } from '../src/engine/cards';
import { activeStudents, branches, cash, clone, monthlyPicture, rand } from '../src/engine/core';
import { addDays, daysBetween } from '../src/engine/dates';
import { applicants, offers } from '../src/engine/staff';
import { joinGroup, newLead, tick } from '../src/engine/sim';
import { setBrand } from '../src/engine/chain';
import { applyWorldData, parseWorldData } from '../src/engine/worldData';
import type { Role, World } from '../src/engine/types';
import { world } from './helpers';

export function rich(seed = 1): World {
  let w = world({ hasJob: false, savings: 900_000_000 }, seed); w.business.registeredOn = w.date; w.business.reputation = 85; w.business.audience = 900; w.law.receipts = w.date;
  w.business.space = 'own'; w.business.rooms = 2; w.business.lease = { monthly: 13_000_000, deposit: 13_000_000, until: addDays(w.date, 330) };
  const add = (role: Role, at?: number) => { applicants(w, role, offers(w, role)[1]!, undefined, { at, better: 12 }); const s = w.candidates[0]!; w.candidates = []; s.papers = 'full'; s.from = addDays(w.date, -200); if (at) s.at = at; w.staff.push(s); return s; };
  for (const r of ['assistant', 'sales', 'hr', 'marketing', 'head', 'finance', 'manager'] as const) add(r);
  for (const d of ['yunusabad', 'chilanzar']) { const at = w.nextId++; (w.sites ??= []).push({ id: at, base: d, space: 'own', rooms: 1, lease: { monthly: 6_500_000, deposit: 6_500_000, until: addDays(w.date, 330) } } as NonNullable<World['sites']>[number]); add('manager', at); add('assistant', at); }
  w = setBrand(w, 'Test'); const places = [undefined, ...w.sites!.map((x) => x.id)], parts = ['evening', 'afternoon', 'morning'] as const; let id = 90_000;
  for (const at of places) for (const pattern of ['A', 'B'] as const) for (const part of parts) for (let slot = 0; slot < (at ? 1 : 2); slot++) {
    const t = w.staff.filter((s) => s.role === 'teacher').find((s) => w.groups.filter((g) => g.teacher === s.id).length < 4 && !w.groups.some((g) => g.teacher === s.id && g.part === part && g.pattern === pattern && g.slot === slot)) ?? add('teacher');
    w.groups.push({ id: id++, slot, pattern, part, place: 'room', openedOn: w.date, roomOwed: 0, lessons: 0, teacher: t.id, ...(at && { at }) });
    for (let k = 0; k < 6; k++) { const s = newLead(w, 'test'); s.status = 'waiting'; s.price = w.business.price; joinGroup(w, s, id - 1); s.trust = 70; s.satisfaction = 72; }
  }
  w.inbox = []; w.scheduled = w.scheduled.filter((x) => x.def.startsWith('sys:')); return w;
}
export interface Late { cards: Record<string, number>; won: number; lost: number; byQuest: Record<string, [number, number]>; days: number; cash: number; cash0: number; net: number; net0: number; students: number; students0: number; branches: number; hard: number; quiet: number; worst: number }
/** good: takes the marked best answer. Otherwise any open answer. Both accept every big goal. */
export function playLate(seed: number, days: number, good: boolean): Late {
  let w = applyWorldData(rich(seed), parseWorldData(JSON.parse(readFileSync('public/world/world.json', 'utf8')))); const r = { rng: seed * 31 + 5 } as World, end = addDays(w.date, days), cards: Record<string, number> = {}, c0 = cash(w), n0 = monthlyPicture(w).net, s0 = activeStudents(w).length; let last = w.date, quiet = 0, worst = c0;
  while (w.date < end) {
    const c = w.inbox[0]; if (!c) { w = clone(w); tick(w); worst = Math.min(worst, cash(w)); continue; }
    cards[c.def] = (cards[c.def] ?? 0) + 1; quiet = Math.max(quiet, daysBetween(last, w.date)); last = w.date;
    const l = viewCard(w, c).choices.filter((x) => !x.locked && x.id !== 'back'), goals = c.def === 'quest' ? l.filter((x) => x.id !== 'no') : [], best = good && l.find((x) => x.best !== undefined), pool = goals.length ? goals : l, o = best || pool[Math.floor(rand(r) * pool.length)]!;
    w = decide(w, c.id, o.id).world;
  }
  const q = w.quests ?? [], by: Late['byQuest'] = {}; for (const x of q) { const b = (by[x.id] ??= [0, 0]); b[0] += Number(x.won); b[1]++; }
  return { cards, won: q.filter((x) => x.won).length, lost: q.filter((x) => !x.won).length, byQuest: by, days, cash: cash(w), cash0: c0, net: monthlyPicture(w).net, net0: n0, students: activeStudents(w).length, students0: s0, branches: branches(w).length, hard: w.hard ?? 1, quiet, worst };
}
