import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { activeStudents, cash } from '../src/engine/core';
import { decide, viewCard } from '../src/engine/cards';
import { findEvent } from '../src/engine/effects';
import { applyWorldData, parseWorldData } from '../src/engine/worldData';
import { runToNext } from '../src/engine/sim';
import { addDays } from '../src/engine/dates';
import type { World } from '../src/engine/types';
import { autoplay, world } from './helpers';

export interface Row { event: string; choice: string; n: number; now: number[]; after: number[] }
const state = (w: World) => [cash(w) / 1e6, w.me.energy, w.me.health, w.me.family, w.business.reputation, activeStudents(w).length];

/** Play careers; whenever an event turns up, replay the same moment with every open choice and compare 45 days later. */
export function replay(shard: number) {
  const data = parseWorldData(JSON.parse(readFileSync('public/world/world.json', 'utf8')));
  const done = new Map<string, number>(), rows: Row[] = [];
  for (let i = shard; i < 24; i += 4) {
    const start = applyWorldData(world({ hasJob: i % 8 < 4, privateWork: (['allowed', 'noPaidWork', 'noWorkNoAds'] as const)[i % 3]!, startDate: `2027-0${(i % 9) + 1}-28` }, i * 131), data);
    let last = -1;
    autoplay(start, 900, i, (w) => {
      const c = w.inbox[0];
      if (!c || c.id === last || !findEvent(w, c.def) || (done.get(c.def) ?? 0) >= 3) return;
      last = c.id; done.set(c.def, (done.get(c.def) ?? 0) + 1);
      const before = state(w);
      for (const ch of viewCard(w, c).choices.filter((x) => !x.locked)) {
        const x = decide(w, c.id, ch.id).world, minus = (y: World) => state(y).map((v, k) => v - before[k]!);
        rows.push({ event: c.def, choice: ch.id, n: 1, now: minus(x), after: minus(autoplay(x, 45, c.id)) });
      }
    });
  }
  const variety: Record<string, { possible: number; met: number; dept: Record<string, number> }> = {};
  if (shard === 0) for (const [name, hasJob, wait] of [['Still employed', true, 0], ['On your own', false, 0], ['With students', false, 300]] as const) {
    const ids = new Set<string>(); let met = 0;
    for (let i = 0; i < 24; i++) {
      let w = applyWorldData(world({ hasJob, savings: 40_000_000, startDate: `2027-${String((i % 12) + 1).padStart(2, '0')}-05` }, i * 17), data);
      if (wait) w = autoplay(w, wait, i);
      const from = w.date, end = addDays(from, 120);
      while (w.date < end) {
        const c = w.inbox[0];
        if (!c) { w = runToNext(w); continue; }
        if (findEvent(w, c.def)) { ids.add(c.def); met++; }
        const o = viewCard(w, c).choices.filter((x) => !x.locked); w = decide(w, c.id, o[c.id % o.length]!.id).world;
      }
    }
    const w = applyWorldData(world(), data), dept: Record<string, number> = {};
    for (const id of ids) { const d = findEvent(w, id)!.dept; dept[d] = (dept[d] ?? 0) + 1; }
    variety[name] = { possible: ids.size, met: met / 24, dept };
  }
  mkdirSync('node_modules/.review', { recursive: true });
  writeFileSync(`node_modules/.review/${shard}.json`, JSON.stringify({ variety, rows, events: data.events.map((e) => e.id) }));
}
