import { describe, expect, it } from 'vitest';
import { activeStudents, branches, clone, cash, siteOf } from '../src/engine/core';
import { decide, setAssumption, viewCard } from '../src/engine/cards';
import { addDays } from '../src/engine/dates';
import { migrate } from '../src/engine/save';
import { hoursOf, busyOf, taskRoom, weekOf, clients, cold, focusOf, limitOf, lonely, moveRep, refer, repFor, repMods, repNeed, repPlace, reps, repsAt, salesView, salesWeek, setFocus, strain, suits, wantsTeacher } from '../src/engine/sales';
import { needs } from '../src/engine/leaders';
import { closeSite } from '../src/engine/sites';
import { newLead, tick } from '../src/engine/sim';
import type { Staff, World } from '../src/engine/types';
import { rich } from './late';

const run = (w0: World, n: number) => { let w = w0; for (let i = 0; i < n; i++) { while (w.inbox.length) { const c = w.inbox[0]!, l = viewCard(w, c).choices.filter((x) => !x.locked && x.id !== 'back'); w = decide(w, c.id, (l.find((x) => x.best !== undefined) ?? l[0]!).id).world; } w = clone(w); tick(w); } return w; };
const head = (w: World) => w.staff.find((s) => s.role === 'sales')!;
const without = (w: World, ...x: Staff['role'][]) => { w.staff = w.staff.filter((s) => !x.includes(s.role)); return w; };

describe('the sales department', () => {
  it('gives every student one account rep in their own branch', () => {
    const w = rich(); salesWeek(w); const all = activeStudents(w); expect(all.length).toBeGreaterThan(50);
    for (const s of all) { const g = w.groups.find((x) => x.id === s.groupId)!, r = reps(w).find((x) => x.id === s.rep)!; expect(r).toBeDefined(); if (g.place === 'room') expect(repPlace(w, r)).toBe(g.at); }
    expect(reps(w).reduce((n, r) => n + clients(w, r.id).length, 0)).toBe(w.students.filter((s) => s.status !== 'left').length);
  });
  it('the head of sales sets the limit from the person, and without one your own rule counts', () => {
    const w = rich(), [a, b] = reps(w) as [Staff, Staff]; head(w).skill = 95; Object.assign(a, { warm: 95, skill: 90 }); Object.assign(b, { warm: 20, skill: 25 });
    expect(limitOf(w, a)).toBeGreaterThan(limitOf(w, b)); const x = setAssumption(without(w, 'sales'), 'sales.load', 40); expect(reps(x).map((r) => limitOf(x, r))).toEqual(reps(x).map(() => 40));
  });
  it('too many students make people tired and worse at the work', () => {
    const w = rich(), r = reps(w)[0]!, s = activeStudents(w).find((x) => x.rep === r.id) ?? activeStudents(w)[0]!; salesWeek(w); w.overrides = { ...w.overrides, 'sales.load': 10 };
    expect(strain(w, r)).toBeGreaterThan(1); expect(repMods(w, r, s).some((m) => m.add < 0 && /too many/.test(m.label))).toBe(true); expect(repNeed(w)?.full).toBe(true);
  });
  it('every branch needs one: somebody moves there, or the head of sales hires', () => {
    let w = rich(3); const at = branches(w).find((x) => x)!; w.staff = w.staff.filter((s) => !(s.role === 'assistant' && s.at === at)); expect(lonely(w)).toEqual([at]); expect(repNeed(w)).toMatchObject({ at }); expect(needs(w).some((n) => n.role === 'assistant' && n.at === at)).toBe(true);
    w = run(w, 30); expect(repsAt(w, at).length).toBeGreaterThan(0);
  });
  it('without a head or an HR director nobody is hired for you, but you can move people', () => {
    let w = without(rich(3), 'sales', 'hr'); const at = branches(w).find((x) => x)!; w.staff = w.staff.filter((s) => !(s.role === 'assistant' && s.at === at)); const n = reps(w).length; salesWeek(w); expect(lonely(w)).toEqual([at]); expect(w.scheduled.some((x) => x.def === 'applicants')).toBe(false);
    w = moveRep(w, reps(w)[0]!.id, at); expect(repsAt(w, at)).toHaveLength(1); expect(reps(w)).toHaveLength(n);
  });
  it('people in a closed branch come back to the first one', () => { const w = rich(), at = branches(w).find((x) => x)!; const x = closeSite(w, at); expect(reps(x).every((r) => r.at !== at)).toBe(true); });
});

