import type { World } from './types';
import { ASSUMPTIONS, PARTS } from './core';
import { validDate } from './dates';
import { viewCard } from './cards';

const MARK = 'tutor-simulator-save';
export const exportSave = (w: World) => JSON.stringify({ app: MARK, schema: w.schema, world: w });

/** Read a save file. Throws a plain-English error instead of loading something broken. */
export function importSave(text: string): World {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error('This file is not a Tutor Simulator save.'); }
  const o = raw as { app?: string; world?: World };
  if (o?.app !== MARK || !o.world) throw new Error('This file is not a Tutor Simulator save.');
  const w = o.world;
  if (w.schema !== 1) throw new Error('This save was made by a newer version. Update the app first.');
  const lists = [w.students, w.groups, w.commitments, w.ledger, w.inbox, w.scheduled, w.log];
  const numbers = [w.rng, w.nextId, w.me?.energy, w.me?.health, w.me?.family, w.me?.skill, w.business?.price, w.business?.reputation, w.job?.salary, w.setup?.monthlyExpenses, w.loan];
  const ok = lists.every(Array.isArray) && numbers.every(Number.isFinite) && validDate(w.date) && validDate(w.setup.startDate)
    && w.ledger.every((e) => Number.isInteger(e.amount)) && w.setup.busyParts.every((p) => PARTS.includes(p));
  if (!ok) throw new Error('This save file is damaged, so it was not loaded.');
  const known = new Set(ASSUMPTIONS.map((a) => a.id));
  if (!w.feed || !Array.isArray(w.feed.events) || !w.feed.values) w.feed = { updatedOn: w.date, values: {}, events: [] };
  w.overrides = Object.fromEntries(Object.entries(w.overrides ?? {}).filter(([k, v]) => known.has(k) && Number.isFinite(v)));
  try { for (const c of w.inbox) viewCard(w, c); } catch { throw new Error('This save file is damaged, so it was not loaded.'); }
  return w;
}
