import { describe, expect, it } from 'vitest';
import type { Role, Staff, Student, World } from '../src/engine/types';
import { activeStudents, branches, cash, chance, managerOf, monthlyPicture, num, openGroups, ownSetup, sitesOf, week } from '../src/engine/core';
import { decide, giveNotice, viewCard } from '../src/engine/cards';
import { addCard, enquiryRate, joinGroup, lessonParts, newLead, roomToGrow, tick } from '../src/engine/sim';
import { books, ending, endings, mayFollow, openCompany, sellPrice, setWriting, settleDown } from '../src/engine/grow';
import { owedLessons } from '../src/engine/solo';
import { paid, taxBill } from '../src/engine/office';
import { goodbye, hireBlock, letGo, worth } from '../src/engine/staff';
import { nextStep, road } from '../src/engine/chain';
import { siteAdvice, openSite } from '../src/engine/sites';
import { applyBlock } from '../src/engine/job';
import { eventOptions } from '../src/engine/effects';
import { exportSave, importSave } from '../src/engine/save';
import { autoplay, live, world } from './helpers';

const until = (w: World, d: string) => { while (w.date < d) { w.inbox = []; tick(w); } return w; };
const solo = (seed = 7, savings = 300_000_000) => { const w = live({ hasJob: false, savings }, seed); w.business.registeredOn = w.date; w.business.form = 'sole'; return w; };
const person = (w: World, role: Role, o: Partial<Staff> = {}) => { const s: Staff = { id: w.nextId++, name: `${role} Karimova`, role, from: '2026-06-01', wage: role === 'teacher' ? 90_000 : 6_000_000, owed: 0, skill: 60, warm: 60, loyal: 60, mood: 70, minutes: 0, about: 'x', papers: 'full', ...o }; w.staff.push(s); return s; };
let gid = 900;
const group = (w: World, n: number, o: { teacher?: number; at?: number; place?: 'room' | 'online'; slot?: number } = {}, p: Partial<Student> = {}) => { const id = gid++; w.groups.push({ id, pattern: 'A', part: 'evening', slot: 0, place: 'room', openedOn: w.date, roomOwed: 0, lessons: 0, ...o }); for (let i = 0; i < n; i++) { const s = newLead(w, 'x'); Object.assign(s, { reliability: 2, price: 700_000, satisfaction: 72 }, p); joinGroup(w, s, id); } return id; };
const own = (w: World) => { w.business.space = 'own'; w.business.lease = { monthly: 7_000_000, deposit: 7_000_000, until: '2027-07-01' }; return w; };
const branch = (w: World, d: string, o: { openedOn?: string; boss?: boolean } = {}) => { const id = w.nextId++; (w.sites ??= []).push({ id, base: d, space: 'own', openedOn: o.openedOn ?? w.date, lease: { monthly: 6_000_000, deposit: 6_000_000, until: '2027-07-01' } }); if (o.boss) person(w, 'manager', { at: id }); return id; };

describe('a teacher who leaves', () => {
  it('takes some students, fewer with a written method, a good name or when you let them go', () => {
    const lost = (f: (w: World, t: Staff) => void, go = (w: World, t: Staff) => goodbye(w, t, 'x')) => { let n = 0; for (let i = 0; i < 40; i++) { const w = solo(i), t = person(w, 'teacher'); group(w, 8, { teacher: t.id }); f(w, t); go(w, t); n += 8 - activeStudents(w).length; } return n / 40; };
    const plain = lost(() => {}); expect(plain).toBeGreaterThan(1.5); expect(plain).toBeLessThan(3.5);
    expect(lost((w) => { w.method = 90; })).toBeLessThan(plain * 0.85); expect(lost((w) => { w.business.reputation = 95; })).toBeLessThan(plain); expect(lost((_, t) => { t.warm = 95; })).toBeGreaterThan(plain * 1.2);
    expect(lost(() => {}, (w, t) => { const x = letGo(w, t.id); Object.assign(w, x); })).toBeLessThan(plain * 0.75);
  });
  it('the card says how many, and a month of handover keeps most of them', () => {
    const w = solo(3), t = person(w, 'teacher', { loyal: 90 }); group(w, 8, { teacher: t.id }); addCard(w, 'staffQuits', { wid: t.id }); const v = viewCard(w, w.inbox[0]!); expect(v.stats![1]![1]).toContain(String(mayFollow(w, t))); expect(v.choices).toHaveLength(4);
    let stay = 0; for (let i = 0; i < 20; i++) { const k = { ...w, rng: i * 991 + 5 }, x = decide(k, w.inbox[0]!.id, 'hand').world; if (!x.staff.length) continue; stay++; expect(cash(x)).toBeLessThan(cash(w)); until(x, '2027-02-02'); expect(x.staff).toHaveLength(0); } expect(stay).toBeGreaterThan(9); expect(stay).toBeLessThan(20);
  });
  it('people who paid ahead get their money back when they follow', () => { for (let i = 0; i < 30; i++) { const w = solo(i), t = person(w, 'teacher', { warm: 99 }); group(w, 6, { teacher: t.id }, { prepaid: 3 }); goodbye(w, t, 'x'); const left = activeStudents(w).length; expect(owedLessons(w)).toBe(left * 2_100_000); } });
  it('good teachers expect more pay', () => { const w = solo(), a = person(w, 'teacher', { skill: 50 }), b = person(w, 'teacher', { skill: 90 }); expect(worth(w, b)).toBeGreaterThan(worth(w, a) * 1.2); const o = world(); expect(worth(o, b)).toBe(worth(o, a)); });
  it('careers from before keep everybody', () => { const w = world({ hasJob: false }), t = person(w, 'teacher', { warm: 99 }); group(w, 8, { teacher: t.id }); goodbye(w, t, 'x'); expect(activeStudents(w)).toHaveLength(8); });
});

