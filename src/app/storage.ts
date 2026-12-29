/** One small IndexedDB box. Everything the player types stays here, on this device. */
let db: Promise<IDBDatabase> | undefined;
const open = () => (db ??= new Promise((ok, no) => {
  const r = indexedDB.open('tutor-simulator', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('box');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
}));
export async function read<T>(key: string): Promise<T | undefined> {
  const d = await open();
  return new Promise((ok, no) => { const r = d.transaction('box').objectStore('box').get(key); r.onsuccess = () => ok(r.result as T); r.onerror = () => no(r.error); });
}
export async function write(key: string, value: unknown): Promise<void> {
  const d = await open();
  return new Promise((ok, no) => { const t = d.transaction('box', 'readwrite'); t.objectStore('box').put(value, key); t.oncomplete = () => ok(); t.onerror = () => no(t.error); t.onabort = () => no(t.error); });
}
