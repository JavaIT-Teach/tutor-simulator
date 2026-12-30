import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { OwnStep } from '../src/data/sops';
import { applyWorldData, parseWorldData, type Sourced, type WorldData } from '../src/engine/worldData';
import type { Staff, Step, Student, World } from '../src/engine/types';
import { ACTS, CONDS, TASKS, type TaskId } from '../src/data/sops';
import { TEAM_EVENTS } from '../src/data/events5';
import people from '../src/data/people.json';
import { activeStudents, addToFactor, cash, openGroups, slotsIn, week } from '../src/engine/core';
import { addCard, joinGroup, newLead, nextDay, runToNext, tick } from '../src/engine/sim';
import { all, basic, compile, current, is, numbers, plain, unread, waiting, pickVersion, runLesson, saveSop, start, switchSop } from '../src/engine/sop';
import { applicants, assign, letGo, lookFor, offers } from '../src/engine/staff';
import { askMove, openGroup, placesFor, recommended, suggested } from '../src/engine/places';
import { brief } from '../src/engine/report';
import { importSave } from '../src/engine/save';
import { decide, viewCard } from '../src/engine/cards';
import { world } from './helpers';

const free = (seed = 1): World => { const w = world({ hasJob: false, savings: 90_000_000 }, seed); w.business.registeredOn = w.date; return w; };
const staff = (w: World, role: Staff['role'], o: Partial<Staff> = {}): Staff => { const s: Staff = { id: w.nextId++, name: 'Test Person', role, from: w.date, wage: role === 'teacher' ? 90_000 : 3_000_000, owed: 0, skill: 60, warm: 60, loyal: 60, mood: 65, minutes: 0, about: 'x', ...o }; w.staff.push(s); return s; };
const say = (...a: string[]): Step[] => a.map((x, i) => ({ id: i + 1, t: 'do', a: x }));
const use = (w: World, t: TaskId, steps: Step[]) => switchSop(saveSop(w, t, steps), t, true);
const person = (w: World, o: Partial<Student> = {}) => { const s = newLead(w, 'test'); Object.assign(s, { trust: 50, budget: 800_000, adult: false, level: 2, part: 'evening', goal: 'an IELTS exam', onlineOk: true, district: 'mirzo', reliability: 1, parent: { name: 'Lola', relation: 'mother' }, ...o }); s.mind = { ...s.mind, priority: 'care', quick: false, guarded: false }; return s; };
const seat = (w: World, gid: number, o: Partial<Student> = {}, pattern: 'A' | 'B' = 'A') => { if (!w.groups.some((g) => g.id === gid)) w.groups.push({ id: gid, pattern, part: 'evening', place: 'online', openedOn: w.date, roomOwed: 0, lessons: 0 }); const s = person(w, o); joinGroup(w, s, gid); return s; };

describe('the blocks', () => {
  it('can all be carried out, and every condition can be checked', () => {
    expect(new Set(ACTS.map((a) => a.id)).size).toBe(ACTS.length); expect(new Set(CONDS.map((c) => c.id)).size).toBe(CONDS.length);
    const w = free(), s = seat(w, 900), group = [s], run = { know: [], did: [], from: w.date, eid: 1, ctx: {} };
    for (const words of [...ACTS.flatMap((a) => a.fx ?? []).flatMap(([, q]) => q ?? []), ...CONDS.map((c) => c.test)]) expect(typeof is({ w, s, group, g: w.groups[0], run }, words)).toBe('boolean');
    for (const t of TASKS) { expect(ACTS.filter((a) => a.tasks.includes(t.id)).length, t.id).toBeGreaterThan(11); for (const a of all(basic(w, t.id))) expect(a.t === 'wait' || (a.t === 'if' ? CONDS : ACTS).some((x) => x.id === (a.t === 'if' ? a.c : a.a) && x.tasks.includes(t.id)), t.id).toBe(true); }
  });
  it('are numbered from the top, and branches jump to the right place', () => {
    const steps: Step[] = [{ id: 7, t: 'do', a: 'e_hi' }, { id: 8, t: 'if', c: 'askprice', yes: [{ id: 9, t: 'do', a: 'e_price' }], no: [{ id: 10, t: 'do', a: 'e_goal' }] }, { id: 11, t: 'do', a: 'h_trial' }];
    expect([...numbers(steps)]).toEqual([[7, 1], [8, 2], [9, 3], [10, 4], [11, 5]]);
    expect(compile(steps).map((o) => o.op)).toEqual(['do', 'if', 'do', 'jump', 'do', 'do']);
    for (const [budget, want] of [[400_000, [7, 8, 9, 11]], [900_000, [7, 8, 10, 11]]] as const) {
      let w = free(); staff(w, 'assistant'); w = use(w, 'enquiry', steps); const s = person(w, { budget });
      start(w, 'enquiry', { sid: s.id }); expect(w.runs[0]!.marks.map((m) => m.step)).toEqual(want);
    }
  });
});

