import { describe, expect, it } from 'vitest';
import type { Outcome, Staff, World } from '../src/engine/types';
import { activeStudents, adminHours, cash, membersOf, monthlyPicture, num, openGroups } from '../src/engine/core';
import { arrange } from '../src/engine/arrange';
import { leadersWeek } from '../src/engine/leaders';
import { hireAdvice, teacherNeed } from '../src/engine/advice';
import { addDays } from '../src/engine/dates';
import { decide, viewCard } from '../src/engine/cards';
import { ahead, books, findings } from '../src/engine/finance';
import { doFinding } from '../src/engine/finance-do';
import { nextPros, pros, prosWeek } from '../src/engine/pros';
import { forecast, makeAim, resultsDay } from '../src/engine/results';
import { remedies, setFix, study, studyDay, studyWeek, verdict } from '../src/engine/study';
import { hireBlock, offers } from '../src/engine/staff';
import { addCard, joinGroup, newLead, tick } from '../src/engine/sim';
import { delegate, handOver, monthlyReports } from '../src/engine/team';
import { importSave, exportSave } from '../src/engine/save';
import { world } from './helpers';

const team = (w: World, role: Staff['role'], o: Partial<Staff> = {}): Staff => { const s: Staff = { id: w.nextId++, name: `${role} Person`, role, from: w.date, wage: offers(w, role)[1]!, owed: 0, skill: 70, warm: 70, loyal: 60, mood: 70, minutes: 0, about: '', papers: 'full', ...o }; w.staff.push(s); return s; };
const big = (groups = 4, seed = 3): World => {
  const w = world({ hasJob: false, savings: 300_000_000 }, seed); w.business.registeredOn = w.date; w.business.space = 'own'; w.business.lease = { monthly: 6_500_000, deposit: 6_500_000, until: addDays(w.date, 182) };
  for (let i = 0; i < groups; i++) {
    const id = 900 + i; w.groups.push({ id, slot: Math.floor(i / 6) % 3, pattern: i % 2 ? 'B' : 'A', part: (['evening', 'afternoon', 'morning'] as const)[Math.floor(i / 2) % 3]!, place: 'room', openedOn: w.date, roomOwed: 0, lessons: 0 });
    for (let k = 0; k < 7; k++) { const s = newLead(w, 'test'); s.status = 'waiting'; s.reliability = 1; joinGroup(w, s, id); s.trust = 80; makeAim(w, s); }
  }
  w.inbox = []; w.scheduled = []; return w;
};
/** A test that went wrong for one reason. */
const fail = (w: World, label: string, teacher?: number, met = false) => { const id = w.nextId++, name = `S${id}`; (w.results ??= []).push({ id, sid: 1, name, goal: 'school grades', start: 4, want: 5, got: met ? 5 : 4.4, met, date: w.date, months: 3, teacher } as Outcome); w.log.push({ id: w.nextId++, date: w.date, dept: 'students', title: met ? `${name} reached their goal` : `${name} did not reach their goal`, causes: [{ label, points: -9 }, { label: 'They learn quickly', points: 3 }] } as World['log'][number]); };

