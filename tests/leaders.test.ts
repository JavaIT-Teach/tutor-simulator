import { describe, expect, it } from 'vitest';
import type { Staff, World } from '../src/engine/types';
import { activeStudents, adminHours, branches, cash, clashes, roomBusy, crewCost, managerOf, monthlyPicture, num, openGroups } from '../src/engine/core';
import { addDays } from '../src/engine/dates';
import { bestPlaces, brandMonth, counsel, hireAgency, nextStep, road, setBrand, stopAgency } from '../src/engine/chain';
import { adSpent, choose, crewDay, keep, leadersWeek, needs, setCrew, teamByPlace, worth } from '../src/engine/leaders';
import { hireAdvice } from '../src/engine/advice';
import { decide, viewCard } from '../src/engine/cards';
import { addRoom, clashCards, closeSite, dropRoom, openSite } from '../src/engine/sites';
import { applicants, hireBlock, offers } from '../src/engine/staff';
import { joinGroup, newLead, tick } from '../src/engine/sim';
import { importSave } from '../src/engine/save';
import { world } from './helpers';

const team = (w: World, role: Staff['role'], o: Partial<Staff> = {}): Staff => { const s: Staff = { id: w.nextId++, name: `${role} Person`, role, from: w.date, wage: offers(w, role)[1]!, owed: 0, skill: 70, warm: 70, loyal: 60, mood: 70, minutes: 0, about: '', papers: 'full', ...o }; w.staff.push(s); return s; };
/** A registered tutor with money, their own room and some groups in it. */
const big = (groups = 4, seed = 3): World => {
  const w = world({ hasJob: false, savings: 300_000_000 }, seed); w.business.registeredOn = w.date; w.business.space = 'own'; w.business.lease = { monthly: 6_500_000, deposit: 6_500_000, until: addDays(w.date, 182) };
  for (let i = 0; i < groups; i++) {
    const id = 900 + i; w.groups.push({ id, slot: Math.floor(i / 6) % 3, pattern: i % 2 ? 'B' : 'A', part: (['evening', 'afternoon', 'morning'] as const)[Math.floor(i / 2) % 3]!, place: 'room', openedOn: w.date, roomOwed: 0, lessons: 0 });
    for (let k = 0; k < 7; k++) { const s = newLead(w, 'test'); s.status = 'waiting'; s.reliability = 1; joinGroup(w, s, id); s.trust = 80; }
  }
  w.inbox = []; w.scheduled = []; return w;
};
const days = (w: World, n: number) => { for (let i = 0; i < n; i++) { w.inbox = []; tick(w); } return w; };

describe('the marketing director', () => {
  it('asks people once, respects a no, and posts every week', () => {
    const w = big(); team(w, 'marketing'); w.adBudget = 0; for (const s of w.students) s.joinedOn = addDays(w.date, -40);
    const before = w.business.audience; for (let i = 0; i < 20; i++) leadersWeek(w);
    const yes = w.students.filter((s) => s.film === 'yes').length, no = w.students.filter((s) => s.film === 'no'); expect(yes).toBeGreaterThan(5); expect(no.length).toBeGreaterThan(0); expect(w.business.audience).toBeGreaterThan(before + 60);
    for (let i = 0; i < 10; i++) leadersWeek(w); expect(no.every((s) => s.film === 'no')).toBe(true);
  });
  it('stays inside the budget, takes none of your hours and brings no report card', () => {
    const w = big(1); team(w, 'marketing'); w.adBudget = 2_500_000; for (let i = 0; i < 4; i++) leadersWeek(w);
    expect(w.campaigns.length).toBeGreaterThan(0); expect(adSpent(w)).toBeLessThanOrEqual(2_500_000); expect(w.campaigns.every((c) => c.team)).toBe(true); expect(w.commitments).toHaveLength(0);
    for (let i = 0; i < 60; i++) { tick(w); expect(w.inbox.some((c) => c.def === 'adReport')).toBe(false); w.inbox = []; }
  });
  it('spends nothing without a budget, or when the contract forbids it', () => {
    const a = big(1); team(a, 'marketing'); leadersWeek(a); expect(a.campaigns).toHaveLength(0);
    const b = world({ hasJob: true, privateWork: 'noWorkNoAds' }); team(b, 'marketing'); b.adBudget = 5_000_000; const n = b.business.audience; leadersWeek(b); expect(b.campaigns).toHaveLength(0); expect(b.business.audience).toBe(n); expect(hireAdvice(b, 'marketing', 7_000_000).tone).toBe('bad');
  });
});

