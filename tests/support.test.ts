import { describe, expect, it } from 'vitest';
import { addDays, daysBetween } from '../src/engine/dates';
import { activeStudents, behind, num, openGroups, ROLES } from '../src/engine/core';
import { hireAdvice } from '../src/engine/advice';
import { decide, setLeave, viewCard } from '../src/engine/cards';
import { RESULT_CARDS, forecast, makeAim, onTrack } from '../src/engine/results';
import { nextPros } from '../src/engine/pros';
import { applicants, goodbye, lookFor, offers } from '../src/engine/staff';
import { exportSave, importSave } from '../src/engine/save';
import { joinGroup, newCard, newLead, nextDay } from '../src/engine/sim';
import { endSupport, helpedBy, promote, readyOn, riseBlock, refer, supportFree, supportPlaces, unhelped } from '../src/engine/support';
import type { Staff, World } from '../src/engine/types';
import { world } from './helpers';

const team = (w: World, role: Staff['role'], o: Partial<Staff> = {}): Staff => { const s: Staff = { id: w.nextId++, name: `${role} Person`, role, from: w.date, wage: offers(w, role)[1]!, owed: 0, skill: 70, warm: 70, loyal: 60, mood: 70, minutes: 0, about: '', papers: 'full', ...o }; w.staff.push(s); return s; };
const school = (groups = 2, late = true): World => {
  const w = world({ hasJob: false, savings: 300_000_000 }, 5); w.business.registeredOn = w.date;
  for (let i = 0; i < groups; i++) {
    w.groups.push({ id: 900 + i, slot: 0, pattern: i % 2 ? 'B' : 'A', part: i < 2 ? 'evening' : 'afternoon', place: 'online', openedOn: w.date, roomOwed: 0, lessons: 0 });
    for (let k = 0; k < 5; k++) { const s = newLead(w, 'test'); s.status = 'waiting'; s.reliability = 1; joinGroup(w, s, 900 + i); s.trust = 80; s.satisfaction = 80; makeAim(w, s); s.aim!.by = addDays(w.date, 120); if (late) s.aim!.want = forecast(w, s) + 0.15; }
  }
  w.inbox = []; w.scheduled = []; return w;
};
const play = (w0: World, days: number) => { let w = w0; for (let i = 0; i < days; i++) { w = nextDay(w); w.inbox = []; } return w; };

describe('a support teacher', () => {
  it('is hired like everybody else, and paid by the month', () => {
    const w = school(); expect(lookFor(w, 'support', offers(w, 'support')[1]!).scheduled[0]!.ctx.role).toBe('support');
    applicants(w, 'support', offers(w, 'support')[1]!); expect(w.candidates).toHaveLength(3); expect(ROLES.support.pay).toBe('staff.supportMonth');
  });
  it('makes sense once several students are behind', () => {
    const late = school(), fine = school(2, false); for (const s of fine.students) s.aim!.want = s.aim!.start + 0.2;
    expect(behind(late)).toBe(10); expect(hireAdvice(fine, 'support', 4_500_000).key).toMatch(/behind/); expect(hireAdvice(late, 'support', 100_000).tone).not.toBe('bad');
    team(late, 'support'); expect(hireAdvice(late, 'support', 100_000).word).toBe('Not yet');
  });
  it('takes the students you send, up to the limit', () => {
    let w = school(4); const x = team(w, 'support'); expect(unhelped(w)).toHaveLength(20);
    w = refer(w, unhelped(w).map((s) => s.id)); expect(helpedBy(w, x.id)).toHaveLength(num(w, 'support.most')); expect(supportFree(w)).toBeUndefined();
    w = endSupport(w, helpedBy(w, x.id)[0]!.id); expect(supportPlaces(w)).toBe(1);
  });
  it('does nothing when there is nobody to send them to', () => { const w = school(), n = refer(w, [w.students[0]!.id]); expect(n.students[0]!.support).toBeUndefined(); });
  it('lifts the forecast, and what people really learn', () => {
    const run = (help: boolean) => { let w = school(1); team(w, 'support'); if (help) { const s = w.students[0]!, was = forecast(w, s); w = refer(w, w.students.map((x) => x.id)); expect(forecast(w, w.students[0]!)).toBeGreaterThan(was + 0.05); } w = play(w, 28); return w.students.reduce((n, s) => n + s.progress, 0); };
    expect(run(true)).toBeGreaterThan(run(false));
  });
  it('gives the place to somebody else when a student has caught up', () => {
    let w = school(1); team(w, 'support'); w = refer(w, [w.students[0]!.id]); w.students[0]!.aim!.want = w.students[0]!.aim!.start + 0.2; w.students[0]!.progress = 90;
    w = play(w, 8); expect(w.students[0]!.support).toBeUndefined(); expect(w.log.some((l) => l.title.endsWith('caught up'))).toBe(true);
  });
  it('is one of the answers a month before the test', () => {
    const w = school(), s = w.students[0]!, c = newCard(w, 'soon', { sid: s.id }, []); w.inbox = [c];
    expect(viewCard(w, c).choices.some((x) => x.id === 'support')).toBe(false);
    const x = team(w, 'support'); expect(RESULT_CARDS.soon!.view(w, c).choices[0]!.id).toBe('support');
    expect(decide(w, c.id, 'support').world.students[0]!.support).toBe(x.id);
  });
  it('the head of teaching sends people too, unless you keep that', () => {
    const run = (may: boolean) => { let w = school(1); const x = team(w, 'support'); team(w, 'head'); w = setLeave(w, { support: may }); return helpedBy(play(w, 8), x.id).length; };
    expect(run(true)).toBeGreaterThan(0); expect(run(false)).toBe(0);
  });
  it('their students are free again when they leave', () => { let w = school(1); const x = team(w, 'support'); w = refer(w, w.students.map((s) => s.id)); goodbye(w, w.staff.find((s) => s.id === x.id)!, 'gone'); expect(w.students.every((s) => !s.support)).toBe(true); });
  it('is there after a save', () => { let w = school(1); team(w, 'support'); w = refer(w, w.students.map((s) => s.id)); expect(importSave(exportSave(w)).students.map((s) => s.support)).toEqual(w.students.map((s) => s.support)); });
});