describe('after a test', () => {
  const due = (w: World) => { const s = activeStudents(w)[0]!; for (const k of activeStudents(w)) k.aim!.by = addDays(w.date, 200); s.aim!.by = w.date; return s; };
  it('comes to you when nobody can take it', () => { const w = big(1); due(w); resultsDay(w); expect(w.inbox.filter((c) => ['goal', 'missed'].includes(c.def))).toHaveLength(1); });
  it('is the assistant’s work, passed or failed', () => {
    for (const progress of [20, 100]) { const w = big(1), s = due(w), x = team(w, 'assistant'); s.progress = progress; if (progress === 100) s.aim!.extra = 1; resultsDay(w); expect(w.inbox).toHaveLength(0); expect(w.handled!.some((h) => h.k === (progress === 100 ? 'goal' : 'missed'))).toBe(true); expect(x.minutes).toBeGreaterThan(0); expect(s.status === 'left' || s.aim!.by > w.date).toBe(true); }
  });
  it('progress reports leave hours for what matters', () => { const w = big(18); const x = team(w, 'assistant', { hours: 10 }); for (const s of w.students) s.joinedOn = addDays(w.date, -40); monthlyReports(w); expect(x.minutes).toBeLessThanOrEqual(310); });
  it('takes over cards that were already on your table', () => { const w = big(1), s = due(w); resultsDay(w); expect(w.inbox).toHaveLength(1); expect(handOver(w)).toBe(w); team(w, 'assistant'); const b = handOver(w); expect(b.inbox).toHaveLength(0); expect(w.inbox).toHaveLength(1); expect(b.students.find((k) => k.id === s.id)!.status === 'left' || b.students.find((k) => k.id === s.id)!.aim!.by > w.date).toBe(true); });
  it('asks for a second assistant when the first works overtime', () => { const w = big(8), x = team(w, 'assistant', { from: addDays(w.date, -60) }); x.minutes = 9999; delegate(w, 'late', { sid: activeStudents(w)[0]!.id, eid: 1 }, []); expect(pros(w).find((p) => p.id === 'assistant')!.state).toBe('now'); expect(hireAdvice(w, 'assistant', 3_000_000, 20).tone).toBe('good'); });
  it('stays yours if you say so', () => { const w = big(1); due(w); team(w, 'assistant'); w.leave = { goal: false }; resultsDay(w); expect(w.inbox).toHaveLength(1); });
});

describe('the head of teaching', () => {
  it('names the biggest reason and the weak teacher', () => {
    const w = big(1), t = team(w, 'teacher', { name: 'Kamila Usmanova', skill: 45 }), u = team(w, 'teacher', { name: 'Denis Volkov', skill: 80 });
    for (let i = 0; i < 6; i++) { fail(w, 'Kamila’s lessons, worth about 52 out of 100', t.id); fail(w, 'x', u.id, true); } fail(w, 'A bad day', u.id);
    const st = study(w); expect(st.failed).toBe(7); expect(st.why[0]).toEqual({ id: 'teacher', n: 6 }); expect(st.people.find((p) => p.id === t.id)!.weak).toBe(true); expect(st.people.find((p) => p.id === u.id)!.weak).toBe(false);
    expect(verdict(st)).toContain('Kamila'); expect(remedies(w, st)[0]!.id).toBe(`course:${t.id}`);
  });
  it('offers fixes that answer the reason, and a card to pick from', () => {
    const w = big(1); team(w, 'head'); team(w, 'assistant'); for (let i = 0; i < 5; i++) fail(w, 'Came to 20 of 50 lessons'); expect(remedies(w)[0]!.id).toBe('calls');
    w.date = '2027-02-10'; studyDay(w); const c = w.inbox.find((x) => x.def === 'weak')!; expect(viewCard(w, c).choices[0]!.id).toBe('calls'); expect(decide(w, c.id, 'calls').world.fixes!.calls).toBe(w.date);
  });
  it('a course costs money and makes the teacher better, once in a while', () => { const w = big(1), t = team(w, 'teacher', { skill: 40 }), b = setFix(w, `course:${t.id}`).world; expect(cash(w) - cash(b)).toBe(num(w, 'teach.course')); expect(b.staff[0]!.skill).toBeGreaterThan(50); expect(remedies(b).some((r) => r.id === `course:${t.id}`)).toBe(false); });
  it('an extra class costs money and only runs with a head', () => {
    const w = big(3); for (const s of activeStudents(w)) { s.aim!.n = 30; s.aim!.sum = 30 * 55; } const a = setFix(w, 'extra').world; expect(monthlyPicture(a).wages).toBe(monthlyPicture(w).wages);
    team(a, 'head', { wage: 0 }); expect(monthlyPicture(a).wages).toBeGreaterThan(0); const before = cash(a); studyWeek(a); expect(cash(a)).toBeLessThan(before);
    const s = activeStudents(a)[0]!; expect(forecast(a, s, true)).toBeGreaterThan(forecast(a, s));
  });
  it('really helps: more students pass with the fixes on', () => {
    const run = (fix: boolean) => { let met = 0, all = 0; for (let seed = 1; seed <= 8; seed++) { const w = big(4, seed); w.plan.prep = 20; const t = team(w, 'teacher', { skill: 55 }); team(w, 'assistant'); team(w, 'head', { skill: fix ? 70 : 0 }); for (const g of openGroups(w)) g.teacher = t.id; if (fix) w.fixes = { extra: w.date, mock: w.date, calls: w.date, dates: w.date }; for (let i = 0; i < 240; i++) { w.inbox = []; tick(w); } met += (w.results ?? []).filter((o) => o.met).length; all += (w.results ?? []).length; } return met / all; };
    const a = run(false), b = run(true); expect(b).toBeGreaterThan(a + 0.08);
  }, 20_000);
});

