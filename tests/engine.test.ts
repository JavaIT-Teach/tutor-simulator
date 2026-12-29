import { describe, expect, it } from 'vitest';
import { addMonths, daysInMonth } from '../src/engine/dates';
import { activeStudents, canTeach, cash, lessonDays, openGroups, patternName, post, roomCostPerLesson, totals, unpaid } from '../src/engine/core';
import { addCard, chargeFee, joinGroup, livingCharge, newLead, runToNext, salaryFor, tick } from '../src/engine/sim';
import { closeGroup, correctCash, decide, giveNotice, repay, setPlan } from '../src/engine/cards';
import { exportSave, importSave } from '../src/engine/save';
import { EVENTS } from '../src/data/events';
import { choiceLock } from '../src/engine/effects';
import type { World } from '../src/engine/types';
import { autoplay, world } from './helpers';

describe('time', () => {
  it('adds months without spilling into the next one', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2027-12-29', 3)).toBe('2028-03-29');
    expect(addMonths('2027-11-30', 3)).toBe('2028-02-29');
    expect(daysInMonth(2028, 2)).toBe(29);
  });
  it('ends the job after the notice from setup, in days or months', () => {
    let w = giveNotice(world());
    expect(w.job.endsOn).toBe('2027-01-15');
    expect(giveNotice(world({ noticeAmount: 2, noticeUnit: 'months' })).job.endsOn).toBe('2027-03-01');
    while (w.date < '2027-01-15') { w.inbox = []; tick(w); }
    expect(w.job.status).toBe('notice');
    w.inbox = []; tick(w);
    expect(w.job.status).toBe('left');
    expect(w.inbox.some((c) => c.def === 'jobEnded')).toBe(true);
  });
  it('stops when something needs the player and never skips a waiting card', () => {
    const w = runToNext(world());
    expect(w.inbox.length).toBeGreaterThan(0);
    expect(runToNext(w).date).toBe(w.date);
  });
  it('gives the same story for the same seed, and a different one for another', () => {
    const a = autoplay(world({}, 11), 400, 5), b = autoplay(world({}, 11), 400, 5), c = autoplay(world({}, 12), 400, 5);
    expect(a).toEqual(b);
    expect(c.log.map((l) => l.title)).not.toEqual(a.log.map((l) => l.title));
  });
  it('names lesson days', () => { expect(lessonDays('A', 3)).toEqual([1, 3, 5]); expect(patternName('B', 2)).toBe('Tue, Thu'); });
});

describe('money', () => {
  it('splits living costs so the month adds up exactly', () => {
    const m = 5_000_003;
    expect(Array.from({ length: 31 }, (_, i) => livingCharge(m, i + 1)).reduce((a, b) => a + b)).toBe(m);
  });
  it('pays part of the salary for the last month', () => {
    const w = world(); w.job.endsOn = '2027-01-15';
    expect(salaryFor(w, '2027-01-01')).toBe(Math.round((6_000_000 * 15) / 31));
    expect(salaryFor(w, '2027-02-01')).toBe(0);
    expect(salaryFor(w, '2026-12-01')).toBe(6_000_000);
    expect(salaryFor(world({ hasJob: false }), '2026-12-01')).toBe(0);
  });
  it('rounds room time up to the billing block', () => {
    expect(roomCostPerLesson(world({ lessonMinutes: 80 }))).toBe(225_000);
    const w = world({ lessonMinutes: 60 }); w.business.roomDiscount = { share: 0.25, until: w.date };
    expect(roomCostPerLesson(w)).toBe(112_500);
  });
  it('keeps money that has not arrived out of cash', () => {
    const w = world({ hasJob: false }); const s = newLead(w, 'test'); s.reliability = 0; s.joinedOn = w.date;
    chargeFee(w, s);
    expect(cash(w)).toBe(8_000_000); expect(unpaid(w)).toHaveLength(1);
  });
  it('charges the monthly fee on the same date each month', () => {
    const w = world({ hasJob: false, startDate: '2027-01-31' }); const s = newLead(w, 'test'); s.reliability = 1;
    w.groups.push({ id: 900, pattern: 'A', part: 'evening', place: 'online', openedOn: w.date, roomOwed: 0, lessons: 0 });
    joinGroup(w, s, 900);
    expect(s.nextFeeOn).toBe('2027-02-28');
    chargeFee(w, s);
    expect(s.nextFeeOn).toBe('2027-03-31');
  });
  it('charges tax on last month’s fees only', () => {
    const w = world({ hasJob: false }); w.business.registeredOn = '2027-01-02'; w.business.price = 0;
    post(w, 'fees', 3_000_000, 'x', { date: '2027-01-20', paidOn: '2027-01-20' });
    while (w.date < '2027-02-15') { w.inbox = []; tick(w); }
    const tax = w.ledger.filter((e) => e.category === 'tax');
    expect(tax.map((e) => e.amount)).toEqual([-30_000, -440_000]);
  });
  it('does not count a loan as income, and repaying never goes past what is owed', () => {
    let w = world(); w.loan = 1_000_000; post(w, 'loan', 1_000_000, 'x');
    expect(totals(w, w.date, w.date).income).toBe(0);
    w = repay(w, 99_000_000);
    expect(w.loan).toBe(0); expect(cash(w)).toBe(8_000_000);
  });
  it('can be corrected to the real balance', () => { expect(cash(correctCash(world(), 1_234_567))).toBe(1_234_567); });
});