describe('an assistant', () => {
  const run = (steps: Step[], o: Partial<Student> = {}, seed = 1) => { let w = free(seed); staff(w, 'assistant'); w = use(w, 'enquiry', steps); const s = person(w, o); start(w, 'enquiry', { sid: s.id }); return { w, s, r: w.runs[0]! }; };
  it('does nothing that is not in the steps', () => {
    const { r, s } = run(say('e_hi', 'e_goal'));
    expect(r.marks.map((m) => m.text)).toEqual(['“Hello, and thank you for writing.”', '“What do you need English for?”']);
    expect(r.state).toBe('failed'); expect(r.bad).toBe(2); expect(s.status).toBe('left'); expect(r.end).toContain('nobody told them what happens next');
  });
  it('cannot know what nobody asked', () => {
    const { r } = run([{ id: 1, t: 'if', c: 'lvl2', yes: say('e_story'), no: [] }, { id: 5, t: 'do', a: 'h_wait' }]);
    expect(r.marks[0]!.gap).toBe(true); expect(r.marks[0]!.note).toContain('their level'); expect(r.marks.map((m) => m.step)).toEqual([1, 5]);
  });
  it('passes work to you only when the steps say so', () => {
    const { w, r } = run(say('e_hi', 'h_boss')); expect(r.state).toBe('boss'); expect(w.inbox.map((c) => c.def)).toEqual(['enquiry']);
  });
  it('waits for the days you set, then goes on', () => {
    let { w } = run([{ id: 1, t: 'do', a: 'e_goal' }, { id: 2, t: 'wait', days: 3 }, { id: 3, t: 'do', a: 'h_trial' }]);
    w.inbox = []; for (let i = 0; i < 2; i++) { w = nextDay(w); w.inbox = []; } expect(w.runs[0]!.state).toBe('open');
    w = nextDay(w); expect(w.runs[0]!.state).not.toBe('open');
  });
  it('good and bad steps show up in results, through each step alone', () => {
    const rate = (steps: Step[]) => { let ok = 0; for (let i = 0; i < 150; i++) { let w = free(i); staff(w, 'assistant'); w = use(w, 'enquiry', steps); const s = newLead(w, 'x'); start(w, 'enquiry', { sid: s.id }); ok += w.runs[0]!.state === 'ok' ? 1 : 0; } return ok / 150; };
    const good = rate(say('e_hi', 'e_goal', 'e_payer', 'e_three', 'e_time', 'e_photos', 'h_trial')), rough = rate(basic(free(), 'enquiry')), poor = rate(say('e_budget', 'e_price', 'e_method', 'e_test', 'h_trial'));
    expect(good).toBeGreaterThan(0.8); expect(rough).toBeLessThan(good - 0.12); expect(poor).toBeLessThan(0.35); expect(poor).toBeLessThan(rough);
  });
  it('a failure names the step and reaches you as a card', () => {
    const { w, r } = run(say('e_price', 'e_method', 'e_test', 'e_budget', 'e_friend', 'h_trial'), { budget: 400_000 });
    expect(r.state).toBe('failed'); const c = w.inbox.find((x) => x.def === 'sopFailed')!; expect(viewCard(w, c).body).toContain('Answer a new enquiry'); expect(brief(w, r)).toMatch(/^Step \d/);
    expect(current(w.sops.enquiry)!.fails[r.bad!]).toBe(1);
  });
  it('only takes work when there are steps, hours and a person', () => {
    let w = free(); const s = person(w); expect(start(w, 'enquiry', { sid: s.id })).toBe(false);
    const a = staff(w, 'assistant'); expect(start(w, 'enquiry', { sid: s.id })).toBe(false);
    w = use(w, 'enquiry', basic(w, 'enquiry')); w.staff[0]!.minutes = 99_999; expect(start(w, 'enquiry', { sid: s.id })).toBe(false);
    w.staff[0]!.minutes = 0; expect(start(w, 'enquiry', { sid: s.id })).toBe(true); expect(a.role).toBe('assistant');
  });
  it('chases money, and splits a payment to the exact sum', () => {
    let w = free(); staff(w, 'assistant'); const s0 = seat(w, 900); w = use(w, 'late', say('l_half')); const s = w.students.find((x) => x.id === s0.id)!;
    w.ledger.push({ id: 5000, date: w.date, category: 'fees', amount: 700_001, note: 'x', dueOn: w.date, studentId: s.id }); const before = cash(w);
    start(w, 'late', { sid: s.id, eid: 5000 }); const rest = w.ledger.at(-1)!;
    expect(cash(w) - before + rest.amount).toBe(700_001); expect(rest.paidOn).toBeUndefined();
  });
  it('gives you hours back', () => {
    let w = free(); for (let i = 0; i < 8; i++) seat(w, 900); const before = week(w).admin; staff(w, 'assistant');
    for (const t of ['late', 'absent', 'progress', 'leaving'] as const) w = use(w, t, basic(w, t)); expect(before).toBe(5); expect(week(w).admin).toBe(4); w = use(w, 'enquiry', basic(w, 'enquiry')); expect(week(w).admin).toBe(2);
  });
});

