import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyWorldData, parseWorldData, type WorldData } from '../src/engine/worldData';
import { cash, num } from '../src/engine/core';
import { decide, setAssumption, viewCard } from '../src/engine/cards';
import { addCard } from '../src/engine/sim';
import { fullMoney, shortMoney, showText } from '../src/engine/format';
import { findEvent } from '../src/engine/effects';
import { EVENTS } from '../src/data/events';
import { exportSave, importSave } from '../src/engine/save';
import { world } from './helpers';

const live = parseWorldData(JSON.parse(readFileSync(new URL('../public/world/world.json', import.meta.url), 'utf8')));
const src = { source: 'https://example.com/a', date: '2027-01-04', label: 'estimate' as const };
const sample = (): WorldData => ({
  ...structuredClone(live), updatedOn: '2027-01-05',
  assumptions: [{ ...src, id: 'price.market', value: 750_000 }],
  events: [{ ...src, id: 'w_sample', dept: 'market', title: 'Sample', body: 'Costs {m:500000}.', why: 'Test.', weight: 5,
    choices: [{ id: 'a', label: 'A', ok: { text: 'ok', fx: [{ op: 'cash', amount: -500_000, note: 'x' }] } }, { id: 'b', label: 'B', ok: { text: 'ok', fx: [{ op: 'later', event: 'w_next', min: 5, max: 9 }] } }] },
  { ...src, id: 'w_next', dept: 'market', followUp: true, title: 'Next', body: 'b', why: 'w', weight: 0, choices: [{ id: 'a', label: 'A', ok: { text: 'ok', fx: [] } }, { id: 'b', label: 'B', ok: { text: 'ok', fx: [] } }] }],
});

describe('the live world file', () => {
  it('is valid, and every event in it can be played through each choice', () => {
    for (const e of live.events) {
      const w = applyWorldData(world({ hasJob: false }), live);
      const c = addCard(w, e.id);
      for (const ch of viewCard(w, c).choices) if (!ch.locked) expect(decide(w, c.id, ch.id).result.text).toBeTruthy();
    }
  });
});
describe('world updates', () => {
  it('never replace the player’s own figure', () => {
    let w = setAssumption(world(), 'price.market', 650_000);
    w = applyWorldData(w, sample());
    expect(num(w, 'price.market')).toBe(650_000);
    expect(num(setAssumption(w, 'price.market', undefined), 'price.market')).toBe(750_000);
  });
  it('change nothing in a save except the feed', () => {
    const w = world(); const { feed: _a, ...before } = w; const { feed: _b, ...after } = applyWorldData(w, sample());
    expect(after).toEqual(before); expect(cash(applyWorldData(w, sample()))).toBe(cash(w));
  });
  it('keep an event that is still waiting in a save, and what it leads to', () => {
    let w = applyWorldData(world(), sample()); const c = addCard(w, 'w_sample');
    w = applyWorldData(w, { ...sample(), events: [] });
    expect(viewCard(w, c).title).toBe('Sample');
    w = decide(importSave(exportSave(w)), c.id, 'b').world;
    expect(w.feed.events.some((e) => e.id === 'w_next')).toBe(true);
  });
  it('are refused when something is wrong', () => {
    const bad = (f: (d: any) => void) => () => { const d = sample(); f(d); parseWorldData(d); };
    expect(bad(() => {})).not.toThrow();
    expect(bad((d) => { d.rate.source = ''; })).toThrow('source');
    expect(bad((d) => { d.rate.uzsPerUsd = 0; })).toThrow('rate');
    expect(bad((d) => { d.assumptions[0].id = 'nope'; })).toThrow('no assumption');
    expect(bad((d) => { d.assumptions[0].id = 'rule.room'; d.assumptions[0].value = 6; })).toThrow('own rule');
    expect(bad((d) => { d.assumptions[0].value = 1; })).toThrow('number from');
    expect(bad((d) => { d.events[0].id = 'wedding'; })).toThrow('w_');
    expect(bad((d) => { d.events[0].choices.pop(); })).toThrow('2 to 4');
    expect(bad((d) => { d.events[0].choices[1].ok.fx = [{ op: 'explode' }]; })).toThrow('does not have');
    expect(bad((d) => { d.events[0].choices[1].ok.fx = [{ op: 'cash', amount: -1000, note: 'x' }]; })).toThrow('free');
  });
});
describe('currency', () => {
  const rate = { uzsPerUsd: 12_500, date: '2026-12-29' };
  it('shows sum and dollars from the same stored sum', () => {
    expect(shortMoney(700_000, 'UZS', rate)).toBe('700k');
    expect(shortMoney(-1_250_000, 'UZS', rate)).toBe('−1.25M');
    expect(shortMoney(10_000_000, 'UZS', rate)).toBe('10M');
    expect(shortMoney(700_000, 'USD', rate)).toBe('$56');
    expect(fullMoney(-1_234_567, 'UZS', rate)).toBe('−1 234 567 sum');
    expect(fullMoney(1_234_567, 'USD', rate)).toBe('$98.77');
    expect(shortMoney(0, 'USD', rate)).toBe('$0');
    // a rich school: millions of dollars, billions of sum
    expect(shortMoney(31_650_000_000, 'USD', rate)).toBe('$2.53M'); expect(shortMoney(-31_680_000_000, 'UZS', rate)).toBe('−31.7B');
    expect(shortMoney(6_250_000_000, 'USD', rate)).toBe('$500k'); expect(shortMoney(12_499_000_000, 'USD', rate)).toBe('$1M'); expect(shortMoney(983_300_000, 'UZS', rate)).toBe('983.3M'); expect(shortMoney(999_600_000, 'UZS', rate)).toBe('1B');
  });
  it('switches amounts inside saved text', () => {
    expect(showText('Pays ⟦700000⟧ a month', 'UZS', rate)).toBe('Pays 700k sum a month');
    expect(showText('Pays ⟦700000⟧ a month', 'USD', rate)).toBe('Pays $56 a month');
  });
});