describe('the HR director', () => {
  it('finds a teacher without asking you, and signs the papers', () => {
    const w = big(); team(w, 'assistant'); team(w, 'hr'); expect(needs(w)[0]!.role).toBe('teacher'); leadersWeek(w);
    for (let i = 0; i < 10; i++) { tick(w); expect(w.inbox.some((c) => ['applicants', 'papers', 'firstDay'].includes(c.def))).toBe(false); w.inbox = []; }
    const t = w.staff.find((s) => s.role === 'teacher'); expect(t?.papers).toBe('full');
  });
  it('asks before a new monthly salary, and a no is respected', () => {
    let w = big(6); for (const s of w.students) s.price = 1_200_000; team(w, 'hr'); team(w, 'teacher'); team(w, 'assistant'); leadersWeek(w); const c = w.inbox.find((x) => x.def === 'hrAsk')!; expect(c.ctx.role).toBe('manager');
    const no = decide(w, c.id, 'no').world; leadersWeek(no); expect(no.inbox.some((x) => x.def === 'hrAsk' && x.ctx.role === 'manager')).toBe(false);
    w = decide(w, c.id, 'yes').world; days(w, 10); expect(managerOf(w)).toBeDefined();
  });
  it('never runs out of names for a big team', () => { const w = big(0); for (let i = 0; i < 29; i++) { applicants(w, 'teacher', 90_000); w.staff.push(w.candidates[0]!); } applicants(w, 'teacher', 90_000); const all = [...w.staff, ...w.candidates].map((s) => s.name); expect(all.every((n) => n?.includes(' '))).toBe(true); expect(new Set(all).size).toBe(all.length); });
  it('chooses better people than chance', () => {
    let got = 0, mean = 0; for (let i = 0; i < 300; i++) { const w = big(0, i), x = team(w, 'hr', { skill: 85 }); applicants(w, 'teacher', 90_000); mean += w.candidates.reduce((n, s) => n + s.skill, 0) / 3; choose(w, x); got += w.staff.find((s) => s.role === 'teacher')!.skill; }
    expect(got / 300).toBeGreaterThan(mean / 300 + 8);
  });
  it('talks to people who want to go, and keeps some of them', () => {
    let stay = 0; for (let i = 0; i < 200; i++) { const w = big(1, i), t = team(w, 'teacher', { mood: 20 }); team(w, 'hr'); expect(keep(w, t, [])).toBe(true); if (w.staff.includes(t)) stay++; }
    expect(stay).toBeGreaterThan(80); expect(stay).toBeLessThan(170); const w = big(1), x = team(w, 'hr'); expect(keep(w, x, [])).toBe(false);
  });
  it('lets the team grow past eight, and gives you hours back', () => {
    const w = big(1); for (let i = 0; i < 8; i++) team(w, 'teacher'); expect(hireBlock(w, 'teacher')).toBeDefined(); expect(hireBlock(w, 'hr')).toBeUndefined(); const before = adminHours(w); team(w, 'hr'); expect(hireBlock(w, 'teacher')).toBeUndefined(); expect(adminHours(w)).toBeLessThan(before);
    for (let i = 0; i < 40; i++) team(w, 'teacher'); expect(hireBlock(w, 'teacher')).toBeUndefined(); expect(hireBlock(w, 'manager')).toBeUndefined();
  });
  it('sends weak people on a course, and leaves good and new ones alone', () => {
    const w = big(1), old = addDays(w.date, -90); team(w, 'hr'); const bad = team(w, 'teacher', { skill: 35, warm: 35, from: old }), fine = team(w, 'teacher', { from: old }), fresh = team(w, 'teacher', { skill: 20, warm: 20 }), c = cash(w);
    leadersWeek(w); expect(bad.skill).toBeGreaterThan(45); expect(fine.skill).toBe(70); expect(fresh.skill).toBe(20); expect(cash(w)).toBe(c - num(w, 'teach.course')); leadersWeek(w); expect(cash(w)).toBe(c - num(w, 'teach.course'));
  });
  const stuck = (role: Staff['role']) => { const w = big(2), old = addDays(w.date, -200); team(w, 'hr', { skill: 90, warm: 90, from: old }); const s = team(w, role, { skill: 10, warm: 10, from: old }); w.seen[`course:${s.id}`] = addDays(w.date, -70); return { w, s }; };
  it('replaces a teacher who stays weak, and no group is left alone', () => {
    const { w, s } = stuck('teacher'); w.groups[0]!.teacher = s.id; leadersWeek(w); const job = w.scheduled.find((x) => x.def === 'applicants' && x.ctx.old === s.id)!; expect(job).toBeDefined(); expect(w.staff).toContain(s);
    days(w, 10); expect(w.staff.some((x) => x.id === s.id)).toBe(false); expect(w.staff.some((x) => x.id === w.groups[0]!.teacher && worth(x) > 10)).toBe(true);
  });
  it('asks you before it replaces a manager or a director, and does nothing if you switch it off', () => {
    const { w, s } = stuck('manager'); leadersWeek(w); const c = w.inbox.find((x) => x.def === 'hrWeak')!; expect(viewCard(w, c).title).toContain(s.name); expect(decide(w, c.id, 'no').world.scheduled.some((x) => x.ctx.old)).toBe(false);
    const yes = days(decide(w, c.id, 'yes').world, 10); expect(yes.staff.filter((x) => x.role === 'manager')).toHaveLength(1); expect(managerOf(yes)!.id).not.toBe(s.id);
    const off = stuck('teacher'); off.w.leave = { swap: false }; leadersWeek(off.w); expect(off.w.scheduled.some((x) => x.ctx.old)).toBe(false);
  });
  it('never runs out of people who apply', () => { const w = big(1); for (let i = 0; i < 500; i++) { applicants(w, 'teacher', 90_000); w.staff.push(w.candidates[0]!); } expect(w.staff.every((s) => s.name)).toBe(true); });
  it('sorts the team by branch, and everybody is in one place', () => {
    let w = big(); const help = team(w, 'assistant'); w = openSite(w, 'own', 'chilanzar').world; const site = w.sites!.at(-1)!.id, hr = team(w, 'hr'), a = team(w, 'manager'), b = team(w, 'manager', { at: site }), lost = team(w, 'manager', { at: 77777 }), t = team(w, 'teacher'), o = team(w, 'teacher'), idle = team(w, 'teacher');
    w.groups[0]!.teacher = t.id; Object.assign(w.groups[1]!, { teacher: t.id, at: site }); Object.assign(w.groups[2]!, { teacher: t.id, at: site }); Object.assign(w.groups[3]!, { teacher: o.id, place: 'online' });
    const l = teamByPlace(w), ids = (id: string) => l.find((c) => c.id === id)!.people.map((x) => x.s.id);
    expect(ids('all')).toEqual([help.id, hr.id]); expect(ids('b0')).toEqual([a.id]); expect(ids(`b${site}`)).toEqual([b.id, t.id]); expect(ids('online')).toEqual([o.id]); expect(ids('none')).toEqual([lost.id, idle.id]);
    expect(l.find((c) => c.id === `b${site}`)!.people[1]!.also).toHaveLength(1); expect(l.flatMap((c) => c.people)).toHaveLength(w.staff.length);
  });
});

