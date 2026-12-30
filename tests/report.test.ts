import { describe, expect, it } from 'vitest';
import { ACTS, CONDS, TASKS, type TaskId } from '../src/data/sops';
import { SAW, SPARE } from '../src/data/reports';
import { brief, patterns, report } from '../src/engine/report';
import { joinGroup, newLead } from '../src/engine/sim';
import { basic, runLesson, saveSop, start, switchSop } from '../src/engine/sop';
import { viewCard } from '../src/engine/cards';
import type { Staff, Step, Student, World } from '../src/engine/types';
import { world } from './helpers';

const free = (seed = 1): World => { const w = world({ hasJob: false, savings: 90_000_000 }, seed); w.business.registeredOn = w.date; return w; };
const staff = (w: World, role: Staff['role'], o: Partial<Staff> = {}): Staff => { const s: Staff = { id: w.nextId++, name: 'Dana Omarova', role, from: w.date, wage: 90_000, owed: 0, skill: 60, warm: 60, loyal: 60, mood: 70, about: 'Test', minutes: 0, ...o }; w.staff.push(s); return s; };
const steps = (...a: string[]): Step[] => a.map((x, i) => ({ id: i + 1, t: 'do', a: x }));
const calm = { priority: 'care', quick: false, guarded: false } as const;
const go = (list: Step[], o: Partial<Student> = {}, mind: Partial<Student['mind']> = {}, t: TaskId = 'enquiry', me: Partial<Staff> = {}, seed = 1) => {
  let w = free(seed); staff(w, TASKS.find((x) => x.id === t)!.role, me); w = switchSop(saveSop(w, t, list), t, true); const s = newLead(w, 'test');
  Object.assign(s, { trust: 50, budget: 900_000, adult: false, level: 2, goal: 'an IELTS exam', ...o }); Object.assign(s.mind, calm, mind); start(w, t, { sid: s.id }); return { w, s, r: w.runs[0]! };
};

