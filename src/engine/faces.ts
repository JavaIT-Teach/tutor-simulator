/** A picture for everybody on the team. The people in them do not exist: a computer made them. See public/faces/README.md. */
import type { World } from './types';
import data from '../data/faces.json';

const COUNT = data.count, YOUNG = new Set(data.young);
/** Stories that only fit a young face, and those that only fit an older one. */
const FRESH = /finished university|after school|in the mornings|never taught/i, LONG = /fifteen years/i;
type Pool = keyof typeof COUNT;
type Look = 'c' | 'r' | 'k';
const SLAVIC = new Set(['Denis', 'Kseniya', 'Polina', 'Vera', 'Ivan', 'Olga', 'Sergey', 'Natalya', 'Dmitriy', 'Elena', 'Anna', 'Mikhail', 'Pavel', 'Oleg', 'Svetlana', 'Irina', 'Ekaterina']);
const STEPPE = new Set(['Aigerim', 'Daniyar', 'Dana', 'Ayjan', 'Nursultan', 'Aibek', 'Asel']);
const KOREAN = /^(Kim|Pak|Tsoy|Lee|Li|Khan|Ten|Yun|Kan|Shin|Tyan|Nam|Ogay|Tskhay|Khvan)$/;
const HER = new Set(['Yuna', 'Lusine', 'Vera', 'Anahit', 'Svetlana', 'Irina', 'Elena', 'Olga', 'Anna']);
/** Which pictures fit a name: first the best set, then the others for the same sex when the team is very big. */
export function setsFor(name: string): Pool[] {
  const [a = '', b = ''] = name.split(' '), sex = HER.has(a) || /([oe]va|ina|aya)$/.test(b) ? 'f' : 'm';
  const best: Look = KOREAN.test(b) || STEPPE.has(a) ? 'k' : SLAVIC.has(a) ? 'r' : 'c';
  return ({ c: ['c', 'k', 'r'], k: ['k', 'c', 'r'], r: ['r', 'c', 'k'] } as const)[best].map((l) => `${l}${sex}` as Pool);
}
export const isFace = (x: unknown): x is string => { const m = typeof x === 'string' && /^([crk][fm])(\d+)$/.exec(x); return !!m && Number(m[2]) < COUNT[m[1] as Pool]; };
/** Give a picture to everybody without one. They keep it, and nobody shares one until the pictures run out. Does not touch the game's own luck. */
export function giveFaces(w: World) {
  const all = [...w.staff, ...w.candidates], used = new Map<string, number>(); for (const s of all) if (isFace(s.face)) used.set(s.face, (used.get(s.face) ?? 0) + 1);
  for (const s of all) {
    if (isFace(s.face)) continue;
    const list = setsFor(s.name).flatMap((k) => { const n = COUNT[k], from = (Math.imul(s.id ^ w.seed, 2654435761) >>> 0) % n; return Array.from({ length: n }, (_, i) => `${k}${(from + i) % n}`); });
    const age = FRESH.test(s.about) ? true : LONG.test(s.about) ? false : undefined;
    s.face = (age !== undefined && list.find((f) => !used.has(f) && YOUNG.has(f) === age)) || (list.find((f) => !used.has(f)) ?? list.reduce((a, f) => (used.get(f)! < used.get(a)! ? f : a))); used.set(s.face, (used.get(s.face) ?? 0) + 1);
  }
}