describe('a branch manager', () => {
  it('needs your own room, and runs one branch', () => { const w = big(); expect(hireBlock(w, 'manager')).toBeUndefined(); const h = adminHours(w); team(w, 'manager', {}); expect(hireBlock(w, 'manager')).toBeDefined(); expect(adminHours(w)).toBe(h - num(w, 'time.perBranch') + num(w, 'time.perStaff')); const rent = world(); rent.business.registeredOn = rent.date; expect(hireBlock(rent, 'manager')).toMatch(/own room/); });
  it('hires a cleaner and a guard, and not one you let go', () => {
    let w = big(6); team(w, 'manager'); leadersWeek(w); leadersWeek(w); expect(crewCost(w)).toBe(num(w, 'staff.cleanerMonth') + num(w, 'staff.guardMonth')); expect(monthlyPicture(w).wages).toBeGreaterThanOrEqual(crewCost(w));
    w = setCrew(w, 'guard', false); leadersWeek(w); expect(crewCost(w)).toBe(num(w, 'staff.cleanerMonth'));
  });
  it('pays the branch staff for the days they worked', () => { const w = big(6); w.date = '2027-03-01'; w.business.crew = { cleaner: '2027-01-10' }; const c = cash(w); crewDay(w); expect(c - cash(w)).toBe(num(w, 'staff.cleanerMonth')); });
  it('finds a substitute, so no lesson is lost', () => {
    const run = (boss: boolean) => { const w = big(2), t = team(w, 'teacher', { offUntil: addDays(w.date, 12) }); for (const g of openGroups(w)) g.teacher = t.id; w.groups[1]!.closedOn = undefined; if (boss) team(w, 'manager'); w.groups = w.groups.slice(0, 1); w.students = w.students.filter((s) => s.groupId === 900); days(w, 10); return w; };
    expect(run(false).groups[0]!.lessons).toBe(0); const w = run(true); expect(w.groups[0]!.lessons).toBeGreaterThan(2); expect(w.ledger.some((e) => e.note === 'Substitute teacher')).toBe(true);
  });
  it('leaves with a branch you close, unless your first one needs them', () => {
    let w = openSite((() => { const x = big(); team(x, 'assistant'); return x; })(), 'own', 'yunusabad').world; const at = w.sites![0]!.id; team(w, 'manager', { at }); w = closeSite(w, at); expect(managerOf(w)).toBeDefined();
    w = openSite(w, 'own', 'yunusabad').world; const b = w.sites![0]!.id; team(w, 'manager', { at: b }); w = closeSite(w, b); expect(w.staff.filter((s) => s.role === 'manager')).toHaveLength(1);
  });
});