describe('the finance manager', () => {
  it('does the papers, so you need no accountant', () => { const w = big(2); const h = adminHours(w); const b = structuredClone(w); team(b, 'finance'); expect(adminHours(b)).toBeLessThan(h + num(w, 'time.perStaff')); b.law.files = 'accountant'; expect(monthlyPicture(b).office).toBe(monthlyPicture(w).office); });
  it('finds a losing group and an old price, and can act', () => {
    const w = big(2); team(w, 'finance', { skill: 95 }); w.business.price = 1_000_000; for (const s of activeStudents(w)) s.price = 700_000;
    expect(books(w).some((f) => f.id === 'old')).toBe(true); const b = doFinding(w, 'old').world; expect(membersOf(b, 900)[0]!.price).toBe(770_000);
    const c = structuredClone(w); c.groups[0]!.teacher = team(c, 'teacher', { wage: 900_000 }).id; expect(findings(c).some((f) => f.id === 'losing')).toBe(true);
  });
  it('never offers something that does nothing', () => { const w = big(4); w.loan = 5_000_000; w.business.price = 500_000; w.adBudget = 1_000_000; for (const f of findings(w).filter((x) => x.act)) expect(JSON.stringify(doFinding(w, f.id).world)).not.toBe(JSON.stringify(w)); });
  it('a weak one sees less', () => { const w = big(4); w.business.price = 500_000; w.loan = 5_000_000; for (const s of w.students) s.price = 300_000; const x = team(w, 'finance', { skill: 10 }), few = books(w).length; x.skill = 95; expect(books(w).length).toBeGreaterThan(few); });
  it('is only a good idea when there is enough to find', () => { const w = big(12); w.business.price = 700_000; for (const s of w.students) s.price = 700_000; const a = hireAdvice(w, 'finance', 10_000_000); expect(a.tone).not.toBe('good'); w.business.price = 1_600_000; for (const s of w.students) s.price = 1_300_000; expect(hireAdvice(w, 'finance', 10_000_000).tone).toBe('good'); });
  it('splits a payment a reminder did not bring', () => { const w = big(1), s = activeStudents(w)[0]!; w.ledger.push({ id: 7777, date: w.date, dueOn: w.date, amount: 700_000, category: 'fees', note: 'x', studentId: s.id } as World['ledger'][number]); expect(delegate(w, 'late', { sid: s.id, eid: 7777, me: 1 }, [])).toBe(false); team(w, 'assistant'); expect(delegate(w, 'late', { sid: s.id, eid: 7777, me: 1 }, [])).toBe(true); expect(w.ledger.filter((e) => e.studentId === s.id && !e.paidOn && e.amount === 350_000)).toHaveLength(1); });
  it('tells you in the monthly review', () => { const w = big(2); w.business.price = 500_000; team(w, 'finance', { skill: 95 }); const c = addCard(w, 'month', { from: '2027-01-01', to: '2027-01-31' }), v = viewCard(w, c); expect(v.choices.length).toBeGreaterThan(1); for (const k of v.choices) decide(w, c.id, k.id); expect(ahead(w, 6)).not.toBe(cash(w)); });
});

