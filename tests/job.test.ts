import { exportSave, importSave } from '../src/engine/save';
import { describe, expect, it } from 'vitest';
import type { World } from '../src/engine/types';
import { canTeach, cash, holiday, isTrader, monthlyPicture, payIn, period } from '../src/engine/core';
import { decide, giveNotice, movePlace, placeBlock, register, upgrade, viewCard } from '../src/engine/cards';
import { addCard, enquiryRate, joinGroup, leaveRisk, newLead, newWorld, runToNext, salaryFor, tick } from '../src/engine/sim';
import { WORKPLACES, applyBlock, applyFor, askBoss, bossBlock, courseBlock, jobWeek, takeCourse, correctJob, oneMoreGroup } from '../src/engine/job';
import { STEPS, leap, needs, stepNow } from '../src/engine/path';
import { hireBlock } from '../src/engine/staff';
import { taxBill } from '../src/engine/office';
import { SETUP, world } from './helpers';

const until = (w: World, d: string, f?: (w: World) => void) => { while (w.date < d) { w.inbox = w.inbox.filter((c) => c.def === 'jobAnswer'); tick(w); f?.(w); } return w; };
const teach = (w: World, n: number, adult = true) => { w.business.registeredOn ??= w.date; w.groups.push({ id: 900, pattern: 'A', part: 'evening', place: 'room', openedOn: w.date, roomOwed: 0, lessons: 0 }); return Array.from({ length: n }, () => { const s = newLead(w, 'x'); s.adult = adult; s.reliability = 1; joinGroup(w, s, 900); return s; }); };

describe('the hired year', () => {
  it('begins with a job, lessons at home and a talk about the timetable', () => {
    const w = newWorld({ ...SETUP, busyParts: ['afternoon', 'evening'] }, 3); expect(w.real).toBe(true); expect(w.business.space).toBe('home'); expect(stepNow(w)).toBe(0);
    const x = runToNext(w); expect(x.date).toBe('2027-01-03'); expect(x.inbox[0]!.def).toBe('newTerm');
    const more = decide(x, x.inbox[0]!.id, 'more').world; expect(more.setup.jobHours).toBe(44.5); expect(more.job.salary).toBeGreaterThan(x.job.salary); expect(x.setup.jobHours).toBe(40);
  });
  it('one more group takes 4.5 hours and pays the same an hour', () => {
    const w = correctJob(newWorld(SETUP, 1), 9_000_000, 36.5); expect([w.job.salary, w.setup.jobHours]).toEqual([9_000_000, 36.5]); expect(oneMoreGroup(w)).toEqual({ hours: 4.5, pay: 1_100_000 }); addCard(w, 'newTerm'); expect(viewCard(w, w.inbox[0]!).choices[0]!.hint).toContain('4.5 more hours');
    expect(decide(w, w.inbox[0]!.id, 'more').world.setup.jobHours).toBe(41); expect(correctJob(w, 0, 40).job.salary).toBe(9_000_000); expect(correctJob(w, 5_000_000, 405).setup.jobHours).toBe(36.5); expect(importSave(exportSave(w)).setup.jobHours).toBe(36.5);
  });
  it('a free evening costs pay and opens the evening', () => {
    let won = 0; for (let i = 0; i < 20; i++) { const w = newWorld({ ...SETUP, busyParts: ['afternoon', 'evening'] }, i); addCard(w, 'bossTalk'); const x = decide(w, w.inbox[0]!.id, 'less').world; if (x.setup.busyParts.includes('evening')) { expect(x.job.salary).toBe(w.job.salary); continue; } won++; expect(x.job.salary).toBeLessThan(w.job.salary); expect(x.setup.jobHours).toBe(28); }
    expect(won).toBeGreaterThan(5); expect(won).toBeLessThan(20);
  });
  it('asking again too soon is not possible', () => { const w = newWorld(SETUP, 1), x = askBoss(w); expect(x.inbox).toHaveLength(1); const y = decide(x, x.inbox[0]!.id, 'ok').world; expect(bossBlock(y)).toBeTruthy(); expect(askBoss(y).inbox).toHaveLength(0); });
  it('pays less in summer when paid by group', () => { const w = newWorld(SETUP, 1); expect(payIn(w, 7)).toBe(4_500_000); expect(salaryFor(w, '2027-07-01')).toBe(4_500_000); expect(salaryFor(w, '2027-05-01')).toBe(6_000_000); w.date = '2027-07-10'; expect(monthlyPicture(w).salary).toBe(4_500_000); });
  it('coming to work exhausted ends in a warning, and it can be repaired', () => {
    const w = newWorld(SETUP, 1); w.job.goodwill = 24; w.me.energy = 20; for (let i = 0; i < 4; i++) jobWeek(w); expect(w.inbox.map((c) => c.def)).toEqual(['bossWarning']);
    expect(decide(w, w.inbox[0]!.id, 'sorry').world.job.goodwill).toBeGreaterThan(35);
    w.inbox = []; w.job.warnedOn = '2026-11-20'; w.job.goodwill = 5; for (let i = 0; i < 60 && w.job.status === 'employed'; i++) jobWeek(w); expect(w.job.status).toBe('notice'); expect(w.job.endsOn).toBe('2027-01-15'); expect(viewCard(w, w.inbox[0]!).title).toBe('They let you go');
  });
});

