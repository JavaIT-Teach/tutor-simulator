import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Staff, Student, World } from '../src/engine/types';
import { TEAM_EVENTS } from '../src/data/events5';
import people from '../src/data/people.json';
import { activeStudents, addToFactor, adminHours, cash, onTask, openGroups, owe, slotsIn, week } from '../src/engine/core';
import { addCard, joinGroup, newLead, nextDay, runToNext, tick } from '../src/engine/sim';
import { delegate } from '../src/engine/team';
import { teamMonthly } from '../src/engine/advice';
import { applicants, assign, letGo, lookFor, offers } from '../src/engine/staff';
import { askMove, openGroup, placesFor, recommended, suggested } from '../src/engine/places';
import { importSave } from '../src/engine/save';
import { decide, setLeave, viewCard } from '../src/engine/cards';
import { world } from './helpers';

const free = (seed = 1): World => { const w = world({ hasJob: false, savings: 90_000_000 }, seed); w.business.registeredOn = w.date; return w; };
const staff = (w: World, role: Staff['role'], o: Partial<Staff> = {}): Staff => { const s: Staff = { id: w.nextId++, name: 'Test Person', role, from: w.date, wage: role === 'teacher' ? 90_000 : 3_000_000, owed: 0, skill: 60, warm: 60, loyal: 60, mood: 65, minutes: 0, about: 'x', ...o }; w.staff.push(s); return s; };
const person = (w: World, o: Partial<Student> = {}) => { const s = newLead(w, 'test'); Object.assign(s, { trust: 50, budget: 800_000, adult: false, level: 2, part: 'evening', goal: 'an IELTS exam', onlineOk: true, district: 'mirzo', reliability: 1, parent: { name: 'Lola', relation: 'mother' }, ...o }); s.mind = { ...s.mind, priority: 'care', quick: false, guarded: false }; return s; };
const seat = (w: World, gid: number, o: Partial<Student> = {}, pattern: 'A' | 'B' = 'A') => { if (!w.groups.some((g) => g.id === gid)) w.groups.push({ id: gid, pattern, part: 'evening', place: 'online', openedOn: w.date, roomOwed: 0, lessons: 0 }); const s = person(w, o); joinGroup(w, s, gid); return s; };

const helper = (o: Partial<Staff> = {}, seed = 1) => { const w = free(seed), x = staff(w, 'assistant', o); seat(w, 900); return { w, x }; };
const share = (n: number, f: (i: number) => boolean) => { let k = 0; for (let i = 0; i < n; i++) if (f(i)) k++; return k / n; };