describe('rooms in a branch', () => {
  it('one room holds one group at a time, also when you are teaching then', () => {
    const w = big(1), g = w.groups[0]!, spot = { pattern: g.pattern, part: g.part, slot: 0 }; expect(roomBusy(w, spot)).toBe(true); expect(roomBusy(w, spot, undefined, g.id)).toBe(false); expect(roomBusy(addRoom(w), spot)).toBe(false);
  });
  it('the assistant never puts more groups in a branch than it has rooms', () => {
    const w = big(6); team(w, 'assistant'); for (let i = 0; i < 9; i++) team(w, 'teacher'); for (let i = 0; i < 90; i++) { const s = newLead(w, 't'); Object.assign(s, { status: 'waiting', waitingSince: w.date, onlineOk: true }); }
    for (let i = 0; i < 60; i++) { tick(w); w.inbox = []; expect(clashes(w)).toHaveLength(0); } expect(openGroups(w).length).toBeGreaterThan(8);
  });
  it('asks you when an old career has two groups in one room', () => {
    const w = big(1); w.groups.push({ ...w.groups[0]!, id: 950 }); const s = newLead(w, 't'); s.status = 'waiting'; joinGroup(w, s, 950); w.inbox = []; clashCards(w); const c = w.inbox[0]!; expect(c.def).toBe('clash');
    expect(clashes(decide(w, c.id, 'room').world)).toHaveLength(0); const n = decide(w, c.id, 'online').world; expect(n.groups.find((g) => g.id === 950)!.place).toBe('online'); expect(n.groups[0]!.place).toBe('room');
  });
  it('costs less than a new branch, and can be given back', () => { const w = big(6), a = addRoom(w); expect(a.business.lease!.monthly).toBeLessThan(w.business.lease!.monthly * 2); expect(a.business.rooms).toBe(2); expect(dropRoom(a).business.rooms).toBe(1); });
});