describe('another workplace', () => {
  const offer = (w: World, job: string, pay = 9_000_000) => { addCard(w, 'jobAnswer', { job, pay }); return w.inbox.at(-1)!; };
  it('answers after a while, and a bad match often says no', () => {
    const rate = (skill: number) => { let yes = 0; for (let i = 0; i < 60; i++) { const w = newWorld(SETUP, i); w.me.skill = skill; const x = applyFor(w, 'chain'); expect(applyBlock(x, 'small')).toBeTruthy(); until(x, '2027-01-25'); const c = x.inbox.find((k) => k.def === 'jobAnswer')!; expect(c).toBeTruthy(); if (c.ctx.pay) yes++; } return yes / 60; };
    expect(rate(56)).toBeLessThan(0.25); expect(rate(80)).toBeGreaterThan(0.7);
  });
  it('changes hours, rules and pay, and every day is paid once', () => {
    const w = newWorld({ ...SETUP, salary: 6_200_000 }, 1); const c = offer(w, 'school', 9_300_000); const x = decide(w, c.id, 'yes').world; expect(x.job.endsOn).toBe('2027-01-15'); expect(x.job.next!.on).toBe('2027-01-16');
    until(x, '2027-03-06'); expect(x.job.status).toBe('employed'); expect(x.job.kind).toBe('school'); expect(x.setup.busyParts).toEqual(['morning']); expect(canTeach(x)).toBe(true); expect(x.log.some((l) => l.title === 'Your job ended')).toBe(false);
    const paid = x.ledger.filter((e) => e.category === 'salary').reduce((n, e) => n + e.amount, 0); // December, 15 days of January at the old pay, 16 at the new one, and February
    expect(paid).toBe(6_200_000 + 3_000_000 + 4_800_000 + 9_300_000);
  });
  it('is possible after leaving, so going back is part of the road', () => {
    const w = world({ hasJob: false, savings: 50_000_000 }); const c = offer(w, 'small', 6_000_000), x = decide(w, c.id, 'yes').world; until(x, '2027-03-06'); expect(stepNow(x)).toBe(0);
    expect(x.ledger.filter((e) => e.category === 'salary').reduce((n, e) => n + e.amount, 0)).toBe(Math.round(6_000_000 * 24 / 31) + 6_000_000);
  });
  it('a place that forbids private lessons is closed while you have students', () => { const w = world({ hasJob: false }); teach(w, 2); for (const j of WORKPLACES) { const no = applyBlock(w, j.id); if (j.private !== 'allowed' || j.parts.includes('evening')) expect(no, j.id).toBeTruthy(); else expect(no, j.id).toBeUndefined(); } });
});

