import { describe, expect, it } from 'vitest';
import { adAdvice, advise, assistantGain, groupAdvice, groupMoney, hireAdvice, teamMonthly } from '../src/engine/advice';
import { autoPlace } from '../src/engine/auto';
import { activeStudents, adminHours, membersOf, openGroups, post, week } from '../src/engine/core';
import { decide, setLeave, viewCard } from '../src/engine/cards';
import { mergeInto, mergeTargets, placesFor, recommended } from '../src/engine/places';
import { addCard, joinGroup, newLead, nextDay } from '../src/engine/sim';
import { switchSop } from '../src/engine/sop';
import { applicants, lookFor, offers, usual } from '../src/engine/staff';
import type { Staff, Student, World } from '../src/engine/types';
import { world } from './helpers';

const free = (seed = 1): World => { const w = world({ hasJob: false, savings: 90_000_000 }, seed); w.business.registeredOn = w.date; return w; };
const staff = (w: World, role: Staff['role'], o: Partial<Staff> = {}): Staff => { const s: Staff = { id: w.nextId++, name: 'Dana Omarova', role, from: w.date, wage: role === 'teacher' ? 90_000 : 3_000_000, owed: 0, skill: 60, warm: 60, loyal: 60, mood: 70, about: 'Test', minutes: 0, ...o }; w.staff.push(s); return s; };
const group = (w: World, id: number, n: number, place: 'room' | 'online' = 'room', o: Partial<Student> = {}, g: object = {}) => {
  w.groups.push({ id, pattern: id % 2 ? 'A' : 'B', part: 'evening', place, openedOn: w.date, roomOwed: 0, lessons: 0, ...g } as World['groups'][0]);
  for (let i = 0; i < n; i++) { const s = newLead(w, 'x'); Object.assign(s, { level: 2, part: 'evening', onlineOk: true, trust: 90, price: 700_000, askedOn: '2020-01-01', ...o }); joinGroup(w, s, id, []); }
};

describe('is it a good idea?', () => {
  it('a small group in a paid room is not, a full one is', () => {
    const w = free(), who = Array.from({ length: 6 }, () => Object.assign(newLead(w, 'x'), { price: 700_000 }));
    expect(groupMoney(w, { place: 'room' }).need).toBe(5);
    const one = groupAdvice(w, 'room', undefined, who.slice(0, 1)); expect(one.tone).toBe('bad'); expect(one.lines.join(' ')).toContain('needs 5 students');
    expect(groupAdvice(w, 'room', undefined, who).tone).toBe('good'); expect(groupAdvice(w, 'online', undefined, who.slice(0, 1)).tone).toBe('good');
  });
  it('an assistant helps a big practice, not a small one', () => {
    const w = free(); group(w, 901, 4); const small = hireAdvice(w, 'assistant', 1_500_000, 10); expect(small.tone).toBe('bad'); expect(small.lines.join(' ')).toMatch(/starts to help at about 20 students/);
    for (let i = 2; i < 7; i++) group(w, 900 + i, 7, i % 2 ? 'room' : 'online', {}, { slot: i % 2, part: i > 4 ? 'morning' : 'evening' });
    expect(assistantGain(w, 10)).toBeGreaterThan(6); expect(hireAdvice(w, 'assistant', 1_500_000, 10).tone).toBe('good');
  });
  it('a teacher needs groups that can carry the pay', () => {
    const w = free(); group(w, 901, 2); expect(hireAdvice(w, 'teacher', 90_000).tone).toBe('bad'); const x = free(); for (let i = 1; i < 5; i++) group(x, 900 + i, 7, 'online', {}, { slot: i % 2 }); expect(hireAdvice(x, 'teacher', 90_000).tone).toBe('good');
  });
  it('an advert is judged by who really joined, free places and cash', () => {
    const w = free(); group(w, 901, 5); expect(adAdvice(w, 5, 500_000).tone).toBe('good'); expect(adAdvice(w, 0.2, 900_000).tone).toBe('bad');
    w.campaigns.push({ id: 5, channel: 'telegram', district: 'mirzo', budget: 500_000, from: w.date, until: w.date, expected: 5 }); for (let i = 0; i < 10; i++) newLead(w, 'ad', 0, { campaign: 5 }); const a = adAdvice(w, 5, 500_000); expect(a.word).toBe('Fix something first');
    const poor = free(); group(poor, 901, 5); post(poor, 'event', -89_500_000, 'x'); expect(adAdvice(poor, 5, 400_000).word).toBe('Too risky');
  });
  it('points at groups that lose money, and does not nag a healthy practice', () => {
    const w = free(); group(w, 901, 1); expect(advise(w)[0]!.text).toContain('loses'); expect(advise(w)[0]!.go).toBe('people');
    const x = free(); group(x, 901, 8); expect(advise(x).some((n) => n.text.includes('loses'))).toBe(false);
  });
  it('never recommends a paid room for one person', () => { const w = free(), s = Object.assign(newLead(w, 'x'), { part: 'evening', onlineOk: false, price: 700_000, district: 'mirzo' }); expect(recommended(placesFor(w, s))).toBeUndefined(); expect(placesFor(w, s).some((p) => p.place === 'room')).toBe(true); });
});

