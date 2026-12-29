import { parseWorldData, type WorldData } from '../engine/worldData';
import { read, write } from './storage';

declare const __WORLD__: unknown;

const newer = (a: WorldData, b: WorldData) => (b.updatedOn > a.updatedOn ? b : a);

/** The newest copy already on this phone: the one shipped with the app or the last one downloaded. */
export async function localWorld(): Promise<WorldData> {
  let best = parseWorldData(__WORLD__);
  try { const s = await read<unknown>('world'); if (s) best = newer(best, parseWorldData(s)); } catch { /* a bad stored copy is ignored */ }
  return best;
}
/** Look for a newer copy. Offline or broken data simply means we keep what we have. */
export async function fetchWorld(have: WorldData): Promise<WorldData | undefined> {
  try {
    const r = await fetch('./world/world.json', { cache: 'no-store' });
    if (!r.ok) return undefined;
    const d = parseWorldData(await r.json());
    if (d.updatedOn <= have.updatedOn) return undefined;
    await write('world', d);
    return d;
  } catch { return undefined; }
}