describe('an assistant', () => {
  it('takes the everyday work from the first day, and you keep what you want', () => {
    const { w } = helper(), s = person(w); expect(delegate(w, 'enquiry', { sid: s.id }, [])).toBe(true); expect(w.inbox).toHaveLength(0); expect(w.handled!.length).toBeGreaterThan(0);
    const mine = setLeave(w, { enquiry: false }), t = person(mine); expect(delegate(mine, 'enquiry', { sid: t.id }, [])).toBe(false);
    expect(delegate(w, 'trial', { sid: s.id }, [])).toBe(false); // that is a teacher's work
  });
  it('works overtime when the hours are used up, and rests on days off', () => {
    const { w, x } = helper({ hours: 10 }), s = person(w); x.minutes = 600; const mood = x.mood; expect(delegate(w, 'enquiry', { sid: s.id }, [])).toBe(true); expect(x.mood).toBeLessThan(mood); expect(w.seen.overtime).toBe(w.date); x.offUntil = w.date; expect(delegate(w, 'enquiry', { sid: s.id }, [])).toBe(false);
  });
  it('better people do better work', () => {
    const won = (o: number) => share(400, (i) => { const { w } = helper({ warm: o, skill: o }, i), s = person(w); delegate(w, 'enquiry', { sid: s.id }, []); return s.status !== 'left'; });
    const weak = won(25), strong = won(90); expect(weak).toBeGreaterThan(0.4); expect(strong).toBeGreaterThan(weak + 0.15); expect(strong).toBeLessThan(0.97);
  });
  it('says in a few words what went badly', () => {
    for (let i = 0; i < 60; i++) { const { w } = helper({ warm: 10, skill: 10 }, i), s = person(w); delegate(w, 'enquiry', { sid: s.id }, []); if (s.status !== 'left') continue; const m = teamMonthly(w); expect(m.bad).toBe(1); expect(m.notes[0]!.note).toContain(s.name); expect(w.log.at(-1)!.causes.some((c) => c.label.includes('not strong'))).toBe(true); return; }
    throw new Error('nobody was lost in 60 tries');
  });
  it('reminds late payers once, then asks you if you keep that decision', () => {
    let paid = 0, asked = 0;
    for (let i = 0; i < 60; i++) { let { w } = helper({}, i); w.leave = { ...w.leave, debts: false }; const s = w.students[0]!, e = owe(w, 'fees', s.price, 'x', { studentId: s.id, dueOn: w.date }); w.scheduled = []; delegate(w, 'late', { sid: s.id, eid: e.id }, []); expect(w.inbox).toHaveLength(0); for (let d = 0; d < 9; d++) { w.inbox = []; w = nextDay(w); if (w.inbox.some((c) => c.def === 'late' && c.ctx.eid === e.id)) { asked++; break; } } if (w.ledger.find((x) => x.id === e.id)!.paidOn) paid++; }
    expect(paid).toBeGreaterThan(30); expect(asked).toBeGreaterThan(2);
  });
  it('keeps some of the people who want to stop, and every answer ends cleanly', () => {
    for (const why of ['own', 'summer', 'unhappy', 'price']) { const kept = share(150, (i) => { const { w } = helper({}, i), s = w.students[0]!; expect(delegate(w, 'leaving', { sid: s.id, why }, [])).toBe(true); expect(['active', 'paused', 'left']).toContain(s.status); return s.status !== 'left'; }); expect(kept).toBeGreaterThan(0.08); expect(kept).toBeLessThan(0.9); }
  });
  it('gives you hours back', () => { const w = free(); for (let i = 0; i < 8; i++) seat(w, 900); const before = adminHours(w); staff(w, 'assistant'); expect(adminHours(w)).toBeLessThan(before); });
});

describe('a teacher', () => {
  const lessons = (o: Partial<Staff>) => { let w = free(3); const t = staff(w, 'teacher', o); for (let i = 0; i < 5; i++) seat(w, 900); w = assign(w, 900, t.id); let q = 0, k = 0; for (let i = 0; i < 40; i++) { w.inbox = []; tick(w); if (w.groups[0]!.lastQuality) { q += w.groups[0]!.lastQuality; k++; } } return q / k; };
  it('teaches as well as their skill allows', () => { const a = lessons({ skill: 25 }), b = lessons({ skill: 85 }); expect(b).toBeGreaterThan(a + 15); expect(a).toBeGreaterThan(40); });
  it('gives the trials, and people join', () => {
    const joined = share(300, (i) => { const w = free(i); staff(w, 'teacher'); const s = person(w); expect(delegate(w, 'trial', { sid: s.id }, [])).toBe(true); expect(['waiting', 'left']).toContain(s.status); return s.status === 'waiting'; });
    expect(joined).toBeGreaterThan(0.4); expect(joined).toBeLessThan(0.8);
  });
  it('is paid for each lesson, and frees your evening', () => {
    let w = free(), before = week(w).lessons; const t = staff(w, 'teacher'); seat(w, 900); expect(week(w).lessons).toBeGreaterThan(before); w = assign(w, 900, t.id); expect(week(w).lessons).toBe(before);
    let n = 0; while (w.date < '2027-02-01') { w.inbox = []; tick(w); n = w.groups[0]!.lessons; }
    const pay = w.ledger.filter((e) => e.category === 'wages').reduce((x, e) => x + e.amount, 0); expect(n).toBeGreaterThan(8); expect(pay).toBe(-n * 90_000);
  });
  it('leaves the group to somebody else when they go', () => {
    let w = free(); const t = staff(w, 'teacher'); seat(w, 900); w = assign(w, 900, t.id); w = letGo(w, t.id); expect(openGroups(w)[0]!.teacher).toBeUndefined(); expect(w.staff).toHaveLength(0);
  });
});