describe('a chain', () => {
  it('shows one next step, and the agency does not send you too early', () => {
    const w = big(1); expect(nextStep(w)!.id).toBe('full'); expect(counsel(w).open).toBeUndefined(); expect(road(world())[0]!.done).toBe(false);
  });
  it('the agency reports, opens where it says, and people there know you already', () => {
    let w = big(36); w.business.rooms = 3; team(w, 'assistant'); team(w, 'manager'); team(w, 'hr'); team(w, 'marketing'); w = setBrand(w, 'Test English'); for (let i = 0; i < 12; i++) { const s = newLead(w, 'test'); s.status = 'waiting'; s.waitingSince = w.date; } w.inbox = [];
    const c = cash(w); w = hireAgency(w).world; expect(cash(w)).toBeLessThan(c); const k = counsel(w); expect(k.open).toBeDefined(); expect(k.open!.d).toBe(bestPlaces(w)[0]!.d);
    w.inbox.push({ id: 5555, def: 'agency', date: w.date, ctx: {}, causes: [] }); const v = viewCard(w, w.inbox[0]!); expect(v.choices[0]!.locked).toBeUndefined(); const n = decide(w, 5555, v.choices[0]!.id).world;
    expect(branches(n)).toHaveLength(2); expect(n.standing[k.open!.d]!).toBeGreaterThan(w.standing[k.open!.d] ?? 50); expect(stopAgency(n).agency).toBeUndefined();
  });
  it('a missing name does not stop the advice, and the report says where to choose one', () => {
    const w = big(36); w.business.rooms = 3; for (const r of ['assistant', 'manager', 'hr', 'marketing'] as const) team(w, r); for (let i = 0; i < 12; i++) { const s = newLead(w, 'test'); s.status = 'waiting'; s.waitingSince = w.date; }
    expect(nextStep(w)!.id).toBe('brand'); expect(counsel(w)).toEqual(counsel(setBrand(w, 'X'))); w.inbox = [{ id: 5555, def: 'agency', date: w.date, ctx: {}, causes: [] }];
    expect(viewCard(w, w.inbox[0]!).choices.find((c) => c.id === 'name')!.go).toBe('growth'); expect(decide(w, 5555, 'name').world.inbox).toHaveLength(0);
  });
  it('the report has a button for what comes first', () => { const w = big(1); w.inbox = [{ id: 5555, def: 'agency', date: w.date, ctx: {}, causes: [] }]; expect(viewCard(w, w.inbox[0]!).choices[0]).toMatchObject({ id: 'first', go: 'people' }); });
  it('the agency says rent a room before you open a branch', () => { const w = big(18); w.adBudget = 0; team(w, 'assistant'); team(w, 'manager'); team(w, 'hr'); team(w, 'marketing'); const n = setBrand(w, 'X'); for (let i = 0; i < 12; i++) newLead(n, 't').status = 'waiting'; expect(counsel(n).room).toBeDefined(); expect(counsel(n).open).toBeUndefined(); });
  it('one name helps only when several places are busy', () => { const w = setBrand(big(2), 'Test'), s = JSON.stringify(w.standing); brandMonth(w); expect(JSON.stringify(w.standing)).toBe(s); });
  it('survives a save file', () => { const w = setBrand(big(2), 'Test'); team(w, 'manager'); expect(importSave(JSON.stringify({ app: 'tutor-simulator-save', world: w })).brand!.name).toBe('Test'); expect(activeStudents(w).length).toBe(14); });
});