describe('people wait and your week is full', () => {
  /** Your evenings and hours are gone, and five people want an evening. */
  const full = (teachers: number) => { const w = big(9); w.plan.outreach = 30; w.business.rooms = 3; team(w, 'assistant'); for (let i = 0; i < teachers; i++) { const t = team(w, 'teacher', { name: `Teacher${i} Person` }); for (const g of w.groups.slice(i * 5, i * 5 + 5)) g.teacher = t.id; }
    for (let i = 0; i < 5; i++) { const s = newLead(w, 'test'); Object.assign(s, { status: 'waiting', waitingSince: addDays(w.date, -5), part: 'evening', level: 2, onlineOk: true, price: 700_000, movedAsk: w.date }); } return w; };
  it('no card once you have teachers: HR finds one more by itself', () => {
    const w = full(1); expect(teacherNeed(w)).toContain('nobody has time'); arrange(w); expect(w.inbox.some((c) => c.def === 'queue')).toBe(false);
    team(w, 'hr'); leadersWeek(w); expect(w.scheduled.some((x) => x.def === 'applicants' && x.ctx.role === 'teacher')).toBe(true); expect(w.inbox).toHaveLength(0);
  });
  it('without HR the game suggests a teacher', () => { const w = full(1); w.seen['pro:accountant'] = w.date; w.seen['pro:assistant'] = w.date; prosWeek(w); expect(w.inbox[0]!.ctx.pro).toBe('teacher'); expect(viewCard(w, w.inbox[0]!).choices[0]!.best).toBeTruthy(); });
  it('a teacher with free time gets the new group, without asking you', () => { const w = full(1); w.groups = w.groups.map((g) => ({ ...g, part: g.part === 'evening' ? 'morning' as const : g.part, slot: g.id - 900 })); const t = team(w, 'teacher', { name: 'Free Person', skill: 90 }); for (const s of w.students) { delete s.movedAsk; s.trust = 90; } arrange(w); expect(openGroups(w).some((g) => g.teacher === t.id && g.part === 'evening')).toBe(true); expect(w.inbox).toHaveLength(0); });
});

describe('who you need next', () => {
  it('a new tutor needs nobody yet, a busy one does', () => { expect(pros(world()).some((p) => p.state === 'now')).toBe(false); const l = nextPros(big(8)); expect(l[0]!.state).toBe('now'); expect(l.every((p) => p.near >= 0 && p.near <= 1 && p.note)).toBe(true); });
  it('suggests one at a time, and respects a no', () => {
    let w = big(8); prosWeek(w); const c = w.inbox.find((x) => x.def === 'pro')!; expect(c).toBeTruthy(); prosWeek(w); expect(w.inbox.filter((x) => x.def === 'pro')).toHaveLength(1);
    w = decide(w, c.id, 'no').world; prosWeek(w); expect(w.inbox).toHaveLength(0); w.date = addDays(w.date, 20); prosWeek(w); expect(w.inbox.every((x) => x.ctx.pro !== c.ctx.pro)).toBe(true);
  });
  it('a yes really starts it', () => { for (const pro of ['accountant', 'agency', 'assistant', 'marketing', 'finance'] as const) { const w = big(12), c = addCard(w, 'pro', { pro, why: 'x' }), b = decide(w, c.id, 'yes').world; expect(pro === 'accountant' ? b.law.files === 'accountant' : pro === 'agency' ? !!b.agency : b.scheduled.some((x) => x.def === 'applicants' && x.ctx.role === pro), pro).toBe(true); } });
  it('one finance manager and one head of teaching', () => { const w = big(2); team(w, 'finance'); team(w, 'head'); expect(hireBlock(w, 'finance')).toBeTruthy(); expect(hireBlock(w, 'head')).toBeTruthy(); });
  it('survives a save', () => { let w = big(2); team(w, 'head'); w = setFix(w, 'dates').world; expect(importSave(exportSave(w)).fixes).toEqual(w.fixes); });
});