describe('what account reps do', () => {
  it('win back some people who went cold, and call nobody more than twice', () => {
    const w = rich(2); for (let i = 0; i < 40; i++) Object.assign(newLead(w, 'x'), { status: 'left', askedOn: addDays(w.date, -40) }); expect(cold(w)).toHaveLength(40);
    const old = w.students.filter((s) => s.status === 'left'), before = JSON.stringify(old); for (let i = 0; i < 40; i++) salesWeek(w);
    const back = w.students.filter((s) => s.called && s.status !== 'left').length; expect(back).toBeGreaterThan(0); expect(back).toBeLessThan(25); expect(Math.max(...w.students.map((s) => s.called ?? 0))).toBeLessThanOrEqual(2);
    expect(JSON.stringify(old)).toBe(before); // shared with older copies, so never changed in place
  });
  it('find another teacher for somebody who does not like theirs', () => {
    let yes = 0, asked = 0; for (let k = 1; k < 9; k++) { const w = rich(k); for (const s of activeStudents(w).slice(0, 15)) { const was = w.groups.find((g) => g.id === s.groupId)!.teacher!; s.dislikes = was; s.onlineOk = true; const x = w.staff.find((t) => t.id === was)!, before = suits(s, x); w.groups.forEach((g) => { const m = activeStudents(w).filter((q) => q.groupId === g.id); if (m.length > 5 && g.id !== s.groupId) m[0]!.status = 'left'; }); const r = refer(w, repFor(w, s)!, s); if (r === undefined) continue; asked++; if (!r) continue; yes++; const now = w.staff.find((t) => t.id === w.groups.find((g) => g.id === s.groupId)!.teacher); expect(now?.id).not.toBe(was); if (now) expect(suits(s, now)).toBeGreaterThan(before); expect(wantsTeacher(w, s)).toBe(false); } }
    expect(asked).toBeGreaterThan(5); expect(yes).toBeGreaterThan(asked * 0.4);
  });
  it('send somebody to a branch closer to home', () => {
    let yes = 0; for (let k = 1; k < 12; k++) { const w = rich(k), far = branches(w).at(-1), s = activeStudents(w).find((x) => w.groups.find((g) => g.id === x.groupId)!.at === undefined)!; s.district = siteOf(w, far).base; for (const q of activeStudents(w)) if (w.groups.find((g) => g.id === q.groupId)!.at === far) { q.level = s.level; } for (const g of w.groups.filter((x) => x.at === far)) activeStudents(w).find((q) => q.groupId === g.id)!.status = 'left'; if (refer(w, repFor(w, s)!, s)) { yes++; expect(w.groups.find((g) => g.id === s.groupId)!.at).toBe(far); } }
    expect(yes).toBeGreaterThan(2);
  });
  it('are busy: a full list takes most of the week, and free hours go into finding people', () => {
    let w = rich(1); w = run(w, 40); for (const r of reps(w)) { expect(r.week).toBeDefined(); expect(busyOf(w, r)).toBeGreaterThan(0.75); expect(weekOf(w, r).care).toBeGreaterThan(0); }
    const l = [...reps(w)].sort((a, b) => strain(w, b) - strain(w, a)), a = l[0]!, b = l.at(-1)!; expect(weekOf(w, a).care).toBeGreaterThan(weekOf(w, b).care); expect(taskRoom(w, a)).toBeLessThan(taskRoom(w, b));
    const keep = setFocus(clone(w), 'keep'); salesWeek(keep); expect(reps(keep).reduce((n, r) => n + r.week!.find, 0)).toBeLessThan(reps(w).reduce((n, r) => n + r.week!.find, 0));
  }, 20_000);
  it('an old game goes from part-time to full-time once, for twice the pay', () => {
    const w = rich(1), [a, b, c] = reps(w) as [Staff, Staff, Staff]; delete w.fullTime; b.hours = 10; const was = [a.wage, b.wage, c.wage], x = migrate(w), r = reps(x);
    expect(r.map((s) => s.wage)).toEqual([was[0]! * 2, was[1], was[2]! * 2]); expect(r[1]!.hours).toBe(10); expect(x.log.at(-1)!.title).toContain('full-time'); expect(migrate(x)).toBe(x); expect(x.rng).toBe(w.rng); expect(hoursOf(x, r[0]!)).toBe(2400);
    const own = rich(1); delete own.fullTime; own.overrides = { 'staff.assistantMonth': 4_000_000 }; const pay = reps(own).map((s) => s.wage); expect(reps(migrate(own)).map((s) => s.wage)).toEqual(pay);
  });
  it('you choose what they spend time on, and can switch referrals off', () => {
    const w = rich(), s = activeStudents(w)[0]!, r = repFor(w, s)!, sum = (x: World) => repMods(x, r, s).reduce((n, m) => n + m.add, 0); expect(focusOf(w)).toBe('both'); expect(sum(setFocus(w, 'keep'))).toBeGreaterThan(sum(w)); expect(sum(setFocus(w, 'find'))).toBeLessThan(sum(w));
    w.leave = { refer: false }; for (const q of activeStudents(w)) q.dislikes = w.groups.find((g) => g.id === q.groupId)!.teacher; salesWeek(w); expect((w.handled ?? []).some((h) => h.k === 'newTeacher')).toBe(false);
  });
  it('an old game without any of this keeps working', () => {
    let w = without(rich(4), 'sales'); for (const r of reps(w)) delete r.at; for (const s of w.students) delete s.rep; w = run(w, 45); expect(lonely(w)).toEqual([]); expect(salesView(w).people.length).toBeGreaterThanOrEqual(3); expect(Number.isFinite(cash(w))).toBe(true);
  }, 20_000);
});