describe('contract', () => {
  it('never lets a banned contract take paying students while employed', () => {
    for (let i = 0; i < 10; i++) autoplay(world({}, i), 300, i + 50, (w) => {
      if (!canTeach(w)) { expect(activeStudents(w)).toHaveLength(0); expect(w.ledger.some((e) => e.category === 'fees')).toBe(false); }
    });
  });
  it('locks the choice to take a student from work', () => {
    const c = EVENTS.find((e) => e.id === 'employer_student')!.choices.find((x) => x.id === 'accept')!;
    expect(choiceLock(world(), c)).toContain('contract');
    expect(choiceLock(world({ privateWork: 'allowed', employerStudents: 'allowed' }), c)).toBeUndefined();
  });
  it('refuses locked choices even if asked directly', () => {
    const w = world(); const card = addCard(w, 'employer_student');
    expect(() => decide(w, card.id, 'accept')).toThrow();
  });
});

describe('energy', () => {
  it('falls in an overloaded week and leads to burnout', () => {
    let w = setPlan(world(), { prep: 20, outreach: 20, family: 4 });
    for (let i = 0; i < 90; i++) { w.inbox = []; tick(w); }
    expect(w.me.energy).toBeLessThan(35);
    let hit = false;
    for (let i = 0; i < 60 && !hit; i++) { w = structuredClone(w); w.inbox = []; tick(w); hit = w.inbox.some((c) => c.def === 'burnout'); }
    expect(hit).toBe(true);
  });
});

describe('copies', () => {
  it('leave the original world untouched', () => {
    for (let i = 0; i < 6; i++) {
      let w = autoplay(world({ hasJob: false }, i), 120 + i * 30, i);
      const before = JSON.stringify(w);
      autoplay(w, 60, i + 1);
      expect(JSON.stringify(w)).toBe(before);
    }
  });
});

describe('groups', () => {
  it('closing a group removes its students and settles the room', () => {
    let w = world({ hasJob: false }); const s = newLead(w, 'x');
    w.groups.push({ id: 900, pattern: 'A', part: 'evening', place: 'room', openedOn: w.date, roomOwed: 500_000, lessons: 0 });
    joinGroup(w, s, 900); w = closeGroup(w, 900);
    expect(openGroups(w)).toHaveLength(0); expect(w.ledger.some((e) => e.category === 'room' && e.amount === -500_000)).toBe(true);
  });
});

describe('save files', () => {
  it('come back exactly and keep playing the same way', () => {
    const w = autoplay(world({}, 3), 200, 3);
    const back = importSave(exportSave(w));
    expect(back).toEqual(w);
    expect(autoplay(back, 100, 9)).toEqual(autoplay(w, 100, 9));
  });
  it('are refused when they are not ours or are broken', () => {
    expect(() => importSave('hello')).toThrow('not a Tutor');
    expect(() => importSave('{}')).toThrow('not a Tutor');
    const w = world() as unknown as { ledger: unknown }; w.ledger = 5;
    expect(() => importSave(exportSave(w as World))).toThrow('damaged');
  });
});