describe('the written method', () => {
  it('takes half a year alone and less with a head of teaching', () => {
    const weeks = (head: boolean) => { let w = setWriting(solo(), true); if (head) person(w, 'head', { skill: 75 }); let n = 0; while ((w.method ?? 0) < 60) { const d = new Date(Date.parse(w.date) + 7 * 864e5).toISOString().slice(0, 10); until(w, d); if (++n > 90) break; } return n; };
    const alone = weeks(false), both = weeks(true); expect(alone).toBeGreaterThan(22); expect(alone).toBeLessThan(45); expect(both).toBeLessThan(alone * 0.75);
    const w = solo(); expect(week(w).rest - week(setWriting(w, true)).rest).toBe(4);
  });
  it('without it a second branch teaches worse, and the verdict says so first', () => {
    const w = own(solo()); person(w, 'assistant'); group(w, 6); expect(siteAdvice(w, 'own', 'sergeli')).toMatchObject({ tone: 'bad', word: 'Write your method first' }); w.method = 70; expect(siteAdvice(w, 'own', 'sergeli').word).toBe('Hire a manager first'); person(w, 'manager'); expect(siteAdvice(w, 'own', 'sergeli').word).not.toContain('first');
    w.method = 0; const at = branch(w, 'sergeli'), t = person(w, 'teacher'), g = group(w, 5, { at, teacher: t.id }), sum = () => lessonParts(w, g).reduce((n, p) => n + p.points!, 0), low = sum(); w.method = 80; expect(sum() - low).toBeGreaterThan(10); expect(road(w).some((s) => s.id === 'method' && s.done)).toBe(true); w.method = 10; expect(nextStep(w)).toBeDefined();
  });
  it('six weeks after opening the difference shows, and every answer leads on', () => {
    const w = own(solo()), at = branch(w, 'sergeli'); group(w, 5, { at, teacher: person(w, 'teacher').id }); until(w, '2027-02-11'); w.inbox = []; tick(w); const c = w.inbox.find((x) => x.def === 'branchTwo')!; expect(c).toBeTruthy();
    for (const ch of viewCard(w, c).choices) { const x = decide({ ...w, inbox: [c] }, c.id, ch.id); expect(x.result.title).toBeTruthy(); } expect(decide({ ...w, inbox: [c] }, c.id, 'write').world.method).toBeGreaterThan(12);
    const k = own(solo()); k.method = 80; branch(k, 'sergeli'); until(k, '2027-02-13'); expect(k.log.some((l) => l.title.includes('works like your first'))).toBe(true);
  });
});

