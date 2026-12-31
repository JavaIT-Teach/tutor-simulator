import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Priority, Student, World } from '../src/engine/types';
import { canTeach, cash, roomCostPerLesson, unpaid } from '../src/engine/core';
import { addDays } from '../src/engine/dates';
import { addCard, joinGroup, newLead, tick } from '../src/engine/sim';
import { askRaise, checkIn, closeGroup, decide, meetContact, meetingBlock, raiseGroup, viewCard } from '../src/engine/cards';
import { openTalk, willingness } from '../src/engine/talk';
import { meet, memoryOf, remember } from '../src/engine/people';
import { exportSave, importSave } from '../src/engine/save';
import { EVENTS } from '../src/data/events';
import { fill } from '../src/engine/effects';
import { autoplay, world } from './helpers';

const lead = (w: World, o: Partial<Student> = {}, priority: Priority = 'care') => {
  const s = newLead(w, 'test'); Object.assign(s, { trust: 50, budget: 700_000 }, o); s.mind = { priority, quick: false, guarded: false, known: false, memory: [] }; return s;
};
const enrolled = (w: World, o: Partial<Student> = {}) => {
  const s = lead(w, o); s.reliability = 1;
  if (!w.groups.length) w.groups.push({ id: 900, pattern: 'A', part: 'evening', place: 'online', openedOn: w.date, roomOwed: 0, lessons: 0 });
  joinGroup(w, s, 900); return s;
};
const sum = (w: World) => willingness(w, w.talks[0]!).reduce((a, x) => a + x.points!, 0);
const play = (w: World, id: string) => decide(w, w.inbox[0]!.id, id);

describe('conversations', () => {
  it('reward the argument that fits the person and punish the one that does not', () => {
    const gain = (p: Priority, move: string) => { let w = world({ hasJob: false }); const s = lead(w, {}, p); openTalk(w, 'price', { sid: s.id, price: 700_000 }); const a = sum(w); w = play(w, move).world; return sum(w) - a; };
    expect(gain('care', 'care')).toBeGreaterThan(gain('care', 'standing'));
    expect(gain('status', 'standing')).toBeGreaterThan(gain('status', 'care'));
    expect(gain('care', 'push')).toBeLessThan(0);
  });
  it('run out of patience and then force an answer', () => {
    let w = world({ hasJob: false }); const s = lead(w); openTalk(w, 'price', { sid: s.id, price: 700_000 });
    for (const m of ['ask', 'results', 'care', 'standing']) w = play(w, m).world;
    expect(viewCard(w, w.inbox[0]!).choices.map((c) => c.id)).toEqual(['decide', 'leave']);
  });
  it('explain the answer with points that add up to the chance', () => {
    for (let i = 0; i < 30; i++) {
      let w = world({ hasJob: false }, i); const s = lead(w); openTalk(w, 'price', { sid: s.id, price: 700_000 });
      w = play(w, 'care').world; const total = sum(w); const { result } = play(w, 'decide');
      if (!result.title) continue; // a counter-offer
      expect(result.causes.some((c) => c.label === `Chance they would say yes: ${total}%`)).toBe(true);
    }
  });
  it('bring accept, refuse, counter and come back later', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const w = world({ hasJob: false }, i); const s = lead(w, { budget: i % 2 ? 640_000 : 420_000 }); openTalk(w, 'price', { sid: s.id, price: 700_000 });
      let r = play(w, 'decide');
      if (r.world.talks.length) { seen.add('counter'); expect(r.world.talks[0]!.counter).toBeLessThan(700_000); const t = play(r.world, 'take'); expect(t.world.students[0]!.price).toBe(r.world.talks[0]!.counter); expect(t.world.inbox.some((c) => c.def === 'place')).toBe(true); r = play(r.world, 'middle'); }
      expect(r.world.talks).toHaveLength(0);
      seen.add( r.result.title.endsWith('yes') ? 'yes' : r.world.scheduled.some((x) => x.def === 'sys:return') ? 'later' : 'no');
    }
    expect([...seen].sort()).toEqual(['counter', 'later', 'no', 'yes']);
  });
  it('take three months at once when that was agreed', () => {
    for (let i = 0; i < 60; i++) {
      let w = world({ hasJob: false }, i); w.business.registeredOn = w.date; const s = lead(w, { budget: 1_400_000 }); openTalk(w, 'price', { sid: s.id, price: 700_000 });
      w = play(w, 'prepay').world; const r = play(w, 'decide'); if (!r.result.title.endsWith('yes')) continue;
      const online = viewCard(r.world, r.world.inbox[0]!).choices.find((c) => c.id.startsWith('room') || c.id.startsWith('online'))!;
      w = play(r.world, online.id).world; const x = w.students[0]!; if (x.status !== 'active') continue;
      expect(cash(w)).toBe(8_000_000 + 640_000 * 3); expect(x.nextFeeOn).toBe('2027-04-01'); expect(unpaid(w)).toHaveLength(0);
      const back = closeGroup(w, x.groupId!); expect(cash(back)).toBe(8_000_000); return;
    }
    throw new Error('nobody agreed');
  });
  it('change a price only when the person agrees', () => {
    let yes = 0, no = 0;
    for (let i = 0; i < 60; i++) {
      const w0 = world({ hasJob: false }, i); const s = enrolled(w0, { satisfaction: 75 });
      const w = askRaise(w0, s.id, 20); expect(w.talks[0]!.price).toBe(840_000);
      const r = play(w, 'decide'); const x = r.world.students[0]!;
      if (r.result.title === 'Agreed') { yes++; expect(x.price).toBe(840_000); } else { no++; expect(x.price).toBe(700_000); }
    }
    expect(yes).toBeGreaterThan(5); expect(no).toBeGreaterThan(5);
  });
  it('raising a whole group by message makes some people think about leaving', () => {
    let leaving = 0;
    for (let i = 0; i < 20; i++) { const w = world({ hasJob: false }, i); for (let k = 0; k < 4; k++) enrolled(w); const x = raiseGroup(w, 900, 20); leaving += x.inbox.length; expect(x.students.every((s) => s.price === 840_000)).toBe(true); }
    expect(leaving).toBeGreaterThan(10);
  });
});

