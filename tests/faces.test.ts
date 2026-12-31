import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import data from '../src/data/faces.json';
import people from '../src/data/people.json';
import { giveFaces, isFace, setsFor } from '../src/engine/faces';
import { exportSave, importSave, migrate } from '../src/engine/save';
import { applicants } from '../src/engine/staff';
import { rich } from './late';

const COUNT = data.count;
describe('faces of the team', () => {
  it('every picture exists, and none is left over', () => {
    const want = Object.entries(COUNT).flatMap(([k, n]) => Array.from({ length: n }, (_, i) => `${k}${i}.webp`)); for (const f of want) expect(existsSync(`public/faces/${f}`), f).toBe(true);
    expect(readdirSync('public/faces').filter((f) => f.endsWith('.webp'))).toHaveLength(want.length);
  });
  it('fit the name', () => {
    const men = ['Denis Volkov', 'Rinat Galimov', 'Jasur Toshmatov', 'Artur Pak', 'Otabek Juraev', 'Daniyar Akhmetov', 'Sardor Mirzaev', 'Timur Valiev', 'Komron Sharipov', 'Bekzod Nazarov'];
    for (const n of people.staff) expect(setsFor(n)[0]!.endsWith('f'), n).toBe(!men.includes(n));
    expect(setsFor('Yuna Kim')[0]).toBe('kf'); expect(setsFor('Denis Volkov')[0]).toBe('rm'); expect(setsFor('Malika Yusupova')[0]).toBe('cf');
  });
  it('somebody fresh from university looks young', () => { for (let k = 1; k < 30; k++) { const w = rich(1); w.staff = w.staff.slice(0, 4); w.seed = k; for (const s of w.staff) { delete s.face; s.about = 'Just finished university'; } giveFaces(w); expect(w.staff.every((s) => data.young.includes(s.face!))).toBe(true); } });
  it('nobody shares one, and an old game keeps the same faces every time', () => {
    const w = rich(1), all = w.staff.map((s) => s.face); expect(all.every(isFace)).toBe(true); expect(new Set(all).size).toBe(all.length);
    for (const s of w.staff) delete s.face; const a = migrate(w), b = migrate(w); expect(w.staff[0]!.face).toBeUndefined(); expect(a.staff.map((s) => s.face)).toEqual(b.staff.map((s) => s.face)); expect(a.rng).toBe(w.rng);
    expect(importSave(exportSave(a)).staff).toEqual(a.staff); expect(migrate(a)).toBe(a);
  });
  it('a very big team still gets pictures, and a broken one is replaced', () => {
    const w = rich(2); for (let i = 0; i < 260; i++) { applicants(w, 'teacher', 90_000); w.staff.push(w.candidates[0]!); } expect(w.staff.every((s) => isFace(s.face))).toBe(true);
    w.staff[0]!.face = '../x'; giveFaces(w); expect(isFace(w.staff[0]!.face)).toBe(true); expect(isFace('cf999')).toBe(false);
  });
});