describe('steps in your own words', () => {
  const own = (o: Partial<OwnStep> & { text: string }): OwnStep & Sourced => ({ task: 'enquiry', kind: 'say', min: 1, fx: [], reason: 'Test.', source: 'AI review', label: 'guess', date: '2027-01-04', ...o });
  const feed = (steps: (OwnStep & Sourced)[]): WorldData => { const d = JSON.parse(readFileSync('public/world/world.json', 'utf8')); return parseWorldData({ ...d, steps }); };
  const go = (steps: Step[], known: (OwnStep & Sourced)[] = [], t: TaskId = 'enquiry') => { let w = applyWorldData(free(), feed(known)); staff(w, 'assistant'); w = use(w, t, steps); const s = person(w); start(w, t, { sid: s.id }); return { w, r: w.runs[0]! }; };
  it('change nothing until the review has read them', () => {
    const { w, r } = go([{ id: 1, t: 'do', a: 'e_goal', text: '“Why English, my friend?”' }, { id: 2, t: 'do', a: '', text: 'Send a poem', k: 'do' }, { id: 3, t: 'if', c: '', text: 'it rains', yes: say('h_no'), no: [] }, { id: 4, t: 'do', a: 'h_boss' }]);
    expect(r.marks.map((m) => [m.step, m.points, m.text])).toEqual([[1, 6, '“What do you need English for?”'], [2, undefined, 'Send a poem'], [3, undefined, 'If it rains'], [4, undefined, 'Pass it to you']]);
    expect(r.marks[1]!.note).toContain('weekly review'); expect(r.state).toBe('boss'); expect(r.know).toContain('goal');
    expect(unread(w).map((x) => [x.kind, x.was])).toEqual([['say', 'e_goal'], ['do', ''], ['if', '']]);
  });
  it('come alive when the review brings their meaning, whatever the capitals and signs', () => {
    const steps: Step[] = [{ id: 1, t: 'do', a: 'e_goal', text: 'WHY English  my friend' }, { id: 2, t: 'do', a: '', text: 'Send a poem!', k: 'do' }, { id: 3, t: 'if', c: '', text: 'it is a child', yes: say('h_boss'), no: [] }];
    const known = [own({ text: '“Why English, my friend?”', like: 'e_goal', min: undefined, fx: undefined }), own({ text: 'Send a poem', kind: 'do', min: 4, fx: [[-9], [3, 'care']] }), own({ text: 'It is a child', kind: 'if', min: undefined, fx: undefined, test: 'pupil' })];
    let { w, r } = go(steps, known); expect(r.marks.map((m) => m.points)).toEqual([6, -6, undefined, undefined]); expect(r.min).toBe(2 + 4 + 1); expect(r.state).toBe('boss'); expect(unread(w)).toEqual([]);
    // the meaning stays with the player even if a later update drops it, and unused ones go
    w = applyWorldData(w, feed([])); expect(w.feed.steps).toHaveLength(3); expect(waiting(w, 'enquiry', steps[0]!)).toBe(false);
    expect(applyWorldData(free(), feed([])).feed.steps).toBeUndefined();
  });
  it('are refused when the engine could not carry them out', () => {
    const bad: Parameters<typeof own>[0][] = [{ text: 'x', task: 'nope' as TaskId }, { text: 'x', fx: [[50]] }, { text: 'x', fx: [[2, 'moonlight']] }, { text: 'x', op: 'remind' }, { text: 'x', op: 'trial' }, { text: 'x', kind: 'hand' }, { text: 'x', like: 'l_soft', fx: undefined, min: undefined }, { text: 'x', kind: 'if' }, { text: 'x', need: ['money'] }, { text: 'x', set: ['paid'] }, { text: ' ' }, { text: 'x', task: 'lesson', kind: 'if', min: undefined, fx: undefined, test: 'adult' }];
    for (const o of bad) expect(() => feed([own(o)]), JSON.stringify(o)).toThrow();
    expect(() => feed([own({ text: 'Hello' }), own({ text: 'hello!' })])).toThrow(/twice/); expect(() => feed([{ ...own({ text: 'x' }), source: 'https://example.com' }])).toThrow(/AI review/);
    expect(feed([own({ text: 'x', kind: 'hand', op: 'trial' })]).steps).toHaveLength(1);
  });
  it('work in a lesson too', () => {
    let w = applyWorldData(free(), feed([own({ task: 'lesson', kind: 'do', text: 'Sing a song', min: 15, fx: [[5]] })])); const s0 = seat(w, 900), t = staff(w, 'teacher');
    w = use(w, 'lesson', [{ id: 1, t: 'do', a: '', k: 'do', text: 'Sing a song' }, { id: 2, t: 'do', a: '', k: 'do', text: 'Draw a map' }, { id: 3, t: 'if', c: '', text: 'it is hot', yes: say('c_film'), no: [] }]);
    runLesson(w, w.groups[0]!, [w.students.find((x) => x.id === s0.id)!], t); const m = w.runs.at(-1)!.marks; expect([m[0]!.points, m[1]!.points, m[2]!.note]).toEqual([5, undefined, expect.stringContaining('counted as no')]);
  });
  it('switching a task on for the first time uses the basic steps', () => {
    for (const t of TASKS) { const w = switchSop(free(), t.id, true); expect(w.sops[t.id]!.on).toBe(true); expect(current(w.sops[t.id])!.steps).toEqual(basic(w, t.id)); expect(all(basic(w, t.id)).some((x) => x.t === 'if'), t.id).toBe(true); }
    const ids = [...all(basic(free(), 'lesson')), ...all(basic(free(), 'lesson', 9))].map((x) => x.id); expect(new Set(ids).size).toBe(ids.length); expect(plain('“Don’t!”')).toBe('don t');
  });
});