describe('hiring', () => {
  it('every team event can be played to the end, with every answer', () => {
    for (const e of TEAM_EVENTS) for (const c of e.choices) for (let i = 0; i < 4; i++) {
      const w = free(i), a = staff(w, 'assistant'), t = staff(w, 'teacher'), s = seat(w, 900); w.groups[0]!.teacher = t.id;
      const card = addCard(w, e.id, { wid: (e.staff === 'assistant' ? a : t).id, sid: s.id }), r = decide(w, card.id, c.id);
      expect(viewCard(w, card).title + r.result.text).not.toMatch(/[{}]/); for (const g of openGroups(r.world)) if (g.teacher) expect(r.world.staff.some((x) => x.id === g.teacher)).toBe(true);
    }
  });
  it('better pay brings better people', () => {
    const mean = (i: number) => { let t = 0; for (let k = 0; k < 60; k++) { const w = free(k); applicants(w, 'teacher', offers(w, 'teacher')[i]!); t += w.candidates.reduce((x, c) => x + c.skill, 0) / 3; } return t / 60; };
    expect(mean(2)).toBeGreaterThan(mean(0) + 12);
  });
  it('goes from advert to test day to a new colleague', () => {
    let w = lookFor(free(), 'assistant', 3_000_000);
    for (let i = 0; i < 40 && !w.inbox.some((c) => c.def === 'applicants'); i++) { if (w.inbox.length) w.inbox = w.inbox.filter((c) => c.def === 'applicants'); w = runToNext(w); }
    let c = w.inbox.find((x) => x.def === 'applicants')!; expect(viewCard(w, c).choices).toHaveLength(5); w = decide(w, c.id, 'test').world; c = w.inbox.find((x) => x.def === 'applicants')!;
    expect(viewCard(w, c).choices[0]!.hint).toContain('With people'); w = decide(w, c.id, viewCard(w, c).choices[0]!.id).world; expect(w.staff).toHaveLength(1); expect(w.candidates).toHaveLength(0);
  });
});

describe('choosing a group', () => {
  it('recommends the group that matches the profile', () => {
    const w = free(); seat(w, 900, { level: 2 }); seat(w, 901, { level: 1 }, 'B'); const s = person(w, { level: 1 }); s.status = 'waiting';
    const top = recommended(placesFor(w, s))!; expect(top.gid).toBe(901); expect(top.why).toContain('same level');
    const v = viewCard(w, addCard(w, 'place', { sid: s.id })); expect(v.choices.filter((c) => c.best !== undefined).map((c) => c.id)).toEqual(['g:901']); expect(v.choices[0]!.id).toBe('g:901');
  });
  it('does not push somebody online who wants lessons in person', () => {
    const w = free(); seat(w, 900); const s = person(w, { onlineOk: false }); expect(recommended(placesFor(w, s))?.place).not.toBe('online');
  });
  it('moves people only when they agree', () => {
    let yes = 0, no = 0;
    for (let i = 0; i < 60; i++) {
      const w = free(i); seat(w, 900, { level: 2 }); const s = seat(w, 900, { level: 1 }); seat(w, 901, { level: 1 }, 'B');
      const r = askMove(w, s.id, 'g:901', 'why'), after = r.world.students.find((x) => x.id === s.id)!;
      if (r.result.tone === 'good') { yes++; expect(after.groupId).toBe(901); } else { no++; expect(after.groupId).toBe(900); expect(after.status).toBe('active'); }
      expect(s.groupId).toBe(900);
    }
    expect(yes).toBeGreaterThan(40); expect(no).toBeGreaterThan(0);
  });
  it('can open a new group for the move, and never a full one', () => {
    const w = free(); const s = seat(w, 900); seat(w, 900); for (let i = 0; i < 8; i++) seat(w, 901, {}, 'B');
    const list = placesFor(w, s); expect(list.some((p) => p.gid === 901)).toBe(false); expect(list.some((p) => !p.gid)).toBe(true);
  });
});

