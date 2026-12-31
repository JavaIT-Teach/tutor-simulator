import 'fake-indexeddb/auto';
import { beforeEach, expect, it, vi } from 'vitest';
import { world } from './helpers';

const store = new Map<string, string>(), second = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
vi.stubGlobal('caches', { open: async () => ({ put: async (k: string, r: Response) => void second.set(k, await r.text()), match: async (k: string) => (second.has(k) ? new Response(second.get(k)) : undefined) }) });
vi.stubGlobal('navigator', { userAgent: 'test' });
/** Each call behaves like opening the game again. */
const open = async () => { vi.resetModules(); return import('../src/app/storage'); };
const wipe = () => new Promise<void>((ok) => { const r = indexedDB.deleteDatabase('tutor-simulator'); r.onsuccess = r.onblocked = () => ok(); });
const at = (date: string, seed = 7) => ({ ...world({}, seed), date });
beforeEach(async () => { store.clear(); second.clear(); vi.unstubAllEnvs(); const s = await open(); await s.write('career', undefined); await s.write('copies', undefined); await s.write('before-upgrade', undefined); });

it('says empty only when it could look', async () => { expect((await (await open()).loadCareer()).state).toBe('empty'); });
it('says it failed when the database does not answer, and never that there is no career', async () => {
  const s = await open(), real = indexedDB.open.bind(indexedDB); indexedDB.open = () => { throw new Error('gone'); };
  expect((await s.loadCareer()).state).toBe('failed'); indexedDB.open = real;
});
it('a career comes back after a restart, and after the database is lost', async () => {
  await (await open()).saveCareer(at('2028-01-01')); let got = await (await open()).loadCareer(); expect(got.state === 'found' && got.world.date).toBe('2028-01-01');
  await wipe(); got = await (await open()).loadCareer(); expect(got.state === 'found' && got.world.date).toBe('2028-01-01');
});
it('still saves when the database refuses', async () => {
  const s = await open(), real = indexedDB.open.bind(indexedDB); indexedDB.open = () => { throw new Error('gone'); };
  await s.saveCareer(at('2028-02-02')); indexedDB.open = real; const got = await (await open()).loadCareer(); expect(got.state === 'found' && got.world.date).toBe('2028-02-02');
});
it('an old window cannot overwrite a newer career', async () => {
  const a = await open(); await a.saveCareer(at('2028-01-01')); const b = await open(); await b.loadCareer(); await b.saveCareer(at('2028-06-06'));
  const back = await a.saveCareer(at('2028-01-02')); expect(back?.date).toBe('2028-06-06'); const got = await (await open()).loadCareer(); expect(got.state === 'found' && got.world.date).toBe('2028-06-06');
});
it('a new career keeps the old one, and copies stay few', async () => {
  const s = await open(); await s.saveCareer(at('2028-01-01', 1)); await s.saveCareer(at('2026-12-29', 2)); const list = await s.copies(); expect(list.find((c) => c.seed === 1)?.date).toBe('2028-01-01'); expect((await s.openCopy(list.find((c) => c.seed === 1)!.id))?.date).toBe('2028-01-01');
  for (let i = 10; i < 30; i++) await s.keepNow(at(`2028-01-${i}`, 2)); const l = await s.copies(); expect(l.filter((c) => c.seed === 2)).toHaveLength(6); expect(l.some((c) => c.seed === 1)).toBe(true);
});
it('finds the copy that the Stage 4 upgrade left behind', async () => { const s = await open(); await s.write('before-upgrade', at('2027-07-07')); expect((await s.copies()).map((c) => c.id)).toEqual(['before-upgrade']); });
it('a career too long for the quick copy still comes back on the last day, with all its news', async () => {
  const line = (id: number) => ({ id, date: '2028-01-01', dept: 'students' as const, title: `News ${id} ${'x'.repeat(200)}`, causes: [] }), first = { ...at('2028-01-01'), nextId: 5000, log: Array.from({ length: 4000 }, (_, i) => line(i + 1)) };
  const real = localStorage.setItem; localStorage.setItem = (k: string, v: string) => { if (v.length > 500_000) throw new Error('full'); store.set(k, v); };
  const s = await open(); await s.saveCareer(first); s.saveQuick({ ...first, date: '2028-01-05', nextId: 5001, log: [...first.log, line(5000)] }); localStorage.setItem = real; second.clear();
  const got = await (await open()).loadCareer(); if (got.state !== 'found') throw new Error(got.state);
  expect(got.world.date).toBe('2028-01-05'); expect(got.world.log).toHaveLength(4001); expect(got.world.log.at(-1)!.id).toBe(5000); expect(got.world.rest).toBeUndefined();
});
