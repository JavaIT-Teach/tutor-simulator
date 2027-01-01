import { describe, expect, it } from 'vitest';
import type { Student, World } from '../src/engine/types';
import { ASSUMPTIONS, cash, clone, monthlyPicture, num, openGroups, post } from '../src/engine/core';
import { addCard, joinGroup, lessonParts, newLead, tick } from '../src/engine/sim';
import { DEBT_DAY, addDebt, buyKit, findMoney, findings, inspect, partingCost, payOff, setAgreement, setFiles, setReceipts, taxBill, yearFees } from '../src/engine/office';
import { hire, letGo } from '../src/engine/staff';
import { decide, viewCard } from '../src/engine/cards';
import { OFFICE_EVENTS } from '../src/data/events6';
import { world } from './helpers';

const free = (seed = 1, savings = 60_000_000): World => { const w = world({ hasJob: false, savings }, seed); w.business.registeredOn = w.date; w.law.receipts = w.date; return w; };
const seat = (w: World, place: 'room' | 'online' = 'online', o: Partial<Student> = {}) => { if (!w.groups.length) w.groups.push({ id: 900, pattern: 'A', part: 'evening', place, openedOn: w.date, roomOwed: 0, lessons: 0 }); const s = newLead(w, 'x'); Object.assign(s, { reliability: 1, adult: true, trust: 60, satisfaction: 75, price: 700_000, ...o }); joinGroup(w, s, 900); return s; };
const until = (w: World, d: string, f?: (w: World) => void) => { while (w.date < d) { w.inbox = []; tick(w); f?.(w); } return w; };
const sum = (w: World, k: string) => w.ledger.filter((e) => e.category === k && e.paidOn).reduce((n, e) => n + e.amount, 0);