describe('two small groups', () => {
  it('can become one, if the people agree', () => {
    let done = 0;
    for (let seed = 1; seed < 12; seed++) { const w = free(seed); group(w, 901, 2); group(w, 902, 3); const g = w.groups[0]!, t = mergeTargets(w, g); expect(t[0]!.to.id).toBe(902); const r = mergeInto(w, 901, 902).world; expect(activeStudents(r)).toHaveLength(5); if (openGroups(r).length === 1) { done++; expect(membersOf(r, 902)).toHaveLength(5); } expect(mergeInto(r, 901, 902).world).toBe(r); expect(openGroups(w)).toHaveLength(2); }
    expect(done).toBeGreaterThan(3);
  });
  it('is not offered when they would not fit', () => { const w = free(); group(w, 901, 5); group(w, 902, 5); expect(mergeTargets(w, w.groups[0]!)).toEqual([]); const x = free(); group(x, 901, 2, 'room', { level: 1 }); group(x, 902, 2, 'room', { level: 3 }); expect(mergeTargets(x, x.groups[0]!)).toEqual([]); });
});

describe('a team that takes work away', () => {
  const ready = () => { let w = free(); group(w, 902, 3); staff(w, 'assistant'); w = switchSop(w, 'enquiry', true); const s = Object.assign(newLead(w, 'x'), { level: 2, part: 'evening', district: 'mirzo', status: 'waiting', waitingSince: w.date }); return { w, s }; };
  it('gives a new student a running group that suits them, and only then', () => {
    const { w, s } = ready(); expect(autoPlace(w, s.id)).toBe(true); expect(s.groupId).toBe(902); expect(teamMonthly(w).by).toEqual([['place', 1]]);
    const b = ready(); b.s.part = 'morning'; b.s.onlineOk = false; expect(autoPlace(b.w, b.s.id)).toBe(false); expect(b.s.status).toBe('waiting');
    const c = ready(), off = setLeave(c.w, { place: false }); expect(autoPlace(off, c.s.id)).toBe(false);
  });
  it('a teacher watches the tests of their own students', () => {
    const w = free(); const t = staff(w, 'teacher'); group(w, 902, 3, 'room', {}, { teacher: t.id }); expect(week(w).lessons).toBe(0); expect(teamMonthly(w).hours).toBeGreaterThan(5);
  });
  it('can be hired for half the hours at half the price', () => {
    const w = free(); expect(usual(w, 'assistant', 10)).toBe(1_500_000); expect(offers(w, 'assistant', 10)[1]).toBe(1_500_000); applicants(w, 'assistant', 1_500_000, 10); expect(w.candidates.every((x) => x.hours === 10 && x.wage < 1_800_000)).toBe(true);
    let x = lookFor(w, 'assistant', 1_500_000, 10); for (let i = 0; i < 12 && !x.inbox.some((c) => c.def === 'applicants'); i++) { x.inbox = []; x = nextDay(x); } expect(x.candidates.length).toBe(3); expect(x.candidates[0]!.hours).toBe(10);
  });
  it('gets better when you train them', () => { let w = free(); staff(w, 'assistant'); w.plan.coach = 5; const before = w.staff[0]!.warm, rest = week(w).rest; expect(week({ ...w, plan: { ...w.plan, coach: 0 } }).rest - rest).toBe(5); for (let i = 0; i < 60; i++) { w.inbox = []; w = nextDay(w); } expect(w.staff[0]?.warm ?? 99).toBeGreaterThan(before + 5); expect(adminHours(w)).toBeGreaterThan(0); });
  it('a trial can be settled with one question', () => { const w = free(), s = Object.assign(newLead(w, 'x'), { trust: 95, budget: 1_500_000 }); const c = addCard(w, 'trial', { sid: s.id }); expect(viewCard(w, c).choices.map((x) => x.id)).toContain('quick'); const r = decide(w, c.id, 'quick').world; expect(r.inbox.filter((x) => x.def === 'talk').length).toBeLessThan(2); expect(r.inbox.some((x) => x.def === 'trial')).toBe(false); });
});
