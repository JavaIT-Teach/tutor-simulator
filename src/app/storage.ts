/**
 * Storage on this device.
 * - The career lives in IndexedDB, with a second copy in the cache storage and a quick one in localStorage.
 *   Opening the game uses the newest of the three, so one broken store cannot lose a career.
 * - Earlier copies are kept, and a career is never replaced by a different one without keeping it first.
 * - "Nothing is saved here" and "I could not look" are different answers. Only the first one may offer a new career.
 */
import type { World } from '../engine/types';

/** `rest`: old news and people who left are not in this copy. They are in the main one, up to this id and this many people. */
export type Saved = World & { savedAt?: number; by?: string; rest?: { id: number; past: number } };
export interface Copy { id: string; at: number; date: string; seed: number; people: number }
const ME = Math.random().toString(36).slice(2);
const KEEP = 6, EVERY = 10 * 60_000, SECOND = 20_000;

let db: Promise<IDBDatabase> | undefined;
const spare = (key: string) => `tutor-simulator:${key}`;
function reset() { db?.then((d) => d.close(), () => {}); db = undefined; }
const open = () => (db ??= new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('tutor-simulator', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('box');
  r.onsuccess = () => { r.result.onclose = () => { db = undefined; }; r.result.onversionchange = reset; ok(r.result); };
  r.onerror = () => no(r.error);
}));
const within = <T,>(p: Promise<T>, ms = 4000) => new Promise<T>((ok, no) => {
  const t = setTimeout(() => no(new Error('The database did not answer')), ms);
  p.then((v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); no(e); });
});
/** Do something with the database. Phones sometimes cut the connection, so reconnect once. */
async function solid<T>(job: (d: IDBDatabase) => Promise<T>): Promise<T> {
  try { return await within(open().then(job)); } catch { reset(); return within(open().then(job)); }
}
type Box = IDBObjectStore;
const box = <T,>(mode: IDBTransactionMode, job: (b: Box, done: (v: T) => void) => void) => solid((d) => new Promise<T>((ok, no) => {
  const t = d.transaction('box', mode); let out: T;
  t.oncomplete = () => ok(out); t.onerror = () => no(t.error); t.onabort = () => no(t.error ?? new Error('Stopped'));
  job(t.objectStore('box'), (v) => { out = v; });
}));
const get = <T,>(b: Box, key: string, then: (v: T | undefined) => void) => { const r = b.get(key); r.onsuccess = () => then(r.result as T | undefined); };

export const read = <T,>(key: string) => box<T | undefined>('readonly', (b, done) => get<T>(b, key, done));
export const write = (key: string, value: unknown) => box<void>('readwrite', (b) => { b.put(value, key); });

// ---------------- the second copy ----------------
const CACHE = 'tutor-simulator-career', FILE = './career-copy.json';
const putSecond = async (w: Saved) => { const c = await caches.open(CACHE); await c.put(FILE, new Response(JSON.stringify(w), { headers: { 'content-type': 'application/json' } })); };
const getSecond = async () => { const r = await (await caches.open(CACHE)).match(FILE); return r ? (await r.json()) as Saved : undefined; };
const getQuick = () => { const s = localStorage.getItem(spare('career')); return s ? (JSON.parse(s) as Saved) : undefined; };
const putQuick = (w: Saved) => { localStorage.setItem(spare('career'), JSON.stringify(w)); };
/** What the main copy surely holds. A long career is too big for the quick store, so there only the new part goes in. */
let sure: { seed: number; start: string; id: number; past: number } | undefined;
const mark = (w: World) => { sure = { seed: w.seed, start: w.setup.startDate, id: w.nextId, past: w.past?.length ?? 0 }; };
const partOf = (w: Saved): Saved | undefined => (sure && sure.seed === w.seed && sure.start === w.setup.startDate ? { ...w, rest: { id: sure.id, past: sure.past }, log: w.log.filter((l) => l.id >= sure!.id), past: (w.past ?? []).slice(sure.past) } : undefined);
/** Put the two parts together again. */
export function whole(part: Saved, main: Saved | undefined): Saved {
  const { rest, ...w } = part; if (!rest) return part;
  if (!main || main.seed !== w.seed || main.setup.startDate !== w.setup.startDate || main.nextId < rest.id) return w;
  return { ...w, log: [...main.log.filter((l) => l.id < rest.id), ...w.log], past: [...(main.past ?? []).slice(0, rest.past), ...(w.past ?? [])] };
}

// ---------------- the career ----------------
/** The save this window is building on, and the last one it wrote. */
let base = 0, lastCopy = 0, lastSecond = 0;
export let savedAt = 0;
export type Loaded = { state: 'found'; world: Saved } | { state: 'empty' } | { state: 'failed'; why: string };

const looks = (w: Saved | undefined) => (w && typeof w === 'object' && w.date && Array.isArray(w.students) ? w : undefined);
export async function loadCareer(): Promise<Loaded> {
  const [main, second, quick] = await Promise.allSettled([read<Saved>('career'), 'caches' in globalThis ? within(getSecond()) : Promise.resolve(undefined), Promise.resolve().then(getQuick)]);
  let best: Saved | undefined;
  // a quick copy without a time comes from an older version, where it only existed when it was the newest
  for (const [r, old] of [[quick, 1], [main, 0], [second, 0]] as const) {
    const w = r.status === 'fulfilled' ? looks(r.value) : undefined;
    if (w && (!best || (w.savedAt ?? old) > (best.savedAt ?? 1))) best = w;
  }
  const full = main.status === 'fulfilled' ? looks(main.value) : undefined;
  const other = second.status === 'fulfilled' ? looks(second.value) : undefined;
  if (best?.rest) best = whole(best, [full, other].find((x) => x && x.seed === best!.seed && x.nextId >= best!.rest!.id));
  if (full) mark(full);
  if (best) { base = savedAt = best.savedAt ?? 0; return { state: 'found', world: best }; }
  if (main.status === 'rejected') return { state: 'failed', why: (main.reason as Error)?.message ?? 'unknown' };
  if (main.value) return { state: 'failed', why: 'The saved career is damaged' };
  return { state: 'empty' };
}