describe('each branch on its own', () => {
  const two = () => { const w = own(solo()); group(w, 8); group(w, 7, { slot: 1, teacher: person(w, 'teacher').id }); const at = branch(w, 'sergeli', { boss: true }); group(w, 3, { at, teacher: person(w, 'teacher').id }); group(w, 4, { place: 'online', slot: 2 }); return { w, at }; };
  it('the places add up to the whole business', () => { const { w } = two(), l = books(w); expect(l).toHaveLength(3); expect(Math.abs(l.reduce((n, b) => n + b.left, 0) - monthlyPicture(w).business)).toBeLessThan(5); for (const b of l) expect(Math.abs(b.fees - b.teachers - b.rent - b.people - b.office - b.left)).toBeLessThan(2); });
  it('shows the branch that loses, and your own unpaid work', () => { const { w, at } = two(), l = books(w); expect(l.find((b) => b.at === at)!.left).toBeLessThan(0); expect(l[0]!.left).toBeGreaterThan(0); expect(l[0]!.you).toBe(Math.round(num(w, 'staff.teacherLesson') * 13)); });
  it('asks after three bad months, not in the first half year', () => {
    const { w, at } = two(); w.sites![0]!.openedOn = '2026-06-01'; const seen: string[] = []; while (w.date < '2027-04-02') { w.inbox = []; tick(w); for (const c of w.inbox) if (c.def === 'branchLoss' && !seen.includes(w.date)) seen.push(w.date); } expect(seen).toEqual(['2027-04-01']);
    const c = w.inbox.find((x) => x.def === 'branchLoss') ?? addCard(w, 'branchLoss', { at }); w.inbox = [c]; const v = viewCard(w, c); expect(v.choices.map((x) => x.id)).toEqual(['rent', 'push', 'shut', 'wait']); for (const ch of v.choices) expect(decide(w, c.id, ch.id).result.title).toBeTruthy(); const x = decide(w, c.id, 'shut').world; expect(sitesOf(x)).toHaveLength(0); expect(openGroups(x).length).toBe(openGroups(w).length);
    const y = two().w; until(y, '2027-05-02'); expect(y.red?.[String(y.sites![0]!.id)]).toBeUndefined();
  });
  it('a card about a closed branch can still be answered', () => { const w = solo(); for (const d of ['branchLoss', 'branchTwo']) { addCard(w, d, { at: 55555 }); const c = w.inbox.at(-1)!; expect(viewCard(w, c).choices).toHaveLength(1); w.inbox = [c]; expect(decide(w, c.id, 'ok').world.inbox).toHaveLength(0); } });
});

describe('a company', () => {
  it('five people, then a company with its own taxes', () => {
    const w = solo(); for (let i = 0; i < 5; i++) person(w, 'teacher'); expect(hireBlock(w, 'teacher')).toContain('company'); w.inbox = []; tick(w); expect(w.inbox.some((c) => c.def === 'company')).toBe(true); const c = w.inbox.find((x) => x.def === 'company')!; expect(viewCard(w, c).stats).toHaveLength(3);
    const x = openCompany(w); expect(cash(w) - cash(x)).toBe(440_000); expect(hireBlock(x, 'teacher')).toBeUndefined(); expect(taxBill(x, 100_000_000, 3, 10_000_000)).toMatchObject({ turnover: 4_000_000, staff: 1_200_000 }); expect(taxBill(w, 100_000_000, 3).turnover).toBe(1_000_000); expect(monthlyPicture(x).tax).toBeGreaterThan(monthlyPicture(w).tax);
    x.date = '2027-01-31'; x.inbox = []; tick(x); expect(x.ledger.some((e) => e.note === 'Tax on money you took out' && e.amount < 0)).toBe(true);
  });
  it('tax on pay counts only people with papers', () => { const w = solo(); person(w, 'manager'); person(w, 'manager', { papers: 'none' }); w.ledger.push({ id: 1e6, date: w.date, dueOn: w.date, paidOn: w.date, category: 'wages', amount: -10_000_000, note: 'x' }); expect(paid(w, w.date, w.date)).toBe(5_000_000); });
  it('a room costs shop prices now, and the old price in old careers', () => { expect(ownSetup(solo())).toBe(16_300_000); expect(ownSetup(world())).toBe(5_000_000); });
});

