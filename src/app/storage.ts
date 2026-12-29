/**
 * Storage on this device. The main copy is in IndexedDB. Phones sometimes cut that connection,
 * for example when the screen locks, so each write reconnects and tries again. If it still fails,
 * a spare copy goes to localStorage. A spare copy only exists while it is newer than the main one.
 */
let db: Promise<IDBDatabase> | undefined;
const spare = (key: string) => `tutor-simulator:${key}`;

function reset() { db?.then((d) => d.close(), () => {}); db = undefined; }
const open = () => (db ??= new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('tutor-simulator', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('box');
  r.onsuccess = () => { r.result.onclose = () => { db = undefined; }; r.result.onversionchange = reset; ok(r.result); };
  r.onerror = () => no(r.error);
}));
const within = <T,>(p: Promise<T>) => new Promise<T>((ok, no) => {
  const t = setTimeout(() => no(new Error('The database did not answer')), 4000);
  p.then((v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); no(e); });
});
/** Do something with the database; if the connection is dead, reconnect once. */
async function solid<T>(job: (d: IDBDatabase) => Promise<T>): Promise<T> {
  try { return await within(open().then(job)); } catch { reset(); return within(open().then(job)); }
}

/** Instant spare copy. Safe to call while the app is being closed. */
export function writeSpare(key: string, value: unknown): boolean {
  try { localStorage.setItem(spare(key), JSON.stringify(value)); return true; } catch { return false; }
}
export async function read<T>(key: string): Promise<T | undefined> {
  try { const s = localStorage.getItem(spare(key)); if (s) return JSON.parse(s) as T; } catch { /* no usable spare copy */ }
  return solid((d) => new Promise<T | undefined>((ok, no) => {
    const r = d.transaction('box').objectStore('box').get(key);
    r.onsuccess = () => ok(r.result as T); r.onerror = () => no(r.error);
  }));
}

let line: Promise<unknown> = Promise.resolve();
const latest = new Map<string, number>();
/** Writes run one after another. Throws only if both places refuse. */
export function write(key: string, value: unknown): Promise<void> {
  const turn = (latest.get(key) ?? 0) + 1;
  latest.set(key, turn);
  const run = line.then(async () => {
    if (latest.get(key) !== turn) return; // a newer version is already waiting
    try {
      await solid((d) => new Promise<void>((ok, no) => {
        const t = d.transaction('box', 'readwrite');
        t.objectStore('box').put(value, key);
        t.oncomplete = () => ok(); t.onerror = () => no(t.error); t.onabort = () => no(t.error);
      }));
      if (latest.get(key) === turn) try { localStorage.removeItem(spare(key)); } catch { /* nothing to clean */ }
    } catch (e) { if (!writeSpare(key, value)) throw e; }
  });
  line = run.catch(() => {});
  return run;
}
