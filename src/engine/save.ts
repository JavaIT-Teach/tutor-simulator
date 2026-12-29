import type { World } from './types';
import { ASSUMPTIONS, PARTS, working } from './core';
import { newRivals, viaOf } from './market';
import { DISTRICTS, dist } from './core';
import { meet, newMind, newParent } from './people';
import { validDate } from './dates';
import { viewCard } from './cards';

const MARK = 'tutor-simulator-save';
export const exportSave = (w: World) => JSON.stringify({ app: MARK, schema: w.schema, world: w });

/**
 * Bring a career from an older version up to date. Nothing the player did is changed:
 * people only gain the personality, parents and progress that this version needs.
 */
export function migrate(old: World): World {
  if ((old.schema as number) === 5) return old;
  const w = structuredClone(old) as World;
  w.contacts ??= []; w.talks ??= [];
  // use a separate random stream, so upgrading does not change the career's own luck
  const luck = w.rng; w.rng = (w.seed ^ 0x5bd1e995) >>> 0;
  const market = ASSUMPTIONS.find((a) => a.id === 'price.market')!.value;
  for (const s of w.students) {
    s.mind ??= newMind(w, s.budget < market * 0.9);
    if (!s.adult) s.parent ??= newParent(w);
    s.progress ??= Math.min(90, 10 + s.attended * 1.1);
  }
  if ((old.schema as number) < 2 && working(w)) { const n = w.log.length; meet(w, 'employer', 0); w.log.length = n; }
  // Stage 3: everyone gets a home district. The base has normal room prices, so costs stay the same.
  w.business.base ??= 'mirzo'; w.business.space ??= 'cowork'; w.business.thanks ??= 0;
  w.campaigns ??= []; w.rivals ??= newRivals(market); w.standing ??= {};
  const near = ['mirzo', 'mirzo', 'yunusabad', 'yashnabad', 'mirabad'];
  for (const s of w.students) { s.district ??= near[s.id % near.length]!; s.via ??= viaOf(s.source); }
  // Stage 4: a team, and the steps they follow
  w.staff ??= []; w.candidates ??= []; w.sops ??= {}; w.runs ??= [];
  // Stage 5: papers, things you teach with, debts. Careers that were running had receipts by default.
  w.law ??= { files: 'me', agreement: 'none', ...(w.business.registeredOn && { receipts: w.business.registeredOn }) }; w.kit ??= [{ id: 0, kind: 'laptop', grade: 'used', on: w.setup.startDate, wear: 35 }]; w.debts ??= []; w.paper ??= 1; w.sold ??= 0;
  w.rng = luck;
  w.schema = 5;
  return w;
}

/** Read a save file. Throws a plain-English error instead of loading something broken. */
export function importSave(text: string): World {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error('This file is not a Tutor Simulator save.'); }
  const o = raw as { app?: string; world?: World };
  if (o?.app !== MARK || !o.world) throw new Error('This file is not a Tutor Simulator save.');
  let w = o.world;
  if (![1, 2, 3, 4, 5].includes(w.schema)) throw new Error('This save was made by a newer version. Update the app first.');
  const lists = [w.students, w.groups, w.commitments, w.ledger, w.inbox, w.scheduled, w.log];
  const numbers = [w.rng, w.nextId, w.me?.energy, w.me?.health, w.me?.family, w.me?.skill, w.business?.price, w.business?.reputation, w.job?.salary, w.setup?.monthlyExpenses, w.loan];
  const ok = lists.every(Array.isArray) && numbers.every(Number.isFinite) && validDate(w.date) && validDate(w.setup.startDate)
    && w.ledger.every((e) => Number.isInteger(e.amount)) && w.setup.busyParts.every((p) => PARTS.includes(p));
  if (!ok) throw new Error('This save file is damaged, so it was not loaded.');
  try { w = migrate(w); } catch { throw new Error('This save file is damaged, so it was not loaded.'); }
  const known = new Set(ASSUMPTIONS.map((a) => a.id));
  if (!w.feed || !Array.isArray(w.feed.events) || !w.feed.values) w.feed = { updatedOn: w.date, values: {}, events: [] };
  w.overrides = Object.fromEntries(Object.entries(w.overrides ?? {}).filter(([k, v]) => known.has(k) && Number.isFinite(v)));
  if (!DISTRICTS.some((d) => d.id === w.business.base) || !Number.isFinite(dist(w, w.business.base, 'rent'))) throw new Error('This save file is damaged, so it was not loaded.');
  try { for (const c of w.inbox) viewCard(w, c); } catch { throw new Error('This save file is damaged, so it was not loaded.'); }
  return w;
}
