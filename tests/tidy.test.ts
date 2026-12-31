import { describe, expect, it } from 'vitest';
import { rich } from './late';
import { activeStudents, cash, clone, membersOf, monthlyPicture, openGroups, settled, still, totals } from '../src/engine/core';
import { addDays } from '../src/engine/dates';
import { adResult, everybody, freeResults, studentWorth } from '../src/engine/market';
import { advise } from '../src/engine/advice';
import { exportSave, importSave, migrate } from '../src/engine/save';
import { nextDay, upcoming } from '../src/engine/sim';
import { tidy, untidy } from '../src/engine/tidy';
import { bankSum } from '../src/engine/office';
import type { World } from '../src/engine/types';

/** Two more years of history behind a rich world. */
function long(): World {
  const w = clone(rich(1)), from = activeStudents(w)[0]!, day = (n: number) => addDays(w.date, -n); let id = 900_000;
  w.campaigns.push({ id: 899_999, channel: 'telegram', district: from.district, budget: 1_000_000, from: day(700), until: day(686), expected: 5 });
  for (let i = 0; i < 60; i++) {
    const s = { ...clone(w).students.find((x) => x.id === from.id)!, id: id++, name: `Old ${i}`, status: 'left' as const, askedOn: day(690), joinedOn: day(690), via: i % 2 ? 'telegram' : 'friends', campaign: i % 2 ? 899_999 : undefined }; delete s.aim; delete s.groupId; w.students.push(s);
    for (let k = 0; k < 14; k++) w.ledger.push({ id: id++, date: day(690 - k * 30), category: 'fees', amount: 100_000 + i, note: 'x', dueOn: day(690 - k * 30), paidOn: day(690 - k * 30), studentId: s.id });
  }
  for (let i = 0; i < 4000; i++) w.log.push({ id: id++, date: day(690 - i % 500), dept: 'students', title: `Old news ${i}`, causes: [], ...(i % 50 === 0 && { major: true }) });
  w.nextId = id; return w;
}
const sums = (w: World) => [cash(w), bankSum(w), studentWorth(w), freeResults(w).map((x) => [x.id, x.row]), w.campaigns.map((c) => adResult(w, c)), totals(w, addDays(w.date, -180), w.date), totals(w, '2000-01-01', w.date), everybody(w).length, monthlyPicture(w)];

describe('a long career stays light', () => {
  it('old history becomes smaller and no total changes', () => {
    const w = long(), a = clone(w); tidy(a);
    expect(sums(a)).toEqual(sums(w)); expect(a.ledger.length).toBeLessThan(w.ledger.length - 700); expect(a.log.length).toBeLessThan(w.log.length - 3000); expect(a.past!.length).toBeGreaterThanOrEqual(60);
    expect(adResult(a, a.campaigns.at(-1)!).paidBack).toBeTruthy(); expect(importSave(exportSave(a))).toEqual(JSON.parse(JSON.stringify(a)));
    const b = clone(a); tidy(b); expect(sums(b)).toEqual(sums(w)); expect(b).toEqual(a);
  });
  it('opening a heavy save makes it light once, and leaves the saved one alone', () => {
    const w = long(), text = JSON.stringify(w); expect(untidy(w)).toBe(true);
    const a = migrate(w); expect(untidy(a)).toBe(false); expect(cash(a)).toBe(cash(w)); expect(JSON.stringify(w)).toBe(text); expect(migrate(a)).toBe(a);
  });
});
describe('worked out once', () => {
  const view = (w: World) => [cash(w), activeStudents(w), openGroups(w).map((g) => membersOf(w, g.id)), monthlyPicture(w), advise(w), upcoming(w), upcoming(w, 20)];
  it('gives the same answers, and never old ones after a change', () => {
    const w = clone(rich(1)), kept = settled(clone(w)); expect(view(kept)).toEqual(view(w)); expect(view(kept)).toEqual(view(w));
    const next = nextDay(kept), fresh = nextDay(w); expect(next).toEqual(fresh); expect(view(next)).toEqual(view(fresh)); expect(view(kept)).toEqual(view(w));
    openGroups(kept).length = 0; membersOf(kept, w.groups[0]!.id).length = 0; expect(view(kept)).toEqual(view(w));
    still(w, () => cash(w)); w.ledger.pop(); expect(cash(w)).toBe(cash(clone(w)));
  });
});