describe('memory', () => {
  it('changes how people answer, and fades slowly', () => {
    const w = world(); const s = lead(w);
    remember(w, s.mind, 'x', -14); expect(memoryOf(w, s.mind)).toBe(-14);
    openTalk(w, 'price', { sid: s.id, price: 700_000 }); expect(willingness(w, w.talks[0]!).find((c) => c.label.includes('remember'))!.points).toBe(-14);
    w.date = addDays(w.date, 365); expect(memoryOf(w, s.mind)).toBeCloseTo(-7);
  });
  it('checking in teaches you what an open person cares about', () => {
    const w = world({ hasJob: false }); const s = enrolled(w); const r = checkIn(w, s.id);
    expect(r.world.students[0]!.mind.known).toBe(true); expect(w.students[0]!.mind.known).toBe(false);
  });
});

describe('contacts', () => {
  it('rarely agree at once and need time between meetings', () => {
    let first = 0, ever = 0, meetings = 0;
    for (let i = 0; i < 60; i++) {
      let w = world({ hasJob: false }, i); meet(w, 'landlord', 0);
      for (let k = 0; k < 12; k++) {
        const c = w.contacts[0]!; expect(meetingBlock(w, c)).toBeUndefined();
        w = meetContact(w, c.id);
        for (const m of ['care', 'free', 'standing']) if (viewCard(w, w.inbox[0]!).choices.some((x) => x.id === m)) w = play(w, m).world;
        w = play(w, 'decide').world; w.me.energy = 80;
        if (w.contacts[0]!.dealUntil) { ever++; meetings += w.contacts[0]!.meetings; if (k === 0) first++; expect(w.business.roomDiscount!.share).toBe(0.3); break; }
        expect(meetingBlock(w, w.contacts[0]!)).toContain('Too soon');
        w.date = addDays(w.date, 40);
      }
    }
    expect(first).toBeLessThan(25); expect(ever).toBeGreaterThan(45); expect(meetings / ever).toBeGreaterThan(1.8);
  });
  it('a school only says yes in its season', () => {
    for (let i = 0; i < 20; i++) { let w = world({ hasJob: false, startDate: '2027-04-10' }, i); const c = meet(w, 'school', 80); w = meetContact(w, c.id); const r = play(w, 'decide'); expect(r.result.title).toBe('Wrong season'); expect(r.world.contacts[0]!.dealUntil).toBeUndefined(); }
  });
  it('written permission from your employer lifts the ban, and only that does', () => {
    for (let i = 0; i < 40; i++) {
      let w = world({}, i); expect(canTeach(w)).toBe(false); const c = w.contacts.find((x) => x.kind === 'employer')!; c.stance = 90;
      w = play(meetContact(w, c.id), 'decide').world;
      expect(canTeach(w)).toBe(!!w.contacts.find((x) => x.kind === 'employer')!.dealUntil);
      if (canTeach(w)) return;
    }
    throw new Error('never agreed');
  });
});

