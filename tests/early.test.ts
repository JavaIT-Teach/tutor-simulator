import { describe, expect, it } from 'vitest';
import type { Student, World } from '../src/engine/types';
import { fullPrice, membersOf, monthlyPicture, openGroups, setRate } from '../src/engine/core';
import { decide, moveGroup, viewCard } from '../src/engine/cards';
import { earlyDay, letChoose } from '../src/engine/early';
import { groupMoney } from '../src/engine/advice';
import { gather, mergeInto, placeOdds, placesFor } from '../src/engine/places';
import { exportSave, importSave } from '../src/engine/save';
import { joinGroup, newLead, tick } from '../src/engine/sim';
import { autoplay, live, world } from './helpers';

const solo = (seed = 3) => { const w = live({ hasJob: false, savings: 30_000_000, price: 700_000 }, seed); w.business.registeredOn = w.date; w.business.space = 'cowork'; return w; };
const easy = (w: World, o: Partial<Student> = {}) => { const s = newLead(w, 'x'); Object.assign(s, { trust: 95, budget: 2_000_000, adult: true, part: 'evening', level: 2, district: w.business.base, reliability: 2, onlineOk: false, price: 700_000, status: 'waiting', waitingSince: w.date }, o); return s; };
/** A group of n that began online today. */
const begin = (w: World, n: number, o: Partial<Student> = {}) => { w.groups.push({ id: 900, pattern: 'A', part: 'evening', place: 'online', openedOn: w.date, roomOwed: 0, lessons: 0, start: { by: '2027-01-31' } }); const l = Array.from({ length: n }, () => { const s = easy(w, o); joinGroup(w, s, 900); return s; }); return { g: w.groups.at(-1)!, l }; };
const card = (w: World) => { earlyDay(w); return w.inbox.at(-1); };
const answer = (w: World, id: string) => { const x = decide(w, w.inbox.at(-1)!.id, id); return { ...x, g: x.world.groups.find((g) => g.id === 900)! }; };