describe('names', () => {
  it('come from the communities of the city, and families match', () => {
    const w = free(5), own = new Set(people.folks[0]!.names), all = Array.from({ length: 1500 }, () => { const s = newLead(w, 'x'); s.status = 'left'; return s; });
    const share = all.filter((s) => !own.has(s.name)).length / 1500; expect(share).toBeGreaterThan(0.23); expect(share).toBeLessThan(0.33);
    for (const f of people.folks) expect(all.some((s) => f.names.includes(s.name)), f.id).toBe(true);
    for (const s of all) if (s.parent) expect(people.folks.some((f) => f.names.includes(s.name) && [...f.mothers, ...f.fathers].includes(s.parent!.name))).toBe(true);
  });
  it('change nothing else about a person', () => {
    const w = free(6), own = new Set(people.folks[0]!.names), a: number[] = [], b: number[] = [];
    for (let i = 0; i < 4000; i++) { const s = newLead(w, 'x'); s.status = 'left'; (own.has(s.name) ? a : b).push(s.budget); }
    const m = (x: number[]) => x.reduce((p, q) => p + q, 0) / x.length; expect(Math.abs(m(a) / m(b) - 1)).toBeLessThan(0.04);
  });
});

it('a Stage 3 career opens and plays on', () => {
  const text = readFileSync(new URL('./fixtures/v3-career.json', import.meta.url), 'utf8'), old = JSON.parse(text).world, w = importSave(text);
  expect(w.schema).toBe(6); expect(cash(w)).toBe(cash(old)); expect(activeStudents(w).map((s) => s.name)).toEqual(activeStudents(old).map((s: Student) => s.name)); expect(w.staff).toEqual([]);
  let x = w; for (let i = 0; i < 120; i++) { if (x.inbox.length) { const c = x.inbox[0]!; x = decide(x, c.id, viewCard(x, c).choices.find((k) => !k.locked)!.id).world; } else x = nextDay(x); }
  addToFactor(x.students[0]!, 'x', 1); expect(x.date > w.date).toBe(true);
});

describe('opening groups', () => {
  const full = (n: number) => { const w = free(); let id = 900; for (let slot = 0; slot < n; slot++) for (const p of ['A', 'B'] as const) { seat(w, id, { level: 3 }, p); w.groups.at(-1)!.slot = slot; w.groups.at(-1)!.part = 'evening'; id++; } return w; };
  it('an evening holds as many lessons as fit into it', () => { const w = free(); expect(slotsIn(w)).toBe(2); w.setup.lessonMinutes = 60; expect(slotsIn(w)).toBe(3); w.setup.lessonMinutes = 180; expect(slotsIn(w)).toBe(1); });
  it('one group on each day still leaves a new group to open at the time they asked for', () => {
    const w = full(1), s = person(w, { level: 1, part: 'evening' }); s.status = 'waiting';
    expect(placesFor(w, s).some((p) => !p.gid && p.part === 'evening' && p.place === 'room')).toBe(true);
  });
  it('when every hour is taken the card says why instead of hiding it', () => {
    const w = full(2), s = person(w, { level: 1, part: 'evening' }); s.status = 'waiting'; const v = viewCard(w, addCard(w, 'place', { sid: s.id }));
    expect(v.choices.find((c) => c.id === 'full')!.locked).toContain('Every evening hour is taken'); expect(v.choices.some((c) => c.id.startsWith('room:') && !c.locked)).toBe(true);
  });
  it('opens with everyone who agrees, and not at all when nobody does', () => {
    let opened = 0, not = 0;
    for (let i = 0; i < 40; i++) {
      const w = full(1); w.rng = i + 1; const s = person(w, { level: 1, part: 'morning', onlineOk: false, trust: 40 }), t = person(w, { level: 1, part: 'morning', onlineOk: false, trust: 40 }); s.status = t.status = 'waiting'; addCard(w, 'place', { sid: s.id });
      const g = { spot: { pattern: 'A', part: 'evening', slot: 1 }, place: 'online' } as const, n = openGroups(w).length, r = openGroup(w, g, [s.id, t.id]).world, in2 = r.students.filter((x) => [s.id, t.id].includes(x.id) && x.status === 'active').length;
      expect(openGroups(r).length).toBe(n + (in2 ? 1 : 0)); if (in2) opened++; else not++;
      if (r.students.find((x) => x.id === s.id)!.status === 'active') expect(r.inbox.some((c) => c.def === 'place')).toBe(false);
      expect(openGroup(r, { ...g, spot: { pattern: 'A', part: 'evening', slot: 0 } }, [t.id]).world).toBe(r);
    }
    expect(opened).toBeGreaterThan(0); expect(not).toBeGreaterThan(0);
  });
  it('suggests people who wait, want that time and share a level', () => {
    const w = free(), a = [1, 1, 2].map((l) => { const s = person(w, { level: l as 1, part: 'evening' }); s.status = 'waiting'; return s.id; });
    expect(suggested(w, { spot: { pattern: 'A', part: 'evening', slot: 0 }, place: 'room' }).sort()).toEqual(a.slice(0, 2).sort());
  });
});

