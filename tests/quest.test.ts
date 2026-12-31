import { describe, expect, it } from 'vitest';
import { CHALLENGES } from '../src/data/challenges';
import { EVENTS } from '../src/data/events';
import { RETIRED, SMALL } from '../src/data/retired';
import { viewCard, decide } from '../src/engine/cards';
import { cash, clone, knob } from '../src/engine/core';
import { drawEvent, eventOptions, stageOf } from '../src/engine/effects';
import { addDays } from '../src/engine/dates';
import { begin, canCarry, choices, goalFor, hardness, measure, questDay } from '../src/engine/quest';
import { addCard, enquiryRate, newLead } from '../src/engine/sim';
import { world } from './helpers';
import { rich } from './late';

const quest = (w: ReturnType<typeof rich>) => { w.inbox = []; w.date = addDays(w.date, 20); questDay(w); return w.inbox[0]; };
describe('big goals', () => {
  it('are offered to a rich player soon, three that differ, and you may say no', () => {
    const w = rich(), c = quest(w)!; expect(c.def).toBe('quest');
    const l = viewCard(w, c).choices; expect(l).toHaveLength(4); expect(new Set(l.map((x) => x.label)).size).toBe(4);
    const no = decide(w, c.id, 'no').world; expect(no.quest).toBeUndefined(); expect(quest(no)?.def).not.toBe('quest');
  });
  it('are not for somebody who has just started', () => { const w = world(); w.date = addDays(w.date, 40); questDay(w); expect(w.inbox).toEqual([]); });
  it('get harder after a win and easier after a loss, inside limits', () => {
    const c = CHALLENGES.find((x) => x.kind === 'students' && x.how === 'grow')!;
    const w = rich(); begin(w, c); const g = w.quest!.goal; w.quest!.goal = 1; questDay(w);
    expect(w.quest).toBeUndefined(); expect(hardness(w)).toBeCloseTo(1.2); expect(goalFor(w, c)!).toBeGreaterThan(g);
    const x = rich(); begin(x, c); x.date = x.quest!.until; questDay(x); expect(hardness(x)).toBeCloseTo(0.75); expect(goalFor(x, c)!).toBeLessThan(g);
    for (let i = 0; i < 30; i++) { begin(x, c); x.quest!.goal = 1; questDay(x); } expect(hardness(x)).toBeLessThanOrEqual(2.5);
  });
  it('change the city only until they end', () => {
    const c = CHALLENGES.find((x) => x.twist?.some((t) => t.knob === 'demand'))!, w = rich(), before = enquiryRate(w).rate; begin(w, c);
    expect(knob(w, 'demand')).not.toBe(1); expect(enquiryRate(w).rate).not.toBeCloseTo(before, 5);
    w.quest!.how = 'grow'; w.quest!.goal = 0; questDay(w); expect(knob(w, 'demand')).toBe(1);
  });
  it('pay a prize, and a loss costs no money', () => {
    const w = rich(); const won = addCard(w, 'questEnd', { won: 1, title: 'A', kind: 'students', goal: 1, now: 1, prize: 5_000_000 }), had = cash(w);
    expect(cash(decide(w, won.id, 'cash').world) - had).toBe(5_000_000);
    const x = rich(); const l = addCard(x, 'questEnd', { won: 0, title: 'A', kind: 'students', goal: 9, now: 1, prize: 1 }); expect(cash(decide(x, l.id, 'ok').world)).toBe(cash(x));
  });
  it('can all be measured', () => { const w = rich(); for (const c of CHALLENGES) expect(Number.isFinite(measure(w, c.kind)), c.id).toBe(true); expect(choices(w).length).toBe(3); });
});
describe('problems that fit your size', () => {
  it('managers bring only what their numbers show, with a view from people who work for you', () => {
    const w = rich(); const l = eventOptions(w, 'board'); expect(l.length).toBeGreaterThan(4);
    for (const { def } of l) { const c = { id: 1, def: def.id, date: w.date, ctx: {}, causes: [] }; const v = viewCard(w, c); expect(v.body + v.title, def.id).not.toMatch(/[{}]/); expect(v.views?.length ?? 0).toBe(def.views?.length ?? 0); }
    const alone = rich(); alone.staff = alone.staff.filter((s) => s.role === 'teacher'); expect(eventOptions(alone, 'board').every((o) => !o.def.views)).toBe(true);
    expect(eventOptions(world(), 'board')).toEqual([]);
  });
  it('leave a school alone when it is short of money', () => { const w = rich(); w.ledger = []; expect(canCarry(w)).toBe(false); });
  it('come with no trifles for a big school, and never the retired ones', () => {
    const w = rich(); expect(stageOf(w)).toBeGreaterThanOrEqual(4); const seen = new Set<string>(); const x = clone(w); for (let i = 0; i < 3000; i++) seen.add(drawEvent(x)?.def ?? '');
    for (const id of seen) { expect(RETIRED.has(id), id).toBe(false); expect(SMALL[id] ?? 5, id).toBeGreaterThanOrEqual(stageOf(w)); }
    for (const id of [...RETIRED, ...Object.keys(SMALL)]) expect(EVENTS.some((e) => e.id === id), id).toBe(true);
  });
  it('one branch can only draw so many people', () => {
    const w = rich(), a = enquiryRate(w).rate; for (let i = 0; i < 400; i++) newLead(w, 'test').status = 'active';
    expect(enquiryRate(w).rate).toBeLessThan(a * 0.6); expect(enquiryRate(w).rate).toBeGreaterThan(0);
  });
});