describe('ways to settle', () => {
  const calm = () => { const w = solo(7, 40_000_000); w.business.space = 'home'; w.setup.monthlyExpenses = 3_000_000; group(w, 8); group(w, 6, { slot: 1 }); w.date = '2028-02-14'; return w; };
  it('small: asked once after a year, kind to you, and reversible', () => {
    const w = calm(); w.inbox = []; tick(w); const c = w.inbox.find((x) => x.def === 'enough')!; expect(c).toBeTruthy(); const x = decide({ ...w, inbox: [c] }, c.id, 'small').world; expect(x.small).toBe('2028-02-15'); expect(x.chapters).toHaveLength(1); expect(ending(x, 'small').ready).toBe(false);
    x.business.space = 'own'; x.business.lease = { monthly: 7e6, deposit: 7e6, until: '2028-12-01' }; person(x, 'assistant'); x.ledger.push({ id: 1e6, date: x.date, dueOn: x.date, paidOn: x.date, category: 'work', amount: 90_000_000, note: 'x' }); expect(openSite(x, 'own', 'sergeli').world.small).toBeUndefined();
  });
  it('back to a job: everything is closed and paid, and the jobs are open', () => {
    const w = calm(); const t = person(w, 'teacher'); group(w, 4, { teacher: t.id, place: 'online', slot: 2 }, { prepaid: 3 }); const owed = owedLessons(w); expect(owed).toBeGreaterThan(0); const { world: x, result } = settleDown(w, 'back'); expect(result.title).toBe('You go back to a job');
    expect([activeStudents(x).length, openGroups(x).length, x.staff.length, owedLessons(x)]).toEqual([0, 0, 0, 0]); expect(cash(w) - cash(x)).toBeGreaterThanOrEqual(owed - 100_000); expect(applyBlock(x, 'small')).toBeUndefined(); autoplay(x, 200, 3);
  });
  it('sell: the price rewards a business that does not need you', () => {
    const w = own(solo()); const a = person(w, 'teacher'), b = person(w, 'teacher'); for (let i = 0; i < 6; i++) group(w, 10, { teacher: i % 2 ? a.id : b.id, slot: i }); const low = sellPrice(w); w.method = 90; const high = sellPrice(w); expect(high).toBeGreaterThan(low * 1.3); const me = { ...w, groups: w.groups.map((g) => { const { teacher: _t, ...r } = g; return r; }) } as World; expect(sellPrice(me)).toBeLessThan(high * 1.2);
    const { world: x } = settleDown(w, 'sell'); expect(cash(x) - cash(w)).toBe(high + 7_000_000); expect(x.business.space).toBe('home'); expect(x.business.lease).toBeUndefined(); expect(branches(x)).toHaveLength(0); expect(importSave(exportSave(x)).chapters).toHaveLength(1); autoplay(x, 300, 5);
  });
  it('chain: three run branches and a method', () => {
    const w = own(solo()); person(w, 'manager'); branch(w, 'sergeli', { boss: true }); branch(w, 'yunus', { boss: true }); w.method = 80; expect(branches(w).every((at) => managerOf(w, at))).toBe(true); expect(ending(w, 'chain').ready).toBe(true); const x = settleDown(w, 'chain').world; expect(x.chapters![0]!.kind).toBe('chain'); expect(ending(x, 'chain').ready).toBe(false); expect(x.staff).toHaveLength(3);
  });
  it('none of them is possible with a job, or with open messages', () => { const w = live({ hasJob: true }); expect(endings(w).every((e) => !e.ready)).toBe(true); const x = calm(); addCard(x, 'company'); expect(settleDown(x, 'back').world).toBe(x); expect(endings(giveNotice(w))).toHaveLength(4); });
});
it('events of a center can happen', () => {
  const w = own(solo()); person(w, 'teacher'); person(w, 'teacher'); for (let i = 0; i < 9; i++) group(w, 7, { slot: i, teacher: w.staff[0]!.id }); w.business.reputation = 70; const ids = () => eventOptions(w).map((o) => o.def.id); expect(ids()).toEqual(expect.arrayContaining(['good_teacher', 'two_answers', 'investor'])); w.method = 75; expect(ids()).toContain('manual_out'); expect(ids()).not.toContain('two_answers');
});
describe('a center fills slowly', () => {
  it('a name can rise only a little in a month, and falls at once', () => {
    const w = solo(); w.business.reputation = 50; w.inbox = []; tick(w); w.business.reputation = 90; w.inbox = []; tick(w); expect(w.business.reputation).toBeLessThanOrEqual(52.5); w.business.reputation = 20; w.inbox = []; tick(w); expect(w.business.reputation).toBeLessThan(25);
    const o = world({ hasJob: false }); o.inbox = []; tick(o); o.business.reputation = 90; tick(o); expect(o.business.reputation).toBeGreaterThan(85);
  });
  it('a great name fades when nothing feeds it', () => { const w = solo(); w.business.reputation = 95; w.nameWas = 95; until(w, '2028-01-02'); expect(w.business.reputation).toBeLessThan(85); expect(w.business.reputation).toBeGreaterThan(55); });
  it('a full branch draws fewer people, and a second branch opens new ground', () => {
    const w = own(solo()); for (let i = 0; i < 15; i++) group(w, 10, { slot: i }); const full = roomToGrow(w); expect(full).toBeLessThan(0.4); expect(roomToGrow({ ...w, real: false })).toBeGreaterThan(full); branch(w, 'sergeli'); expect(roomToGrow(w)).toBeGreaterThan(full * 1.4);
  });
  it('a channel levels off', () => { const add = (n: number, real = true) => { const w = real ? solo() : world({ hasJob: false }); w.business.registeredOn = w.date; w.business.audience = n; return enquiryRate(w).parts.find((p) => p.label === 'Your channel')!.add; }; expect(add(300) / add(300, false)).toBeGreaterThan(0.85); expect(add(6000)).toBeLessThan(add(3000) * 1.2); expect(add(6000, false)).toBeCloseTo(add(3000, false) * 2); });
  it('a successful student’s friends do not all call', () => { let n = 0; for (let i = 0; i < 300; i++) if (chance({ rng: i * 7919 } as World, roomToGrow(solo()) * num(solo(), 'demand.names') / 100)) n++; expect(n / 300).toBeGreaterThan(0.4); expect(n / 300).toBeLessThan(0.75); });
});
