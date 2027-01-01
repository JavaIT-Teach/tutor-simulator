import { describe, expect, it } from 'vitest';
import type { Student, World } from '../src/engine/types';
import { activeStudents, cash, livingNow, num } from '../src/engine/core';
import { closeGroup, decide, viewCard } from '../src/engine/cards';
import { addCard, enquiryRate, joinGroup, leaveRisk, newLead, tick } from '../src/engine/sim';
import { centerDay, centerHere, growth, moodOf, type Mood } from '../src/engine/economy';
import { freeCash, isAhead, leftOf, owedLessons, pupils, wantsBack } from '../src/engine/solo';
import { aheadBlock, findMoney, taxBill } from '../src/engine/office';
import { DISTRICTS } from '../src/engine/core';
import { eventOptions } from '../src/engine/effects';
import { pull } from '../src/engine/market';
import { live, world } from './helpers';

const until = (w: World, d: string) => { while (w.date < d) { w.inbox = []; tick(w); } return w; };
const solo = (seed = 7, savings = 20_000_000) => { const w = live({ hasJob: false, savings }, seed); w.business.registeredOn = w.date; return w; };
const teach = (w: World, n: number, o: Partial<Student> = {}) => { if (!w.groups.length) w.groups.push({ id: 900, pattern: 'A', part: 'evening', place: 'room', openedOn: w.date, roomOwed: 0, lessons: 0 }); return Array.from({ length: n }, () => { const s = newLead(w, 'x'); Object.assign(s, { reliability: 2, adult: true }, o); joinGroup(w, s, 900); return s; }); };
const seedOf = (m: Mood) => { for (let i = 0; i < 200; i++) if (moodOf({ seed: i, date: '2027-01-01', real: true }) === m) return i; throw new Error(m); };

describe('money for lessons you still owe', () => {
  it('falls day by day, and what is left of your cash is yours', () => {
    const w = solo(), [s] = teach(w, 1, { prepaid: 3, price: 600_000 }); expect(owedLessons(w)).toBe(1_800_000); expect(freeCash(w)).toBe(20_000_000); expect(isAhead(w, s!)).toBe(true);
    w.date = '2027-02-15'; expect(owedLessons(w)).toBe(900_000); w.date = '2027-04-01'; expect(owedLessons(w)).toBe(0);
  });
  it('late fees are not owed back before they arrive', () => { const w = solo(), [s] = teach(w, 1, { reliability: -2 }); expect(leftOf(w, s!.id)).toBe(0); });
  it('paying ahead does not stop people from changing their minds', () => {
    let asked = 0; for (let i = 0; i < 80; i++) { const w = solo(i), [s] = teach(w, 1, { prepaid: 3 }); w.date = '2027-02-01'; if (wantsBack(w, s!)) { asked++; expect(w.inbox[0]!.def).toBe('refund'); } } expect(asked).toBeGreaterThan(8); expect(asked).toBeLessThan(35);
  });
  it('every answer ends well or badly, but never without an end, and the money adds up', () => {
    for (const id of ['all', 'half', 'stay', 'no']) for (let i = 0; i < 12; i++) {
      const w = solo(i), [s] = teach(w, 1, { prepaid: 3, price: 600_000 }); w.date = '2027-02-01'; addCard(w, 'refund', { sid: s!.id }); const before = cash(w), left = leftOf(w, s!.id); expect(left).toBeGreaterThan(1_150_000);
      const r = decide(w, w.inbox[0]!.id, id), x = r.world, gone = x.students[0]!.status === 'left', back = before - cash(x); expect(r.result.title).toBeTruthy();
      if (id === 'all') expect([gone, Math.abs(back - left) < 10_000]).toEqual([true, true]);
      if (gone) { expect(owedLessons(x)).toBe(0); expect(back).toBeLessThanOrEqual(left + 10_000); } else { expect(id).toBe('stay'); expect(back).toBe(0); }
    }
  });
  it('closing a group gives back this month too', () => { const w = solo(), before = cash(w); teach(w, 2, { price: 600_000 }); const x = closeGroup(w, 900); expect(cash(x)).toBe(before); });
  it('a collection of three months is owed, and is not asked for twice', () => { let w = solo(3); teach(w, 6); w = findMoney(w, 'ahead').world; const n = activeStudents(w).filter((s) => isAhead(w, s)).length; expect(n).toBeGreaterThan(0); expect(owedLessons(w)).toBeGreaterThan(num(w, 'price.market') * 2 * n); expect(aheadBlock(w)).toBeTruthy(); });
  it('a month with more refunds than fees has no negative tax', () => { const w = solo(); teach(w, 1, { prepaid: 3 }); w.date = '2027-02-05'; const x = closeGroup(w, 900); until(x, '2027-03-20'); expect(x.ledger.filter((e) => e.category === 'tax').every((e) => e.amount < 0)).toBe(true); expect(taxBill(x, 0, 3).turnover).toBe(0); });
});