describe('versions', () => {
  it('are kept with their own results, and an unused one is replaced', () => {
    let w = free(); staff(w, 'assistant'); w = saveSop(w, 'enquiry', say('e_hi')); w = use(w, 'enquiry', say('e_hi', 'h_boss')); expect(w.sops.enquiry!.versions).toHaveLength(1);
    start(w, 'enquiry', { sid: person(w).id }); w = saveSop(w, 'enquiry', say('e_goal', 'h_trial')); expect(w.sops.enquiry!.versions.map((v) => [v.n, v.runs, v.passed])).toEqual([[1, 1, 1], [2, 0, 0]]);
    expect(pickVersion(w, 'enquiry', 1).sops.enquiry!.use).toBe(1); expect(w.sops.enquiry!.use).toBe(2);
  });
  it('work that already started finishes on its own version', () => {
    let w = free(); staff(w, 'assistant'); w = use(w, 'enquiry', [{ id: 1, t: 'wait', days: 1 }, { id: 2, t: 'do', a: 'h_boss' }]); start(w, 'enquiry', { sid: person(w).id });
    w = saveSop(w, 'enquiry', say('h_no')); w = nextDay(w); expect(w.runs[0]!.state).toBe('boss');
  });
});

describe('a teacher', () => {
  const teach = (steps: Step[] | undefined, n = 40) => { let w = free(3); const t = staff(w, 'teacher'); for (let i = 0; i < 5; i++) seat(w, 900, { level: i < 3 ? 2 : 1 }); w = assign(w, 900, t.id); if (steps) w = use(w, 'lesson', steps); let q = 0, k = 0; for (let i = 0; i < n; i++) { w.inbox = []; tick(w); if (w.groups[0]!.lastQuality) { q += w.groups[0]!.lastQuality; k++; } } return { w, q: q / k }; };
  it('runs the lesson against the clock and says what was cut', () => {
    const { w } = teach(say('c_explain', 'c_book', 'c_film', 'c_mock', 'c_homework'), 6), r = w.runs.find((x) => x.task === 'lesson')!;
    expect(r.marks.at(-1)!.note).toContain('No time left'); expect(r.bad).toBe(4); expect(r.min).toBeLessThanOrEqual(w.setup.lessonMinutes);
  });
  it('the lesson steps decide how good the lessons are', () => {
    const good = teach(say('c_review', 'c_brief', 'c_two', 'c_pairs', 'c_mock', 'c_homework')).q, dull = teach(say('c_wait', 'c_aloud', 'c_words', 'c_book', 'c_explain')).q, none = teach(undefined).q;
    expect(good).toBeGreaterThan(none + 8); expect(dull).toBeLessThan(good - 15);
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
  expect(w.schema).toBe(5); expect(cash(w)).toBe(cash(old)); expect(activeStudents(w).map((s) => s.name)).toEqual(activeStudents(old).map((s: Student) => s.name)); expect([w.staff, w.runs, w.sops]).toEqual([[], [], {}]);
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
  it('ends with an assistant who has work from the first day', () => {
    for (const how of ['all', 'office', 'later']) {
      let w = post('assistant'); w = pick(w, 'applicants', `hire:${w.candidates[0]!.id}`); expect(w.staff).toHaveLength(1);
      expect(w.inbox.map((c) => c.def).filter((d) => d === 'papers' || d === 'firstDay')).toEqual(['papers', 'firstDay']); w = pick(pick(w, 'papers', 'full'), 'firstDay', how);
      expect(TASKS.filter((t) => w.sops[t.id]?.on).length).toBe({ all: 5, office: 3, later: 0 }[how]); expect(w.sops.lesson?.on).toBeFalsy();
    }
  });
  it('ends with a teacher who has a group and lesson steps', () => {
    const w0 = free(3); seat(w0, 900); let w = post('teacher', w0); w = pick(w, 'applicants', `hire:${w.candidates[0]!.id}`); const c = viewCard(w, w.inbox.find((x) => x.def === 'firstDay')!); expect(c.choices[0]!.id).toBe('g:900');
    w = pick(w, 'firstDay', 'g:900'); expect(w.groups[0]!.teacher).toBe(w.staff[0]!.id); expect(w.sops.lesson!.on).toBe(true);
  });
});