describe('taxes', () => {
  it('follow the law text: 1% and one base unit, on the 15th', () => {
    const w = free(); w.overrides['tax.forget'] = 0; w.me.energy = 90; post(w, 'fees', 10_000_000, 'x'); let on = '';
    until(w, '2027-02-20', (x) => { if (!on && sum(x, 'tax')) on = x.date; }); expect(on).toBe('2027-02-15'); expect(sum(w, 'tax')).toBe(-(100_000 + 440_000));
  });
  it('verified figures come from the official law site', () => { for (const a of ASSUMPTIONS) if (a.label === 'verified' && /^(tax|law|reg)\./.test(a.id)) expect(a.source, a.id).toMatch(/^https:\/\/lex\.uz\//); });
  it('a forgotten report costs one base unit more', () => {
    const w = free(); const c = addCard(w, 'taxLate', { sum: 500_000, name: 'January' }), before = cash(w), a = decide(w, c.id, 'pay').world; expect(before - cash(a)).toBe(940_000);
    const b = decide(w, c.id, 'help').world; expect(b.law.files).toBe('accountant'); const d = decide(w, c.id, 'wait').world; expect(cash(d)).toBe(before); expect(d.debts[0]!.left).toBe(1_380_000);
  });
  it('an accountant never forgets, and costs money each month', () => { let w = free(); w.overrides['tax.forget'] = 100; w = setFiles(w, 'accountant'); until(w, '2027-03-20'); expect(sum(w, 'office')).toBe(-1_600_000); expect(sum(w, 'tax')).toBe(-880_000); });
  it('the yearly limit ends the simple tax, once', () => {
    const w = free(); post(w, 'fees', num(free(), 'tax.limit') + 1, 'x'); w.inbox = []; tick(w); expect(yearFees(w)).toBeGreaterThan(5e9); expect(w.inbox.filter((c) => c.def === 'outgrown')).toHaveLength(1); expect(taxBill(w, 100_000_000, 5).turnover).toBe(9_000_000);
    until(w, '2028-01-02'); expect(w.law.big).toBeTruthy(); until(w, '2029-01-02'); expect(w.law.big).toBeUndefined();
  });
  it('not enough money on tax day becomes a choice', () => { const w = free(1, 0); const c = addCard(w, 'taxShort', { sum: 600_000, name: 'May' }); for (const x of viewCard(w, c).choices) { const r = decide(w, c.id, x.id).world; expect(r.debts.length + (cash(r) < 0 ? 1 : 0)).toBe(1); } });
});

describe('an inspector', () => {
  it('finds nothing when papers are in order', () => { const w = free(); inspect(w); expect(w.inbox).toHaveLength(0); });
  it('names each problem, and paying puts all of it right', () => {
    const w = free(); delete w.law.receipts; w.business.space = 'own'; inspect(w); const c = w.inbox[0]!; expect(findings(w)).toHaveLength(2); expect(viewCard(w, c).facts!.map((f) => f[1]).join()).toContain('receipts');
    for (const x of ['pay', 'parts', 'argue']) expect(findings(decide(w, c.id, x).world)).toHaveLength(0);
    expect(cash(w) - cash(decide(w, c.id, 'pay').world)).toBe(num(w, 'tax.receiptFine') + num(w, 'law.noticeFine'));
  });
});

describe('debts', () => {
  it('are paid on the tenth and end', () => { const w = free(); w.overrides['tax.forget'] = 0; addDebt(w, 'tax', 'Test', 900_000, 3, 0); until(w, '2027-04-11'); expect(DEBT_DAY).toBe(10); expect(w.debts).toHaveLength(0); expect(sum(w, 'debt')).toBe(-900_000); });
  it('interest is real but never runs away when payments are made', () => { const w = free(1, 900_000_000); addDebt(w, 'bank', 'Loan', 10_000_000, 18, 28 / 12); until(w, '2028-08-01'); expect(w.debts).toHaveLength(0); const paid = -sum(w, 'debt'); expect(paid).toBeGreaterThan(11_500_000); expect(paid).toBeLessThan(13_500_000); });
  it('a missed payment is a card, not a silent hole', () => { const w = free(1, 0); w.setup.monthlyExpenses = 4; addDebt(w, 'bank', 'Loan', 5_000_000, 5, 2); let card = 0; until(w, '2027-01-12', (x) => { card += x.inbox.filter((c) => c.def === 'debtMissed').length; }); expect(card).toBe(1); });
  it('can be paid off early', () => { const w = free(); addDebt(w, 'bank', 'Loan', 5_000_000, 5, 2); const x = payOff(w, w.debts[0]!.id); expect(x.debts).toHaveLength(0); expect(cash(w) - cash(x)).toBe(5_000_000); });
  it('paying ahead moves the next bill, and brings money today', () => { let n = 0; for (let i = 0; i < 20; i++) { const w = free(i), s = seat(w), next = s.nextFeeOn!, r = findMoney(w, 'ahead').world, t = r.students.find((x) => x.id === s.id)!; if (cash(r) > cash(w)) { n++; expect(cash(r) - cash(w)).toBe(1_890_000); expect(t.nextFeeOn! > next).toBe(true); } } expect(n).toBeGreaterThan(2); });
});

describe('things you teach with', () => {
  it('help the lessons they are for, wear out, and then get in the way', () => {
    let w = free(); seat(w, 'online'); w = buyKit(w, 'sound', 'good'); w = buyKit(w, 'board', 'good'); const names = () => lessonParts(w, 900).map((p) => p.label);
    expect(names()).toContain('Clear sound and light'); expect(names()).not.toContain('A good whiteboard'); w.kit.find((k) => k.kind === 'sound')!.wear = 90; expect(names()).toContain('Bad sound');
  });
  it('replacing gives something back for the old one', () => { let w = free(); w = buyKit(w, 'laptop', 'good'); expect(w.kit).toHaveLength(1); const c = cash(w); w = buyKit(w, 'laptop', 'plain'); expect(c - cash(w)).toBeLessThan(5_500_000); });
  it('break into a card that always has a free answer', () => { const w = free(1, 0); const k = w.kit[0]!; const c = addCard(w, 'broke', { kid: k.id }); expect(viewCard(w, c).choices.some((x) => !x.locked)).toBe(true); expect(decide(w, c.id, 'none').world.kit).toHaveLength(0); });
});

it('staff papers decide what parting costs', () => {
  const w = free(); const make = (papers: string) => { const x = clone(w); hire(x, { id: 77, name: 'A B', role: 'assistant', from: x.date, wage: 3_000_000, owed: 0, skill: 50, warm: 50, loyal: 50, mood: 60, minutes: 0, about: '' }); const c = x.inbox.find((k) => k.def === 'papers')!; return decide(x, c.id, papers).world; };
  expect(partingCost(make('trial'), make('trial').staff[0]!)).toBe(0); const f = make('full'); expect(partingCost(f, f.staff[0]!)).toBe(2_900_000); expect(cash(f) - cash(letGo(f, 77))).toBe(2_900_000); expect(findings(make('none')).length).toBe(1);
  const t = make('trial'); until(t, '2027-04-10'); expect(t.staff[0]!.papers).toBe('full');
});
it('an agreement brings payments in on time', () => {
  const late = (a: 'none' | 'strict') => { let n = 0; for (let i = 0; i < 200; i++) { const w = setAgreement(free(i), a); seat(w, 'online', { reliability: 0.7 }); n += w.ledger.some((e) => e.category === 'fees' && !e.paidOn) ? 1 : 0; } return n; };
  expect(late('strict')).toBeLessThan(late('none') * 0.8);
});
it('the bottom is a new start, whatever you choose', () => {
  for (const id of ['small', 'work', 'hand', 'family']) {
    const w = free(2, 0); for (let i = 0; i < 5; i++) seat(w); w.business.lease = { monthly: 4_000_000, until: '2027-12-01' } as World['business']['lease']; w.business.space = 'own'; post(w, 'living', -9_000_000, 'x');
    const c = addCard(w, 'bottom'), x = decide(w, c.id, id).world; if (id !== 'family') { expect(x.business.lease).toBeUndefined(); expect(x.debts.length).toBe(1); } if (id === 'hand') expect(x.students.every((s) => s.status === 'left')).toBe(true);
    if (id === 'family') expect(cash(x)).toBeGreaterThan(0); until(x, '2027-06-01'); expect(monthlyPicture(x).net).toBeTypeOf('number'); if (id !== 'hand') expect(openGroups(x).length).toBeLessThan(2);
  }
});
it('every office event can be played with every answer', () => {
  for (const e of OFFICE_EVENTS) for (const c of e.choices) for (let i = 0; i < 4; i++) { const w = setReceipts(free(i)), s = seat(w); addDebt(w, 'bank', 'Loan', 1e6, 5, 1); const card = addCard(w, e.id, { sid: s.id }), r = decide(w, card.id, c.id); expect(viewCard(w, card).title + r.result.text).not.toMatch(/[{}]/); }
});