describe('standing in for a teacher', () => {
  const lessons = (o: { help: boolean; who: 'ill' | 'gone' | 'me'; may?: boolean }) => {
    let w = school(1), id: number | undefined; if (o.help) id = team(w, 'support').id;
    if (o.who === 'me') w.me.offUntil = addDays(w.date, 30); else openGroups(w)[0]!.teacher = o.who === 'gone' ? -1 : team(w, 'teacher', { offUntil: addDays(w.date, 30) }).id;
    if (o.may === false) w = setLeave(w, { stand: false }); w = play(w, 14); return { n: w.groups[0]!.lessons, w, id };
  };
  it('a lesson is not lost when a teacher is ill, has left, or is you', () => { for (const who of ['ill', 'gone', 'me'] as const) { expect(lessons({ help: false, who }).n, who).toBe(0); expect(lessons({ help: true, who }).n, who).toBeGreaterThan(3); } });
  it('costs nothing extra and is written down once', () => { const { w } = lessons({ help: true, who: 'ill' }); expect(w.ledger.some((e) => e.note === 'Substitute teacher')).toBe(false); expect(w.log.filter((l) => l.title.includes('stands in'))).toHaveLength(1); expect(w.handled!.some((h) => h.k === 'stand')).toBe(true); });
  it('not if you say no', () => expect(lessons({ help: true, who: 'ill', may: false }).n).toBe(0));
  it('one person teaches one group at a time', () => {
    const w = school(2); w.groups[1]!.pattern = 'A'; for (const g of w.groups) g.teacher = -1; team(w, 'support');
    const n = play(w, 7).groups.map((g) => g.lessons).sort(); expect(n[0]).toBe(0); expect(n[1]).toBeGreaterThan(1);
  });
  it('leaves less time for those who are behind', () => {
    const run = (away: boolean) => { let w = school(1); const x = team(w, 'support', { minutes: away ? 29 * 60 : 0 }); w = refer(w, [w.students[0]!.id]); const s = w.students[0]!; s.missed = 0; w.groups[0]!.pattern = 'A'; void x; for (const g of w.groups) g.closedOn = w.date; return play(w, 7).students[0]!.progress; };
    expect(run(true)).toBeLessThan(run(false));
  });
  it('still on track counts', () => { const w = school(1); expect(activeStudents(w).every((s) => !onTrack(w, s))).toBe(true); });
});