describe('the city', () => {
  it('goes one of three ways, about as often as planned', () => { const n = { good: 0, mid: 0, bad: 0 }; for (let i = 0; i < 2000; i++) n[moodOf({ seed: i * 7919, date: '2027-01-01', real: true })]++; expect(n.good / 2000).toBeCloseTo(0.25, 1); expect(n.mid / 2000).toBeCloseTo(0.5, 1); });
  it('starts with the prices of January 2027 and gets dearer', () => {
    for (const m of ['good', 'mid', 'bad'] as const) { const w = solo(seedOf(m)), market = num(w, 'price.market'), rent = num(w, 'room.hourly'), life = livingNow(w); expect(market).toBe(700_000); w.date = '2028-01-01'; expect(num(w, 'price.market')).toBeGreaterThan(market); expect(num(w, 'room.hourly')).toBeGreaterThan(rent); expect(livingNow(w)).toBeGreaterThan(life * 1.04); }
    const g = growth({ seed: seedOf('bad'), date: '2029-01-01', real: true }); expect(g.demand).toBeLessThan(0.9); expect(g.rent).toBeGreaterThan(g.fees); expect(growth({ seed: seedOf('good'), date: '2029-01-01', real: true }).demand).toBeGreaterThan(1.15);
  });
  it('keeps your own figures, and careers from before stay as they were', () => { const w = world({ hasJob: false }); w.date = '2029-05-01'; expect(num(w, 'price.market')).toBe(700_000); expect(centerHere(w, 'mirzo')).toBe(false); const x = solo(); x.overrides['price.market'] = 650_000; x.date = '2028-06-01'; num(x, 'price.market'); expect(x.overrides['price.market']).toBe(650_000); });
  it('opens half-price centers early in bad years and late in good ones', () => {
    const open = (m: Mood, d: string) => { const w = { seed: seedOf(m), date: d, real: true }; return DISTRICTS.filter((x) => centerHere(w, x.id)).length; };
    expect(open('bad', '2027-12-01')).toBe(12); expect(open('mid', '2028-10-01')).toBe(6); expect(open('mid', '2031-01-01')).toBe(12); expect(open('good', '2027-12-31')).toBe(0); expect(open('good', '2031-01-01')).toBe(4);
  });
  it('a center pulls pupils away, not adults, and you can answer', () => {
    const w = solo(seedOf('bad')); w.date = '2027-12-01'; const [s] = teach(w, 1, { adult: false, parent: { name: 'A', relation: 'mother' } }); expect(leaveRisk(w, s!).center).toBeGreaterThan(0.04); const p = pull(w, s!.district);
    addCard(w, 'schoolCenter', { d: s!.district }); expect(viewCard(w, w.inbox[0]!).choices.filter((c) => !c.locked)).toHaveLength(4); const x = decide(w, w.inbox[0]!.id, 'proof').world; expect(leaveRisk(x, x.students[0]!).center).toBeLessThan(leaveRisk(w, s!).center); expect(pull(x, s!.district)).toBeGreaterThan(p); s!.adult = true; expect(leaveRisk(w, s!).center).toBe(0);
    const won = Array.from({ length: 40 }, (_, i) => { const k = solo(i); k.date = '2028-12-01'; addCard(k, 'schoolCenter', { d: 'mirzo' }); return decide(k, k.inbox[0]!.id, 'run').world; }).filter((k) => k.centers?.mirzo === 'run'); expect(won.length).toBeGreaterThan(3); expect(won.length).toBeLessThan(28); expect(won[0]!.contacts.some((c) => c.kind === 'school' && c.dealUntil! > won[0]!.date)).toBe(true);
  });
  it('a card comes on the day one opens near your pupils', () => { const w = solo(seedOf('bad')); w.date = '2027-09-04'; const d = DISTRICTS.find((x) => centerDay(w, x.id) === '2027-09-06')!; teach(w, 1, { adult: false, district: d.id, parent: { name: 'A', relation: 'mother' } }); w.inbox = []; tick(w); tick(w); expect(w.inbox.some((c) => c.def === 'schoolCenter' && c.ctx.d === d.id)).toBe(true); });
  it('hard and good times have their own events', () => { const ids = (m: Mood) => { const w = solo(seedOf(m)); w.date = '2027-11-01'; teach(w, 6); return eventOptions(w).map((o) => o.def.id); }; expect(ids('bad')).toContain('pay_later'); expect(ids('good')).toContain('good_year'); expect(ids('mid')).not.toContain('pay_later'); });
  it('groups at home bring problems at home', () => { const w = solo(); w.business.space = 'home'; teach(w, 3); w.groups.push({ id: 901, pattern: 'B', part: 'evening', place: 'room', openedOn: w.date, roomOwed: 0, lessons: 0 }); const t = newLead(w, 'x'); joinGroup(w, t, 901); const ids = eventOptions(w).map((o) => o.def.id); expect(ids).toEqual(expect.arrayContaining(['home_noise', 'home_table'])); w.business.space = 'cowork'; expect(eventOptions(w).map((o) => o.def.id)).not.toContain('home_noise'); });
  it('January asks about your price', () => { const w = solo(1); teach(w, 2); w.date = '2028-01-07'; w.inbox = []; tick(w); const c = w.inbox.find((x) => x.def === 'newPrices')!; expect(viewCard(w, c).stats).toHaveLength(3); const was = w.business.price; expect(decide(w, c.id, 'raise').world.business.price).toBeGreaterThan(was); });
});

