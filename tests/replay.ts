import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { activeStudents, cash } from '../src/engine/core';
import { decide, viewCard } from '../src/engine/cards';
import { findEvent } from '../src/engine/effects';
import { applyWorldData, parseWorldData } from '../src/engine/worldData';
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
  mkdirSync('node_modules/.review', { recursive: true });
  writeFileSync(`node_modules/.review/${shard}.json`, JSON.stringify({ rows, events: data.events.map((e) => e.id) }));
}