describe('self-employed', () => {
  it('is free, pays 1%, and social tax once a year', () => {
    const w0 = world({ hasJob: false, savings: 20_000_000 }), w = register(w0, 'self'); expect(cash(w)).toBe(cash(w0)); until(w, '2027-01-04'); expect(w.business.registeredOn).toBe('2027-01-02');
    expect(taxBill(w, 10_000_000, 3)).toEqual({ turnover: 100_000, social: 0, staff: 0 }); expect(taxBill(w, 10_000_000, 12).social).toBe(440_000);
  });
  it('cannot hire or rent, until you become a sole trader', () => {
    let w = register(world({ hasJob: false, savings: 90_000_000 }), 'self'); until(w, '2027-01-04'); expect(hireBlock(w, 'teacher')).toBe('Become a sole trader first'); expect(placeBlock(w, 'own', 'mirzo')).toBe('Become a sole trader first');
    w = upgrade(w); until(w, '2027-01-12'); expect(isTrader(w)).toBe(true); expect(hireBlock(w, 'teacher')).toBeUndefined(); expect(w.business.registeredOn).toBe('2027-01-02');
  });
});

describe('students and the year', () => {
  it('the first month is the hardest one to survive', () => { const w = world({ hasJob: false }), [s] = teach(w, 1); s!.satisfaction = 65; expect(leaveRisk(w, s!).own).toBeCloseTo(0.22); s!.feeCount = 3; w.date = '2027-04-05'; delete s!.aim; expect(leaveRisk(w, s!).own).toBeCloseTo(0.05); });
  it('pupils leave more in summer than adults', () => { const w = world({ hasJob: false }), [a] = teach(w, 1), [p] = teach(w, 1, false); w.date = '2027-07-05'; expect(leaveRisk(w, p!).summer).toBeCloseTo(leaveRisk(w, a!).summer * 2); });
  it('fewer people ask in Ramadan', () => { expect(period('2027-02-20')!.name).toBe('Ramadan'); expect(holiday('2027-03-10')).toBeTruthy(); const w = world({ hasJob: false }), at = (d: string) => enquiryRate({ ...w, date: d }).rate; expect(at('2027-02-20')).toBeCloseTo(at('2027-02-03') * 0.8); });
  it('teaching at home is free, and holds six', () => { const w = newWorld({ ...SETUP, hasJob: false }, 2); teach(w, 6); expect(monthlyPicture(w).room).toBe(0); until(w, '2027-02-01'); expect(w.ledger.some((e) => e.category === 'room')).toBe(false); expect(placeBlock(movePlace(w, 'cowork', 'chilanzar'), 'home', 'chilanzar')).toBe('You do not live here'); });
  it('a teaching course makes you better', () => { const w = world({ hasJob: false, savings: 20_000_000 }), was = w.me.skill, x = takeCourse(w); expect(courseBlock(x)).toBeTruthy(); until(x, '2027-03-05'); expect(x.me.skill).toBeGreaterThan(was + 3); expect(cash(w)).toBe(20_000_000); });
});

describe('should I leave?', () => {
  it('says too early with nothing, and you can leave when your own income carries you', () => {
    const poor = newWorld({ ...SETUP, savings: 3_000_000 }, 1); const a = leap(poor); expect(a.tone).toBe('bad'); expect(a.burn).toBeGreaterThan(0); expect(a.low).toBeLessThan(a.high); expect(a.out).toBeGreaterThan(0);
    const w = newWorld({ ...SETUP, privateWork: 'allowed', savings: 30_000_000 }, 1); teach(w, 6); w.groups.push({ id: 901, pattern: 'B', part: 'evening', place: 'room', openedOn: w.date, roomOwed: 0, lessons: 0 }); for (let i = 0; i < 6; i++) joinGroup(w, newLead(w, 'x'), 901); const b = leap(w); expect(b.tone).toBe('good'); expect(b.now).toBeGreaterThan(b.living);
  });
  it('reading it changes nothing', () => { const w = newWorld(SETUP, 1), s = JSON.stringify(w); leap(w); needs(w); expect(JSON.stringify(w)).toBe(s); });
  it('the road always says what comes next', () => { for (let i = 0; i < STEPS.length - 1; i++) expect(needs(world(), i).length).toBeGreaterThan(1); const w = giveNotice(world()); until(w, '2027-02-01'); expect(stepNow(w)).toBe(2); });
});
