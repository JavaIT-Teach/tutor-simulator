import { describe, expect, it } from 'vitest';
import type { World } from '../src/engine/types';
import { cash, livingNow, monthlyPicture, week } from '../src/engine/core';
import { IDEAS, buyBlock, buyOnce, dropLife, giveBack, lifeOk, lift, saveLife, setLiving } from '../src/engine/life';
import { exportSave, importSave } from '../src/engine/save';
import { newWorld, tick, upcoming } from '../src/engine/sim';
import { leap } from '../src/engine/path';
import { SETUP, autoplay, live, world } from './helpers';

const GYM = { name: 'Gym', cost: 400_000, hours: 4, good: 'health' as const }, TRIP = { name: 'Trip', cost: 1_500_000, hours: 0, good: 'energy' as const };
const until = (w: World, d: string) => { while (w.date < d) { w.inbox = []; tick(w); } return w; };

describe('your own life', () => {
  it('a gym is paid today, then every month on the same day', () => {
    const w = world({ savings: 50_000_000 }); w.date = '2027-01-10'; const x = saveLife(w, GYM); expect(cash(w) - cash(x)).toBe(400_000); expect(w.life).toBeUndefined(); expect(upcoming(x, 40).some((u) => u.date === '2027-02-10' && u.label.startsWith('Gym'))).toBe(true);
    until(x, '2027-03-11'); expect(x.ledger.filter((e) => e.note === 'Gym').map((e) => e.date)).toEqual(['2027-01-10', '2027-02-10', '2027-03-10']);
  });
  it('joined on the 31st it is still paid in February', () => { const w = world(); w.date = '2027-01-31'; const x = until(saveLife(w, GYM), '2027-03-01'); expect(x.ledger.filter((e) => e.note === 'Gym').map((e) => e.date)).toEqual(['2027-01-31', '2027-02-28']); });
  it('counts in the month, the week and the forecast', () => { const w = newWorld(SETUP, 1), x = saveLife(w, GYM); expect(livingNow(x) - livingNow(w)).toBe(400_000); expect(monthlyPicture(w).net - monthlyPicture(x).net).toBe(400_000); expect(week(w).rest - week(x).rest).toBe(4); expect(leap(x).living).toBe(leap(w).living + 400_000); });
  it('can be changed and removed', () => {
    const w = saveLife(world(), GYM), id = w.life![0]!.id, a = saveLife(w, { ...GYM, name: 'Pool', cost: 600_000, hours: 2.5 }, id); expect(a.life).toMatchObject([{ id, name: 'Pool', cost: 600_000, hours: 2.5 }]); expect(cash(a)).toBe(cash(w)); expect(dropLife(a, id).life).toBeUndefined(); expect(saveLife(w, GYM, 99999)).toBe(w);
  });
  it('money already in the living costs is not counted twice', () => { const w = world(), x = saveLife(w, { ...GYM, inside: true }); expect(cash(x)).toBe(cash(w)); expect(livingNow(x)).toBe(livingNow(w)); expect(week(x).rest).toBe(week(w).rest - 4); expect(lift(x, 'health')).toBeGreaterThan(0); });
  it('a gym makes you healthier, a free nothing does not, and two are not twice as good', () => {
    const play = (w: World) => until(w, '2027-07-01').me.health, w = world({ savings: 90_000_000 }), none = play(structuredClone(w)), gym = play(saveLife(w, GYM)); expect(gym).toBeGreaterThan(none + 2); expect(lift(saveLife(w, { ...GYM, cost: 0, hours: 0 }), 'health')).toBe(0);
    const one = saveLife(w, GYM), two = saveLife(one, GYM); expect(lift(two, 'health')).toBeLessThan(lift(one, 'health') * 1.6);
  });
  it('a purchase lifts you once, less the second time, and can go back the same day', () => {
    const w = world({ savings: 20_000_000 }); w.me.energy = 40; const a = buyOnce(w, TRIP), b = buyOnce(a, TRIP); expect(cash(w) - cash(a)).toBe(1_500_000); const g1 = a.me.energy - 40, g2 = b.me.energy - a.me.energy; expect(g1).toBe(7); expect(g2).toBeCloseTo(g1 / 2);
    const back = giveBack(a, a.bought![0]!.id); expect(cash(back)).toBe(cash(w)); expect(back.me.energy).toBe(40); a.inbox = []; tick(a); expect(giveBack(a, a.bought![0]!.id)).toBe(a);
  });
  it('you cannot buy what you cannot pay for, or type nonsense', () => { const w = world({ savings: 1_000_000 }); expect(buyBlock(w, TRIP)).toBeTruthy(); expect(buyOnce(w, TRIP)).toBe(w); for (const d of [{ ...GYM, name: ' ' }, { ...GYM, cost: -5 }, { ...GYM, hours: 99 }, { ...GYM, cost: NaN }]) { expect(lifeOk(d)).toBe(false); expect(saveLife(w, d)).toBe(w); } expect(IDEAS.every((i) => lifeOk(i))).toBe(true); });
  it('living costs are typed in today’s prices', () => { const w = live(); w.date = '2029-01-01'; expect(Math.abs(livingNow(setLiving(w, 7_000_000)) - 7_000_000)).toBeLessThan(3); expect(setLiving(w, 0)).toBe(w); });
  it('is saved, and damaged entries are dropped', () => { const w = buyOnce(saveLife(world({ savings: 20_000_000 }), GYM), TRIP), x = importSave(exportSave(w)); expect(x.life).toEqual(w.life); expect(x.bought).toEqual(w.bought); (w.life as unknown[]).push({ id: 1, name: 5 }); expect(importSave(exportSave(w)).life).toHaveLength(1); autoplay(x, 200, 4); });
});