describe('from support teacher to teacher', () => {
  const ago = (w: World, months: number) => addDays(w.date, -Math.round(months * 30.4) - 1);
  it('strong people are ready sooner', () => {
    const w = school(1), a = team(w, 'support', { skill: 85 }), b = team(w, 'support', { skill: 30 });
    expect(daysBetween(a.from, readyOn(w, a))).toBe(182); expect(daysBetween(b.from, readyOn(w, b))).toBe(426); expect(riseBlock(w, a)).toMatch(/months/); expect(promote(w, a.id).world).toBe(w);
  });
  it('changes the job, the pay and who helps their students', () => {
    let w = school(1); const x = team(w, 'support', { from: ago(w, 12), skill: 80 }); w = refer(w, w.students.map((s) => s.id));
    const n = promote(w, x.id).world, y = n.staff.find((s) => s.id === x.id)!;
    expect(y.role).toBe('teacher'); expect(y.wage).toBeLessThan(500_000); expect(y.owed).toBeGreaterThan(0); expect(y.owed).toBeLessThan(x.wage); expect(n.students.some((s) => s.support)).toBe(false); expect(n.inbox[0]!.def).toBe('firstDay'); expect(w.staff[0]!.role).toBe('support');
  });
  it('a second support teacher takes their students over', () => { let w = school(1); const x = team(w, 'support', { from: ago(w, 12), skill: 80 }); w = refer(w, w.students.map((s) => s.id)); const y = team(w, 'support'); expect(helpedBy(promote(w, x.id).world, y.id)).toHaveLength(5); });
  it('they ask you themselves, and waiting costs goodwill', () => {
    let w = school(1); const x = team(w, 'support', { from: ago(w, 12), skill: 80 }); for (let i = 0; i < 8 && !w.inbox.some((c) => c.def === 'rise'); i++) { w.inbox = []; w = nextDay(w); }
    const c = w.inbox.find((k) => k.def === 'rise')!; expect(viewCard(w, c).choices).toHaveLength(2);
    const no = decide(w, c.id, 'no').world, mood = (q: World) => q.staff.find((s) => s.id === x.id)!.mood; expect(mood(no)).toBeLessThan(mood(w));
    let later = no; for (let i = 0; i < 30; i++) { later = nextDay(later); expect(later.inbox.some((k) => k.def === 'rise')).toBe(false); later.inbox = []; }
    expect(decide(w, c.id, 'yes').world.staff.find((s) => s.id === x.id)!.role).toBe('teacher');
  });
});

describe('teachers send their own students', () => {
  const run = (o: { teacher?: boolean; may?: boolean; ill?: boolean }) => {
    let w = school(1); const x = team(w, 'support'); if (o.teacher) w.groups[0]!.teacher = team(w, 'teacher', o.ill ? { offUntil: addDays(w.date, 30) } : {}).id;
    if (o.may === false) w = setLeave(w, { support: false }); w = play(w, 8); return { w, n: helpedBy(w, x.id).length };
  };
  it('a hired teacher does it, and it is written down', () => { const { w, n } = run({ teacher: true }); expect(n).toBeGreaterThan(0); expect(w.log.some((l) => l.detail?.startsWith('teacher arranged'))).toBe(true); });
  it('not for your own groups, not when they are ill, not when you said no', () => { expect(run({}).n).toBe(0); expect(run({ teacher: true, ill: true }).n).toBe(0); expect(run({ teacher: true, may: false }).n).toBe(0); });
  it('those who can still make it go first', () => {
    const w = school(1), t = team(w, 'teacher'); w.groups[0]!.teacher = t.id; w.overrides = { ...w.overrides, 'support.most': 1 }; const x = team(w, 'support');
    for (const s of w.students) { s.aim!.want = forecast(w, s) + 3; s.aim!.by = addDays(w.date, 60); } const s = w.students[4]!; s.aim!.by = addDays(w.date, 120); s.aim!.want = forecast(w, s) + 0.15;
    expect(helpedBy(play(w, 8), x.id).map((k) => k.id)).toEqual([s.id]);
  });
  it('you hear it when one support teacher is not enough', () => {
    let w = school(5); team(w, 'support'); const note = (q: World) => nextPros(q).find((p) => p.id === 'support'); expect(note(w)).toBeUndefined();
    w = refer(w, w.students.map((s) => s.id)); expect(unhelped(w)).toHaveLength(10); expect(note(w)).toBeTruthy();
  });
});