describe('start online, move to class later', () => {
  it('a small group pays 30% less, and the group promises a class in a month', () => {
    const w = solo(), a = easy(w), b = easy(w); gather(w, { spot: { pattern: 'A', part: 'evening', slot: 0 }, place: 'online' }, [a.id, b.id]); const g = openGroups(w)[0]!;
    expect(g.start?.by).toBe('2027-01-31'); const m = membersOf(w, g.id); expect(m.length).toBeGreaterThan(0); for (const s of m) { expect(s.price).toBe(490_000); expect(fullPrice(s)).toBe(700_000); } expect(w.ledger.at(-1)!.amount).toBe(490_000);
    expect(monthlyPicture(w).fees).toBe(490_000 * m.length); expect(placesFor(w, easy(w)).some((p) => p.hint.includes('30% off'))).toBe(true);
  });
  it('the fifth student opens the class: full price, and it costs a room', () => {
    const w = solo(), { g, l } = begin(w, 4); expect(card(w)).toBeUndefined(); joinGroup(w, easy(w), 900); expect(card(w)!.def).toBe('earlyMove'); expect(groupMoney(w, g).fees).toBe(5 * 490_000); expect(groupMoney(w, { ...g, place: 'room' }).fees).toBe(3_500_000);
    const v = viewCard(w, w.inbox[0]!); expect(v.choices.map((c) => c.id)).toEqual(['room:', 'later']); const r = answer(w, 'room:'); expect(r.g.place).toBe('room'); expect(r.g.start).toBeUndefined(); for (const s of membersOf(r.world, 900)) { expect(s.price).toBe(700_000); expect(s.off).toBeUndefined(); } expect(l[0]!.price).toBe(490_000);
  });
  it('after a month four are sure of a class, and three may choose', () => { for (const [n, def] of [[4, 'earlyMove'], [3, 'earlyShort'], [1, 'earlyShort']] as const) { const w = solo(); begin(w, n); w.date = '2027-01-30'; expect(card(w)).toBeUndefined(); w.date = '2027-01-31'; expect(card(w)!.def).toBe(def); expect(viewCard(w, w.inbox[0]!).choices.map((c) => c.id)).toContain('break'); } });
  it('each of them stays, changes group, or gets money back, and nobody is lost on the way', () => {
    let stay = 0, moved = 0, back = 0; for (let i = 0; i < 25; i++) { const w = solo(i + 1), { g, l } = begin(w, 3, { trust: 50 }); w.groups.push({ id: 901, pattern: 'B', part: 'evening', place: 'room', openedOn: w.date, roomOwed: 0, lessons: 0 }); joinGroup(w, easy(w), 901); w.date = '2027-01-20'; letChoose(w, g);
      for (const s of l) { if (s.status === 'left') { back++; expect(w.ledger.some((e) => e.studentId === s.id && e.amount < 0)).toBe(true); expect(s.off).toBeUndefined(); } else if (s.groupId === 901) { moved++; expect(s.price).toBe(700_000); } else { stay++; expect(s.price).toBe(490_000); } } expect(g.closedOn || !g.start!.by).toBeTruthy(); }
    expect(moved).toBeGreaterThan(0); expect(stay).toBeGreaterThan(0); expect(back).toBeGreaterThan(0);
  });
  it('a group that stayed online still moves when a fifth person comes', () => { const w = solo(), { g } = begin(w, 4); g.start = {}; w.date = '2027-05-01'; expect(card(w)).toBeUndefined(); joinGroup(w, easy(w), 900); expect(card(w)!.def).toBe('earlyMove'); });
  it('a broken promise costs trust, your name and the next offer', () => {
    const w = solo(), { l } = begin(w, 4); w.date = '2027-02-01'; card(w); const s = easy(w), sum = (x: World) => placeOdds(x, s, 'evening', 'online')!.reduce((n, m) => n + m.add, 0), r = answer(w, 'break'); expect(r.world.business.reputation).toBe(w.business.reputation - 2); expect(membersOf(r.world, 900)[0]!.trust).toBeLessThan(l[0]!.trust); expect(sum(r.world)).toBeCloseTo(sum(w) - 0.2); earlyDay(r.world); expect(r.world.inbox).toHaveLength(0);
  });
  it('two more weeks can be asked for once', () => { const w = solo(); begin(w, 4); w.date = '2027-01-31'; card(w); const r = answer(w, 'more'); expect(r.g.start!.by).toBe('2027-02-14'); r.world.date = '2027-02-14'; expect(card(r.world)!.def).toBe('earlyMove'); expect(viewCard(r.world, r.world.inbox[0]!).choices.map((c) => c.id)).not.toContain('more'); });
  it('some people do not come along to class, more of them from far away', () => {
    const left = (district: string) => { let n = 0; for (let i = 0; i < 40; i++) { const w = solo(i + 1); begin(w, 4, { trust: 50, district }); n += 4 - membersOf(moveGroup(w, 900, 'room'), 900).length; } return n; };
    const near = left('mirzo'), far = left('sergeli'); expect(near).toBeGreaterThan(0); expect(near).toBeLessThan(40); expect(far).toBeGreaterThan(near);
  });
  it('a place that holds three moves at three, and a full room says so', () => { const w = solo(); w.business.space = 'cafe'; begin(w, 3); expect(card(w)!.def).toBe('earlyMove'); const x = solo(); x.business.space = 'own'; begin(x, 5); x.groups.push({ id: 901, pattern: 'A', part: 'evening', place: 'room', openedOn: x.date, roomOwed: 0, lessons: 0 }); joinGroup(x, easy(x), 901); card(x); expect(viewCard(x, x.inbox[0]!).choices[0]!.locked).toBe('Your room is taken then'); });
  it('fewer people like online now: about a third of adults and a fifth of pupils', () => { const w = live(), l = Array.from({ length: 900 }, () => newLead(w, 'x')), share = (a: boolean) => { const x = l.filter((s) => s.adult === a); return x.filter((s) => s.onlineOk).length / x.length; }; expect(share(true)).toBeCloseTo(0.35, 0); expect(share(true)).toBeLessThan(0.45); expect(share(false)).toBeLessThan(0.28); });
  it('parents say yes less often than adults', () => { const w = solo(), p = (adult: boolean) => placeOdds(w, easy(w, { adult }), 'evening', 'online')!.reduce((n, m) => n + m.add, 0); expect(p(true)).toBeGreaterThan(p(false) + 0.05); });
  it('moving to another group brings the price of that group, and the price comes back exactly', () => {
    const w = solo(); begin(w, 1); w.groups.push({ id: 901, pattern: 'B', part: 'evening', place: 'room', openedOn: w.date, roomOwed: 0, lessons: 0 }); joinGroup(w, easy(w), 901); const r = mergeInto(w, 900, 901).world; for (const s of membersOf(r, 901)) expect(s.price).toBe(700_000);
    for (const p of [500_000, 650_000, 770_000, 1_230_000]) { const s = easy(w, { price: p }); setRate(w, s, true); setRate(w, s, true); expect(s.price).toBe(Math.round(p * 0.7)); setRate(w, s, false); expect(s.price).toBe(p); }
  });
  it('three months paid ahead have one cheap month', () => { const w = solo(); begin(w, 0); joinGroup(w, easy(w, { prepaid: 3 }), 900); expect(w.ledger.at(-1)!.amount).toBe(490_000 + 1_400_000); });
  it('careers from before keep their old rules', () => { const w = world({ hasJob: false }); w.business.registeredOn = w.date; const s = easy(w); gather(w, { spot: { pattern: 'A', part: 'evening', slot: 0 }, place: 'online' }, [s.id]); for (const g of w.groups) expect(g.start).toBeUndefined(); expect(s.off).toBeUndefined(); });
  it('is saved and runs for a year', () => { const w = solo(); begin(w, 4); const x = importSave(exportSave(w)); expect(x.groups).toEqual(w.groups); tick(x); autoplay(x, 365, 5); });
});