describe('consequences rewritten by the weekly review', () => {
  const ai = { source: 'AI review', date: '2027-01-04', label: 'guess' as const, reason: 'It had no lasting effect.' };
  const change = { ...ai, event: 'staff_room_gossip', choice: 'quiet', ok: { text: 'New result.', fx: [{ op: 'goodwill' as const, by: -7 }, { op: 'later' as const, event: 'w_next', min: 5, max: 9 }] } };
  const withIt = (r: object = {}): WorldData => ({ ...sample(), rewrites: [{ ...change, ...r }] });
  it('replace the result, and leave the other choices and the original alone', () => {
    const w = applyWorldData(world(), parseWorldData(withIt())), c = addCard(w, 'staff_room_gossip');
    const r = decide(w, c.id, 'quiet');
    expect(r.result.text).toBe('New result.'); expect(r.world.job.goodwill).toBe(w.job.goodwill - 7); expect(r.world.scheduled.some((x) => x.def === 'w_next')).toBe(true);
    const def = EVENTS.find((e) => e.id === 'staff_room_gossip')!;
    expect(def.choices.find((x) => x.id === 'quiet')!.ok.text).not.toBe('New result.');
    expect(findEvent(w, def.id)!.choices.filter((x) => x.id !== 'quiet')).toEqual(def.choices.filter((x) => x.id !== 'quiet'));
    expect(findEvent(applyWorldData(w, sample()), def.id)).toEqual(def);
    expect(importSave(exportSave(r.world))).toEqual(r.world);
  });
  it('are refused when they could break the game or pretend to be fact', () => {
    for (const bad of [{ event: 'nope' }, { choice: 'nope' }, { base: 0.5 }, { ok: undefined }, { label: 'verified' }, { source: 'somewhere' }, { ok: { text: 'x', fx: [{ op: 'win' }] } }, { ok: { text: 'x', fx: [{ op: 'goodwill', by: 500 }] } }, { ok: { text: 'x', fx: [{ op: 'later', event: 'gone', min: 1, max: 2 }] } }])
      expect(() => parseWorldData(withIt(bad)), JSON.stringify(bad)).toThrow('World data');
    expect(() => parseWorldData({ ...sample(), rate: { ...sample().rate, source: 'AI review', label: 'guess' } })).toThrow('source');
    expect(() => parseWorldData({ ...sample(), assumptions: [{ ...ai, id: 'price.market', value: 1 }] })).toThrow('World data');
  });
});