describe('what your team reports', () => {
  it('has its own words for everything that can annoy somebody', () => {
    const keys = ACTS.flatMap((a) => (a.fx ?? []).filter(([n]) => n < 0).map(([, k]) => (k ? `${a.id}:${k}` : a.id)));
    expect(keys.filter((k) => !SAW[k])).toEqual([]); expect(Object.keys(SAW).filter((k) => !keys.includes(k))).toEqual([]);
    for (const x of Object.values(SAW)) expect(x.length).toBeLessThan(125);
    for (const x of Object.values(SPARE)) expect(CONDS.some((c) => c.text === x), x).toBe(true);
  });
  it('says what the person did, at which step, and what to change', () => {
    const { w, r } = go(steps('e_price', 'e_test', 'e_budget', 'h_trial'), { budget: 300_000 }, { quick: true }), p = report(w, r).problems;
    expect(r.state).toBe('failed'); expect(p[0]!.n).toBe(1); expect(p[0]!.said).toContain('before we asked what they need'); expect(p[0]!.more).toContain('expensive'); expect(p.find((x) => x.n === 2)!.said).toContain('no time'); expect(p.every((x) => x.fix)).toBe(true); expect(brief(w, r)).toMatch(/^Step 1: /);
    const v = viewCard(w, w.inbox.find((c) => c.def === 'sopFailed')!); expect(v.title).toContain('Dana reports'); expect(w.log.some((l) => l.detail?.includes('Step 1'))).toBe(true);
  });
  it('names a question nobody asked, and where to put it', () => {
    const { w, r } = go(steps('e_story', 'e_budget', 'e_friend'), {}, { guarded: true }), p = report(w, r).problems.find((x) => x.n === 1)!;
    expect(p.said).toContain('their goal'); expect(p.fix).toContain('What do you need English for'); expect(p.fix).toContain('before step 1');
  });
  it('says when the steps simply stopped', () => { const { w, r } = go(steps('e_hi', 'e_goal')), p = report(w, r).problems[0]!; expect(p.step).toBeUndefined(); expect(p.said).toContain('no step left'); expect(p.fix).toContain('Book a free trial'); });
  it('does not blame good steps for bad luck', () => {
    let seen = 0;
    for (let i = 0; i < 80; i++) { const { w, r } = go(steps('e_hi', 'e_goal', 'e_payer', 'e_time', 'e_photos', 'h_trial'), {}, {}, 'enquiry', {}, i); if (r.state !== 'failed') continue; seen++; const x = report(w, r); expect(x.problems).toHaveLength(1); expect(x.problems[0]!.calm).toBe(true); expect(x.odds).toBeGreaterThan(0.7); }
    expect(seen).toBeGreaterThan(0);
  });
  it('tells a weak lesson from a weak teacher, and names the students', () => {
    const teach = (list: Step[], me: Partial<Staff>) => { let w = free(3); staff(w, 'teacher', me); w.groups.push({ id: 900, pattern: 'A', part: 'evening', place: 'online', openedOn: w.date, roomOwed: 0, lessons: 0 } as unknown as World['groups'][0]); for (let i = 0; i < 4; i++) { const s = newLead(w, 'x'); Object.assign(s, { level: i ? 2 : 1, part: 'evening', onlineOk: true }); joinGroup(w, s, 900, []); } w = switchSop(saveSop(w, 'lesson', list), 'lesson', true); const g = w.groups[0]!, all = w.students.filter((s) => s.groupId === 900); runLesson(w, g, all, w.staff[0]!); return { w, all, r: w.runs.at(-1)! }; };
    const a = teach(steps('c_mock', 'c_only', 'c_aloud', 'c_words', 'c_wait'), { skill: 70 }); expect(a.r.state).toBe('failed');
    const only = report(a.w, a.r).problems.find((x) => x.n === 2); if (only) expect(only.said).toContain(a.all[0]!.name.split(' ')[0]);
    const b = teach(steps('c_review', 'c_brief', 'c_two', 'c_life', 'c_fix', 'c_homework', 'c_chat'), { skill: 5, mood: 20 }); expect(b.r.extra!.length).toBe(2); if (b.r.state === 'failed') expect(report(b.w, b.r).problems[0]!.said).toContain('strong teacher');
    const c = teach(steps('c_mock', 'c_book', 'c_film', 'c_explain'), {}); expect(report(c.w, c.r).problems[0]!.said).toContain('ran out of time');
  });
  it('is never empty, for any task, person or old report', () => {
    let n = 0; const vague: string[] = [];
    for (const t of TASKS) if (t.id !== 'lesson') for (let i = 0; i < 120; i++) {
      const pool = ACTS.filter((a) => a.tasks.includes(t.id) && a.op !== 'boss'), list = i % 3 ? steps(...Array.from({ length: 5 }, (_, k) => pool[(i * 7 + k * 5 + k * k) % pool.length]!.id)) : basic(free(), t.id);
      const lead = t.id === 'enquiry' || t.id === 'trial', { w, r } = go(list, lead ? {} : { status: 'active', price: 600_000, joinedOn: '2027-01-01' }, { quick: i % 2 === 0, guarded: i % 5 === 0, priority: (['price', 'results', 'care', 'status'] as const)[i % 4]! }, t.id, { warm: i % 7 ? 60 : 10 }, i);
      if (r.state !== 'failed') continue; n++;
      for (const old of [false, true]) {
        if (old) { for (const m of r.marks) { delete m.why; delete m.lack; } delete r.out; delete r.extra; }
        const x = report(w, r); expect(x.problems.length).toBeGreaterThan(0); for (const p of x.problems) { expect(p.said.length).toBeGreaterThan(15); expect(p.fix.length, p.said).toBeGreaterThan(8); if (p.said.includes('did not say why') || p.said === 'They did not like it.') vague.push(`${old} ${t.id} ${p.text}`); }
      }
      expect(patterns(w, t.id).list[0]!.n).toBe(1);
    }
    expect(n).toBeGreaterThan(150); expect(vague).toEqual([]);
  });
});