describe('the summer', () => {
  const may = (plan: string, seed: number) => { const w = solo(seed); w.date = '2027-05-17'; teach(w, 8, { adult: false, parent: { name: 'A', relation: 'mother' } }); w.inbox = []; tick(w); const c = w.inbox.find((x) => x.def === 'summerPlan')!; expect(c).toBeTruthy(); return decide(w, c.id, plan).world; };
  it('is asked once a year, and only when you teach pupils', () => { const w = solo(); w.date = '2027-05-17'; teach(w, 3); tick(w); expect(w.inbox.some((c) => c.def === 'summerPlan')).toBe(false); });
  it('a kept place pays a little now and comes back in September', () => {
    let back = 0, held = 0; for (let i = 0; i < 12; i++) { const w = may('hold', i); until(w, '2027-08-25'); const away = pupils(w).length; const p = w.students.filter((s) => s.status === 'paused').map((s) => s.id); held += p.length; expect(w.ledger.filter((e) => e.note.includes('until September')).length).toBeGreaterThanOrEqual(p.length); until(w, '2027-09-04'); back += w.students.filter((s) => p.includes(s.id) && s.status === 'active').length; expect(away).toBeLessThan(9); }
    expect(held).toBeGreaterThan(8); expect(back / held).toBeGreaterThan(0.6);
  });
  it('a summer course costs money and time, and fewer stop', () => { const w = may('course', 2), k = may('keep', 2), s = pupils(w)[0]!; expect(cash(k) - cash(w)).toBe(num(w, 'summer.course')); w.date = k.date = '2027-07-01'; expect(leaveRisk(w, s).summer).toBeCloseTo(leaveRisk(k, pupils(k)[0]!).summer / 2); });
});
it('a ruined name recovers slowly, so nobody is stuck', () => { const w = solo(); w.business.reputation = 0; const low = enquiryRate(w).rate; until(w, '2028-01-02'); expect(w.business.reputation).toBeGreaterThan(15); expect(enquiryRate(w).rate).toBeGreaterThan(low); });