describe('goals', () => {
  it('finish when a student gets there, and every ending works', () => {
    for (const id of ['next', 'story', 'friends', 'bye']) {
      const w = world({ hasJob: false, startDate: '2027-01-03' }); const s = enrolled(w); s.progress = 100; s.aim!.extra = 3; s.aim!.by = addDays(w.date, 5); w.inbox = [];
      for (let i = 0; i < 12 && !w.inbox.some((c) => c.def === 'goal'); i++) { w.inbox = []; tick(w); }
      const c = w.inbox.find((x) => x.def === 'goal')!; const r = decide(w, c.id, id);
      expect(r.world.log.some((l) => l.title.endsWith('reached their goal'))).toBe(true); expect(r.result.title).toBeTruthy();
    }
  });
});

describe('event texts', () => {
  it('have no leftover placeholders', () => {
    const w = world({ hasJob: false }); const s = enrolled(w);
    for (const e of EVENTS) for (const t of [e.title, e.body, e.why, ...e.choices.flatMap((c) => [c.label, c.ok.text, c.fail?.text ?? ''])]) expect(fill(w, t, s)).not.toMatch(/[{}]|NaN|undefined/);
    expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length);
    for (const e of EVENTS) if (!e.subject && !e.followUp) expect([e.title, e.body, e.why, ...e.choices.map((c) => c.ok.text)].join()).not.toMatch(/\{(student|payer)\}/);
  });
});

describe('careers from older versions', () => {
  const dir = new URL('./fixtures/', import.meta.url);
  for (const f of readdirSync(dir)) it(`${f} opens, keeps everything and plays on`, () => {
    const text = readFileSync(new URL(f, dir), 'utf8'), old = JSON.parse(text).world as World, w = importSave(text);
    expect(w.schema).toBe(6); expect(w.students.every((s) => s.district && s.via)).toBe(true); if (w.business.space === 'cowork') expect(roomCostPerLesson(w)).toBe(Math.round(Math.ceil(w.setup.lessonMinutes / 30) / 2 * 150_000 * (1 - (w.business.roomDiscount && w.date <= w.business.roomDiscount.until ? w.business.roomDiscount.share : 0)))); expect(cash(w)).toBe(cash(old)); expect(w.ledger).toEqual(old.ledger); expect(w.log.filter((e) => !/full-time now$/.test(e.title))).toEqual(old.log); expect(w.overrides).toEqual(old.overrides); expect(w.setup).toEqual(old.setup);
    expect(w.students.map((s) => [s.id, s.name, s.price, s.status])).toEqual(old.students.map((s) => [s.id, s.name, s.price, s.status]));
    expect(w.rng).toBe(old.rng); expect(importSave(text)).toEqual(w); expect(importSave(exportSave(w))).toEqual(w);
    for (const c of w.inbox) for (const ch of viewCard(w, c).choices) if (!ch.locked) decide(w, c.id, ch.id);
    autoplay(w, 200, 4);
  });
  it('a card already open for a student still works', () => { const w = world({ hasJob: false }); const s = lead(w); addCard(w, 'trial', { sid: s.id }); expect(viewCard(w, w.inbox[0]!).choices).toHaveLength(4); });
});
