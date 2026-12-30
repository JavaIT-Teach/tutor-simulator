import { describe, expect, it } from 'vitest';
import { arrange, offerSeat, rightPlace } from '../src/engine/arrange';
import { groupMoney, teamMonthly } from '../src/engine/advice';
import { activeStudents, membersOf, openGroups, waiting } from '../src/engine/core';
import { setAssumption, setLeave } from '../src/engine/cards';
import { joinGroup, newLead } from '../src/engine/sim';
import type { Staff, Student, World } from '../src/engine/types';
import { world } from './helpers';

const free = (seed = 1): World => { const w = world({ hasJob: false, savings: 90_000_000 }, seed); w.business.registeredOn = w.date; hire(w, 'assistant'); return w; };
const hire = (w: World, role: Staff['role']) => { const s: Staff = { id: w.nextId++, name: `${role === 'teacher' ? 'Timur' : 'Dana'} Omarova`, role, from: w.date, wage: role === 'teacher' ? 90_000 : 1_500_000, owed: 0, skill: 60, warm: 60, loyal: 60, mood: 70, about: 'x', minutes: 0 }; w.staff.push(s); return s; };
const person = (w: World, o: Partial<Student> = {}) => Object.assign(newLead(w, 'x'), { level: 2, part: 'evening', onlineOk: true, trust: 95, price: 700_000, district: 'mirzo', status: 'waiting', waitingSince: w.date, ...o } as Partial<Student>);
const group = (w: World, id: number, n: number, place: 'room' | 'online', o: Partial<Student> = {}, slot = 0) => { w.groups.push({ id, pattern: id % 2 ? 'A' : 'B', part: 'evening', slot, place, openedOn: w.date, roomOwed: 0, lessons: 0 }); for (let i = 0; i < n; i++) joinGroup(w, person(w, o), id); return w.groups.at(-1)!; };

describe('the assistant arranges the groups', () => {
  it('one to four students are online, five get a room', () => {
    const w = free(); expect([1, 4, 5, 8].map((n) => rightPlace(w, n))).toEqual(['online', 'online', 'room', 'room']);
    const g = group(w, 901, 4, 'room'); arrange(w); expect(g.place).toBe('online');
    const x = free(), h = group(x, 901, 5, 'online'); arrange(x); expect(h.place).toBe('room'); expect(h.teacher).toBeUndefined();
  });
  it('does not move a group back and forth', () => { const w = free(), g = group(w, 901, 5, 'online'); arrange(w); membersOf(w, 901)[0]!.status = 'left'; arrange(w); expect(g.place).toBe('room'); });
  it('you teach until seven, then a hired teacher takes it', () => {
    const w = free(), t = hire(w, 'teacher'), g = group(w, 901, 6, 'room'); arrange(w); expect(g.teacher).toBeUndefined();
    joinGroup(w, person(w), 901); arrange(w); expect(g.teacher).toBe(t.id); expect(groupMoney(w, g).left).toBeGreaterThan(0);
  });
  it('a group that cannot carry the pay stays with you', () => { const w = free(); hire(w, 'teacher').wage = 900_000; const g = group(w, 901, 7, 'room'); arrange(w); expect(g.teacher).toBeUndefined(); });
  it('a full week goes to a teacher sooner', () => { const w = free(), t = hire(w, 'teacher'); w.plan.outreach = 40; w.business.space = 'own'; for (let i = 0; i < 4; i++) group(w, 901 + i, 5, 'room', { level: (i % 2 ? 1 : 3) as 1 }, i >> 1); arrange(w); expect(openGroups(w).some((g) => g.teacher === t.id)).toBe(true); });
  it('fills a room from a small online group and the people who wait', () => {
    const w = free(), g = group(w, 901, 3, 'online'); for (let i = 0; i < 3; i++) person(w, { onlineOk: false }); arrange(w); expect(g.place).toBe('room'); expect(membersOf(w, 901)).toHaveLength(6); expect(waiting(w)).toHaveLength(0);
  });
  it('opens an online group for a few, a room for five, and nothing that loses money', () => {
    const w = free(); for (let i = 0; i < 3; i++) person(w); arrange(w); expect(openGroups(w)).toHaveLength(1); expect(openGroups(w)[0]!.place).toBe('online');
    const x = free(); for (let i = 0; i < 6; i++) person(x, { onlineOk: false }); arrange(x); expect(openGroups(x)[0]!.place).toBe('room');
    const y = free(); for (let i = 0; i < 4; i++) person(y, { onlineOk: false }); arrange(y); expect(openGroups(y)).toHaveLength(0); expect(waiting(y)).toHaveLength(4);
  });
  it('joins two small groups when people agree, and nobody is lost', () => {
    let one = 0; for (let i = 1; i < 25; i++) { const w = free(i); group(w, 901, 2, 'online'); group(w, 902, 3, 'online'); arrange(w); expect(activeStudents(w)).toHaveLength(5); if (openGroups(w).length === 1) { one++; expect(openGroups(w)[0]!.place).toBe('room'); } } expect(one).toBeGreaterThan(5);
  });
  it('asks each person at most once a month', () => { const w = free(); group(w, 901, 8, 'online'); const s = person(w); s.movedAsk = w.date; group(w, 902, 1, 'online'); expect(offerSeat(w, s)).toBe(false); });
  it('says what changed, follows your numbers, and stops when you take it back', () => {
    const w = free(); group(w, 901, 5, 'online'); arrange(w); expect(teamMonthly(w).changes[0]!.note).toContain('now in a room'); expect(teamMonthly(w).bad).toBe(0);
    let x = free(); group(x, 901, 5, 'online'); x = setAssumption(x, 'rule.room', 6); arrange(x); expect(x.groups[0]!.place).toBe('online');
    let y = free(); group(y, 901, 5, 'online'); y = setLeave(y, { place: false }); arrange(y); expect(y.groups[0]!.place).toBe('online');
  });
});