describe('hiring', () => {
  const post = (role: 'assistant' | 'teacher', w = free(3)) => { w = lookFor(w, role, offers(w, role)[1]!); expect(w.staff).toHaveLength(0); for (let i = 0; i < 20 && !w.inbox.some((c) => c.def === 'applicants'); i++) { w.inbox = []; w = nextDay(w); } return w; };
  const pick = (w: World, def: string, id: string) => { const c = w.inbox.find((x) => x.def === def)!; return decide(w, c.id, id).world; };
  it('ends with an assistant who starts without another question', () => {
    let w = post('assistant'); w = pick(w, 'applicants', `hire:${w.candidates[0]!.id}`); expect(w.staff).toHaveLength(1); expect(w.inbox.some((c) => c.def === 'papers')).toBe(true); expect(w.inbox.some((c) => c.def === 'firstDay')).toBe(false); expect(onTask(w, 'enquiry')).toBe(true);
  });
  it('ends with a teacher who has a group and gives the trials', () => {
    const w0 = free(3); seat(w0, 900); let w = post('teacher', w0); w = pick(w, 'applicants', `hire:${w.candidates[0]!.id}`); const c = viewCard(w, w.inbox.find((x) => x.def === 'firstDay')!); expect(c.choices[0]!.id).toBe('g:900');
    w = pick(w, 'firstDay', 'g:900'); expect(w.groups[0]!.teacher).toBe(w.staff[0]!.id); expect(onTask(w, 'trial')).toBe(true);
  });
});

describe('a career from before the instructions were removed', () => {
  const old = (edit: (w: any) => void) => { const { w } = helper(), o = structuredClone(w) as any; o.schema = 5; o.sops = Object.fromEntries(['enquiry', 'late', 'absent', 'progress', 'leaving'].map((k) => [k, { on: true, use: 1, versions: [] }])); o.runs = []; o.asked = ['x']; o.feed.steps = [{ text: 'x' }]; edit(o); return importSave(JSON.stringify({ app: 'tutor-simulator-save', schema: 5, world: o })); };
  it('opens, forgets the steps, and hands half-done work back to you', () => {
    const w = old((o) => { const s = person(o); o.runs = [{ state: 'open', task: 'enquiry', sid: s.id, causes: [] }, { state: 'ok', task: 'late', sid: 1 }]; o.inbox.push({ id: 9001, def: 'sopFailed', date: o.date, ctx: { rid: 5 }, causes: [] }, { id: 9002, def: 'missing', date: o.date, ctx: { sid: 1 }, causes: [] }); o.scheduled.push({ id: 9003, on: '2027-03-01', def: 'sys:promise', ctx: { sid: 1 }, causes: [] }); });
    expect(w.schema).toBe(6); expect(JSON.stringify(w)).not.toMatch(/"(sops|runs|asked|steps)"|sopFailed|sys:promise/); expect(w.inbox.map((c) => c.def)).toEqual(['enquiry']); expect(w.leave ?? {}).toEqual({});
  });
  it('leaves the jobs you had switched off with you', () => { const w = old((o) => { o.sops.enquiry.on = false; }); expect(w.leave).toEqual({ enquiry: false, place: false }); expect(onTask(w, 'enquiry')).toBe(false); expect(onTask(w, 'late')).toBe(true); });
});