const about = (w: Saved, at: number): Copy => ({ id: `${at}-${w.seed}`, at, date: w.date, seed: w.seed, people: w.students.filter((s) => s.status === 'active').length });
/** Keep a copy. The newest few stay, plus the last one of every other career. */
function keep(b: Box, w: Saved) {
  get<Copy[]>(b, 'copies', (have = []) => {
    // the same day of the same career only needs one copy
    const c = about(w, Date.now()), same = have.filter((x) => x.seed === c.seed && x.date === c.date);
    for (const x of same) b.delete(`copy:${x.id}`);
    const list = [c, ...have.filter((x) => !same.includes(x))], seen = new Map<number, number>(), stay: Copy[] = [];
    for (const x of list) { const n = seen.get(x.seed) ?? 0; seen.set(x.seed, n + 1); if (n < (x.seed === w.seed ? KEEP : 1) && stay.length < KEEP + 5) stay.push(x); else b.delete(`copy:${x.id}`); }
    b.put(w, `copy:${c.id}`); b.put(stay, 'copies');
  });
}
/** Everything that can be opened again, with the two copies that older versions of the game left behind. */
export async function copies(): Promise<Copy[]> {
  const list = (await read<Copy[]>('copies').catch(() => undefined)) ?? [];
  for (const key of ['before-upgrade', 'previous']) {
    const w = looks(await read<Saved>(key).catch(() => undefined));
    if (w && !list.some((c) => c.seed === w.seed && c.date === w.date)) list.push({ ...about(w, w.savedAt ?? 0), id: key });
  }
  return list;
}
export const openCopy = (id: string) => read<Saved>(id === 'previous' || id === 'before-upgrade' ? id : `copy:${id}`);
export const keepNow = (w: World) => box<void>('readwrite', (b) => keep(b, w));

let line: Promise<unknown> = Promise.resolve(), turn = 0;
/**
 * Save the career. Gives back a newer career if another window has played on in the meantime;
 * then nothing is overwritten. Throws only if every store refuses.
 */
export function saveCareer(x: World): Promise<Saved | undefined> {
  const mine = ++turn;
  const run = line.then(async () => {
    if (mine !== turn) return undefined; // a newer save is already waiting
    const now = Math.max(Date.now(), base + 1), w: Saved = { ...x, savedAt: now, by: ME };
    let newer: Saved | undefined, failed: unknown;
    try {
      newer = await box<Saved | undefined>('readwrite', (b, done) => get<Saved>(b, 'career', (old) => {
        if (old && old.seed === w.seed && old.by !== ME && (old.savedAt ?? 0) > base) { keep(b, w); done(old); return; }
        if (old && looks(old) && (old.seed !== w.seed || old.setup.startDate !== w.setup.startDate)) keep(b, old);
        else if (now - lastCopy > EVERY) { keep(b, w); lastCopy = now; }
        b.put(w, 'career');
      }));
      mark(newer ?? w);
      if (newer) { base = savedAt = newer.savedAt ?? 0; return newer; }
    } catch (e) { failed = e; }
    if (failed || now - lastSecond > SECOND) {
      const two = await Promise.allSettled([within(putSecond(w)), ...(failed ? [Promise.resolve().then(() => putQuick(w))] : [])]);
      if (two[0]!.status === 'fulfilled') lastSecond = now;
      if (failed && two.every((r) => r.status === 'rejected')) throw failed;
    }
    base = savedAt = now;
    return undefined;
  });
  line = run.catch(() => {});
  return run;
}
/** Instant copies for the moment the app is put away. */
export function saveQuick(x: World) {
  const w: Saved = { ...x, savedAt: Math.max(Date.now(), base + 1), by: ME };
  try { putQuick(w); } catch {
    try { const part = partOf(w); if (part) putQuick(part); else localStorage.removeItem(spare('career')); } catch { try { localStorage.removeItem(spare('career')); } catch { /* storage is blocked */ } }
  }
  if ('caches' in globalThis) void putSecond(w).catch(() => {});
}
/** What is on this phone now, if another window has played further than this one. */
export async function newerElsewhere(): Promise<Saved | undefined> {
  const w = looks(await read<Saved>('career').catch(() => undefined));
  if (!w || w.by === ME || (w.savedAt ?? 0) <= base) return undefined;
  base = savedAt = w.savedAt!; return w;
}

// ---------------- where the game is running ----------------
export const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const ua = navigator.userAgent, ios = /iPhone|iPad/.test(ua);
/** Opened inside another app (a chat or a mail app). Those windows can forget everything when they close. */
export const insideApp = () => !installed() && (/Telegram|Instagram|FBA[NV]|Line\/|; wv\)/.test(ua) || (ios && !/Safari\//.test(ua)));
export const onPhone = ios || /Android/.test(ua);
export const homeScreen = ios ? 'In Safari, tap Share, then Add to Home Screen.' : 'In Chrome, open the menu, then Add to Home screen.';
