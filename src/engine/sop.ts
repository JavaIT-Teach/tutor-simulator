import { ACTS, CONDS, TASKS, type Act, type Basic, type Cond, type OwnStep, type Role, type TaskId } from '../data/sops';
import type { Card, Cause, Group, Mark, Run, Sop, SopVersion, Staff, Step, Student, World } from './types';
import { addToFactor, chance, clamp, clone, districtName, groupMax, isRegistered, canTeach, log, membersOf, money, newId, num, openGroups, owe, post, rand, randInt, steps as distance, onTask } from './core';
import { addDays, daysBetween } from './dates';
import { payerOf, remember } from './people';
import { handled, seat } from './auto';
import { brief } from './report';
import { addCard, chargeFee, joinGroup, later, studentLeaves } from './sim';

export { onTask };
export const act = (id: string) => ACTS.find((a) => a.id === id);
export const cond = (id: string) => CONDS.find((c) => c.id === id);
export const task = (id: TaskId) => TASKS.find((t) => t.id === id)!;
export const current = (s: Sop | undefined): SopVersion | undefined => s?.versions.find((v) => v.n === s.use);

// ---------------- steps as a flat list ----------------
type Op = { op: 'do'; step: Extract<Step, { t: 'do' }> } | { op: 'wait'; step: Extract<Step, { t: 'wait' }> } | { op: 'if'; step: Extract<Step, { t: 'if' }>; no: number } | { op: 'jump'; to: number };
export function compile(list: Step[]): Op[] {
  const out: Op[] = [];
  const walk = (xs: Step[]) => {
    for (const s of xs) {
      if (s.t === 'do') out.push({ op: 'do', step: s });
      else if (s.t === 'wait') out.push({ op: 'wait', step: s });
      else {
        const test = { op: 'if' as const, step: s, no: 0 }; out.push(test); walk(s.yes);
        const over = { op: 'jump' as const, to: 0 }; out.push(over); test.no = out.length;
        walk(s.no); over.to = out.length;
      }
    }
  };
  walk(list);
  return out;
}
/** The number each block carries on screen, counted from the top. */
export function numbers(list: Step[]): Map<number, number> {
  const m = new Map<number, number>();
  const walk = (xs: Step[]) => { for (const s of xs) { m.set(s.id, m.size + 1); if (s.t === 'if') { walk(s.yes); walk(s.no); } } };
  walk(list);
  return m;
}
/** The ready steps of a task. Pass the last used id, so that an old step and a new one never share a number. */
export function basic(w: World, t: TaskId, last = 0): Step[] {
  // a short lesson has no room for everything
  const time = w.setup.lessonMinutes, skip = t !== 'lesson' || time >= 85 ? [] : time >= 60 ? ['c_book'] : ['c_book', 'c_explain'];
  const make = (x: Basic): Step => { const id = ++last; return typeof x === 'string' ? { id, t: 'do', a: x } : typeof x === 'number' ? { id, t: 'wait', days: x } : { id, t: 'if', c: x.if, yes: x.yes.map(make), no: x.no.map(make) }; };
  return task(t).basic.filter((x) => !skip.includes(x as string)).map(make);
}
export const all = (xs: Step[]): Step[] => xs.flatMap((s) => (s.t === 'if' ? [s, ...all(s.yes), ...all(s.no)] : [s]));

// ---------------- the player's own words ----------------
export const LONGEST = 140;
/** Two texts are the same step when only capitals, spaces or signs differ. */
export const plain = (x: string) => x.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}%]+/gu, ' ').trim();
/** What the weekly review made of this step, if it has seen it. */
export const reviewed = (w: World, t: TaskId, s: Step): OwnStep | undefined => (s.t === 'wait' || !s.text ? undefined : w.feed.steps?.find((x) => x.task === t && (x.kind === 'if') === (s.t === 'if') && plain(x.text) === plain(s.text!)));
export const waiting = (w: World, t: TaskId, s: Step) => s.t !== 'wait' && !!s.text && !reviewed(w, t, s);
/** What a step really does today. Unreviewed words change nothing: the block they replaced still counts. */
export function doing(w: World, t: TaskId, s: Extract<Step, { t: 'do' }>): Act | undefined {
  const r = reviewed(w, t, s); if (!r) return act(s.a);
  if (r.like) return { ...act(r.like)!, text: r.text };
  return { id: `own:${plain(r.text)}`, tasks: [t], kind: r.kind as Act['kind'], text: r.text, min: r.min ?? 1, ...(r.fx?.length && { fx: r.fx }), ...(r.set && { set: r.set }), ...(r.need && { need: r.need }), ...(r.op && { op: r.op }) };
}
export function asking(w: World, t: TaskId, s: Extract<Step, { t: 'if' }>): (Cond & { often?: number }) | undefined {
  const r = reviewed(w, t, s); if (!r) return cond(s.c);
  if (r.like) return cond(r.like);
  return { id: 'own', tasks: [t], text: r.text, test: r.test ?? '', ...(r.need && { need: r.need[0]! }), ...(r.often !== undefined && { often: r.often }) };
}
export interface Handed { key: string; task: TaskId; kind: OwnStep['kind']; was: string; text: string }
/** Every step in use that the weekly review has not seen yet. */
export function unread(w: World): Handed[] {
  const out = new Map<string, Handed>();
  for (const { id: t } of TASKS) for (const s of all(current(w.sops[t])?.steps ?? [])) {
    if (s.t === 'wait' || !waiting(w, t, s)) continue;
    const kind = s.t === 'if' ? 'if' : s.k ?? act(s.a)?.kind ?? 'do', key = `${t}:${s.t}:${plain(s.text!)}`;
    if (!out.has(key)) out.set(key, { key, task: t, kind, was: s.t === 'if' ? s.c : s.a, text: s.text! });
  }
  return [...out.values()];
}

// ---------------- what is true about this person right now ----------------
const EXAM = ['an IELTS exam', 'university entrance', 'school grades'], TALK = ['a job interview', 'moving abroad', 'everyday speaking'];
interface Scene { w: World; s?: Student; run?: Pick<Run, 'know' | 'from' | 'eid' | 'ctx'> & { did: string[] }; g?: Group; group?: Student[] }
export function bestGroup(w: World, s: Student): Group | undefined {
  return openGroups(w).filter((g) => g.teacher !== -1 && g.part === s.part && membersOf(w, g.id).length < groupMax(w, g.place) && (g.place === 'room' || s.onlineOk) && membersOf(w, g.id).every((m) => Math.abs(m.level - s.level) <= (m.level === s.level ? 0 : 1)))
    .sort((a, b) => gap(w, a, s) - gap(w, b, s))[0];
}
const gap = (w: World, g: Group, s: Student) => { const m = membersOf(w, g.id); return m.length ? m.reduce((t, x) => t + Math.abs(x.level - s.level), 0) / m.length : 0.5; };
function truth({ w, s, run, g, group = [] }: Scene, word: string): boolean {
  const [k, v] = word.split(':') as [string, string?], most = (f: (x: Student) => boolean) => group.filter(f).length * 2 > group.length;
  if (k === 'g') return ({ mixed: () => new Set(group.map((x) => x.level)).size > 1, big: () => group.length > 5, low: () => most((x) => x.level === 1), exam: () => most((x) => EXAM.includes(x.goal)), adult: () => most((x) => x.adult), online: () => g?.place === 'online' } as Record<string, () => boolean>)[v!]!();
  if (k === 'k') return !!run?.know.includes(v!);
  if (k === 'p') return s?.part === v;
  if (k === 'w') return run?.ctx.why === v;
  switch (k) {
    case 'mixed': return new Set(group.map((x) => x.level)).size > 1;
    case 'big': return group.length > 5;
    case 'late': return !!run && daysBetween(run.from, w.date) >= 2;
    case 'practised': return !!run?.did.some((a) => ['t_two', 't_real', 't_speak', 't_every'].includes(a));
    case 'paid': { const e = w.ledger.find((x) => x.id === run?.eid); return !e || !!e.paidOn; }
  }
  if (!s) return false;
  switch (k) {
    case 'price': case 'results': case 'care': case 'status': return s.mind.priority === k;
    case 'quick': return s.mind.quick;
    case 'guarded': return s.mind.guarded;
    case 'adult': return s.adult;
    case 'pupil': return !s.adult;
    case 'poor': return s.budget < num(w, 'price.market') * 0.92;
    case 'short': return s.budget < w.business.price;
    case 'lvl1': return s.level === 1;
    case 'lvl2': return s.level === 2;
    case 'lvl3': return s.level === 3;
    case 'exam': return EXAM.includes(s.goal);
    case 'talker': return TALK.includes(s.goal);
    case 'online': return s.onlineOk;
    case 'unhappy': return s.satisfaction < 58;
    case 'ahead': return s.progress >= avg(group.map((x) => x.progress));
    case 'far': return distance(s.district, w.business.base) > 1;
    case 'fits': return !!bestGroup(w, s);
    case 'half': return s.progress > 50;
    case 'new': return !!s.joinedOn && daysBetween(s.joinedOn, w.date) < 60;
    case 'often': return s.missed * 3 > s.attended;
    case 'firstlate': return !w.log.some((l) => l.title === `${s.name} paid late`);
    case 'owes2': return w.ledger.filter((e) => e.studentId === s.id && !e.paidOn && !e.void).reduce((t, e) => t + e.amount, 0) > s.price;
  }
  throw new Error(`Unknown word in an SOP block: ${word}`);
}
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
export const is = (c: Scene, words: string) => words.split(' ').every((x) => (x[0] === '!' ? !truth(c, x.slice(1)) : truth(c, x)));
const points = (c: Scene, a: Act) => (a.fx ?? []).reduce((t, [n, when]) => (!when || is(c, when) ? t + n : t), 0);

/** Only the lines that did harm. */
export const downs = (c: Scene, a: Act) => (a.fx ?? []).filter(([n, when]) => n < 0 && (!when || is(c, when))).map(([n, when]) => ({ k: when ?? '', by: n }));

export const say = (w: World, text: string) => text.replace('{price}', money(w.business.price)).replace('{base}', districtName(w.business.base));
export const label = (w: World, s: Step) => (s.t === 'wait' ? `Wait ${s.days} ${s.days === 1 ? 'day' : 'days'}` : s.t === 'if' ? `If ${s.text ?? cond(s.c)?.text ?? 'something'}` : say(w, s.text ?? act(s.a)?.text ?? 'A step that no longer exists'));
/** The words that were really followed: the old ones until the review has read the new ones. */
const followed = (w: World, t: TaskId, s: Step) => label(w, s.t !== 'wait' && waiting(w, t, s) && (s.t === 'if' ? s.c : s.a) ? { ...s, text: undefined } : s);
const UNREAD = 'It waits for the weekly review';
export const NEED: Record<string, string> = { goal: 'their goal', level: 'their level', time: 'the time they want', payer: 'who the student is', district: 'where they live', budget: 'their budget', paid: 'if the money had arrived', why: 'the reason', price: 'the price', pupil: 'a parent to talk to' };

// ---------------- running it ----------------
const isWork = (s: Staff, w: World) => !s.offUntil || s.offUntil < w.date;
/** Who can do this task today? The hours of an assistant are limited. */
export function worker(w: World, t: TaskId): Staff | undefined {
  if (!onTask(w, t)) return undefined;
  const role = task(t).role;
  return w.staff.filter((s) => s.role === role && isWork(s, w) && (role === 'teacher' || s.minutes < (s.hours ?? num(w, 'staff.assistantHours')) * 60)).sort((a, b) => a.minutes - b.minutes)[0];
}
/** Give a piece of work to the team. Returns false when it stays with the player. */
export function start(w: World, t: TaskId, o: { sid?: number; eid?: number; ctx?: Run['ctx']; causes?: Cause[] }): boolean {
  const who = worker(w, t), sop = w.sops[t], v = current(sop);
  if (!who || !v?.steps.length) return false;
  if (w.runs.some((r) => r.state === 'open' && r.task === t && r.sid === o.sid)) return true;
  const s = w.students.find((x) => x.id === o.sid);
  const known = t === 'enquiry' ? [] : t === 'trial' ? String(o.ctx?.know ?? 'goal level time payer district').split(' ') : ['payer', 'goal', 'level', 'time', 'district', 'price'];
  const run: Run = { id: newId(w), task: t, v: v.n, staff: who.id, sid: o.sid, eid: o.eid, from: w.date, on: w.date, pc: 0, mood: clamp(56 + ((s?.trust ?? 50) - 50) * 0.35 + (who.warm - 50) * 0.16), min: 0, know: known, marks: [], state: 'open', ctx: o.ctx ?? {}, causes: o.causes ?? [], ...(who.warm < 32 && { extra: [{ label: 'I was not warm enough with them', points: Math.round((who.warm - 50) * 0.16) }] }) };
  v.runs++;
  w.runs.push(run);
  advance(w, run);
  return true;
}
/** Every day: carry on with work that was waiting. */
export function workDay(w: World) {
  for (const r of w.runs) if (r.state === 'open' && r.on <= w.date) advance(w, r);
  const done = w.runs.filter((r) => r.state !== 'open');
  if (done.length > 60) { const drop = new Set(done.slice(0, done.length - 60)); w.runs = w.runs.filter((r) => !drop.has(r)); }
}

export function advance(w: World, r: Run) {
  const v = w.sops[r.task]!.versions.find((x) => x.n === r.v)!, code = compile(v.steps), no = numbers(v.steps);
  const s = w.students.find((x) => x.id === r.sid)!, who = w.staff.find((x) => x.id === r.staff);
  const seen: string[] = r.know.filter((k) => k.startsWith('did:')).map((k) => k.slice(4));
  const mark = (step: Step, o: Partial<Mark> = {}) => r.marks.push({ step: step.id, n: no.get(step.id)!, date: w.date, text: followed(w, r.task, step), ...o });
  if (!who || s.status === 'left') { finish(w, r, 'ok', who ? 'They left in the meantime' : 'Nobody was left to carry on'); return; }
  const scene = (): Scene => ({ w, s, run: { ...r, did: seen }, group: s.groupId ? membersOf(w, s.groupId) : [] });
  while (r.pc < code.length) {
    const op = code[r.pc]!;
    if (op.op === 'jump') { r.pc = op.to; continue; }
    if (op.op === 'wait') {
      const lose = { enquiry: 4, trial: 3, leaving: 3 }[r.task as 'trial'] ?? 0, cost = -op.step.days * lose * (s.mind.quick ? 1.6 : 1);
      mark(op.step, cost ? { points: Math.round(cost) } : {});
      r.mood = clamp(r.mood + cost); r.pc++; r.on = addDays(w.date, op.step.days);
      return;
    }
    if (op.op === 'if') {
      const c = asking(w, r.task, op.step), known = !c?.need || r.know.includes(c.need);
      const yes = !!c && known && (c.often === undefined ? is(scene(), c.test) : chance(w, c.often));
      mark(op.step, !c ? { note: `${UNREAD}, so it counted as no.` } : known ? { note: yes ? 'Yes' : 'No' } : { gap: true, lack: c!.need!, note: `Could not tell. Nobody had asked ${NEED[c!.need!]}, so it counted as no.` });
      r.pc = yes ? r.pc + 1 : op.no;
      continue;
    }
    const a = doing(w, r.task, op.step); r.pc++;
    if (!a) { if (op.step.text) mark(op.step, { note: `Skipped. ${UNREAD}.` }); continue; }
    r.min += a.min; who.minutes += a.min;
    const missing = (a.need ?? []).filter((n) => (n === 'pupil' ? s.adult : !r.know.includes(n)));
    if (missing.length) {
      r.mood = clamp(r.mood - 5);
      mark(op.step, { gap: true, lack: missing[0]!, points: -5, note: missing[0] === 'pupil' ? 'The student is an adult. There is no parent to talk to.' : `They did not know ${NEED[missing[0]!]}. No step had asked.` });
      if (a.kind !== 'hand') continue;
    }
    let pts = points(scene(), a);
    if (seen.includes(a.id) && a.fx) pts = Math.min(pts, 0) - 5;
    if (!missing.length || a.kind === 'hand') { if (!missing.length) mark(op.step, a.fx ? { points: pts, ...(pts < 0 && { why: downs(scene(), a) }), ...(seen.includes(a.id) ? { again: true, note: 'They had heard this already.' } : {}) } : {}); }
    seen.push(a.id); r.know.push(`did:${a.id}`);
    for (const k of a.set ?? []) if (!r.know.includes(k)) r.know.push(k);
    r.mood = clamp(r.mood + pts);
    if (a.op) operate(w, r, s, a, missing.length > 0);
    if (r.state !== 'open') return;
    if (r.mood < 22) { dropped(w, r, s); return; }
  }
  ranOut(w, r, s);
}

/** The block that did most harm, or the last one when none did. */
const worst = (r: Run) => [...r.marks].filter((m) => (m.points ?? 0) < 0 || m.gap).sort((a, b) => (a.points ?? -4) - (b.points ?? -4))[0]?.step;
export const runCauses = (r: Pick<Run, 'marks'>): Cause[] => [...r.marks].filter((m) => m.points).sort((a, b) => Math.abs(b.points!) - Math.abs(a.points!)).slice(0, 5).map((m) => ({ label: `Step ${m.n}: ${m.text}`, points: m.points }));

export function finish(w: World, r: Run, state: 'ok' | 'failed' | 'boss', end: string, bad?: number) {
  r.state = state; r.end = end; r.on = w.date; if (r.task !== 'lesson' && state !== 'boss') handled(w, r.task, state === 'failed');
  const v = w.sops[r.task]!.versions.find((x) => x.n === r.v)!;
  if (state === 'ok') v.ok++; else if (state === 'boss') v.passed++; else {
    v.failed++; r.bad = bad ?? worst(r);
    if (r.bad !== undefined) v.fails[r.bad] = (v.fails[r.bad] ?? 0) + 1;
    const last = w.seen.sopFailed;
    if (r.task === 'lesson' ? v.failed === 3 : (r.task === 'progress' || r.task === 'absent') && r.mood >= 50 ? false : !last || daysBetween(last, w.date) > 20) addCard(w, 'sopFailed', { rid: r.id, ...(r.sid && { sid: r.sid }) }, runCauses(r));
  }
}
const lastStep = (r: Run) => r.marks[r.marks.length - 1]?.step;
const toPerson = (w: World, r: Run, s: Student) => {
  const d = clamp((r.mood - 58) * 0.16, -6, 4);
  addToFactor(s, `How your team handles “${task(r.task).name.toLowerCase()}”`, d); s.trust = clamp(s.trust + d);
  if (d < -2.5) remember(w, s.mind, 'Your team handled something badly', -4);
};
function lose(w: World, r: Run, s: Student, why: string, bad?: number) {
  s.status = 'left';
  finish(w, r, 'failed', why, bad ?? worst(r));
  log(w, 'students', `${s.name} did not join`, { detail: `${why} ${brief(w, r)}`, causes: [...r.causes, ...runCauses(r)] });
}
/** They have had enough before the steps are over. */
function dropped(w: World, r: Run, s: Student) {
  if (s.status === 'lead') { lose(w, r, s, `${payerOf(s)} stopped answering.`); return; }
  toPerson(w, r, s);
  if (r.task === 'leaving') { finish(w, r, 'failed', `${payerOf(s)} had heard enough and left.`); studentLeaves(w, s, [...r.causes, ...runCauses(r)], 'The talk with your team made it worse.'); return; }
  finish(w, r, 'failed', `${payerOf(s)} is upset.`);
  if (s.status === 'active' && chance(w, 0.5)) addCard(w, 'leaving', { sid: s.id, why: 'unhappy', me: 1 }, runCauses(r));
}
function ranOut(w: World, r: Run, s: Student) {
  const why = task(r.task).ran; r.out = r.task !== 'late' || !!w.ledger.some((e) => e.id === r.eid && !e.paidOn && !e.void);
  if (r.task === 'enquiry' || (r.task === 'trial' && s.status === 'lead')) { lose(w, r, s, `${why}.`, lastStep(r)); return; }
  toPerson(w, r, s);
  if (r.task === 'leaving') { finish(w, r, 'failed', `${why}.`, lastStep(r)); studentLeaves(w, s, [...r.causes, ...runCauses(r)], 'Nobody asked them to stay.'); return; }
  if (r.task === 'late') {
    const e = w.ledger.find((x) => x.id === r.eid), paid = !e || !!e.paidOn || !!e.void;
    finish(w, r, paid ? 'ok' : 'failed', paid ? 'Paid' : `${why}.`, paid ? undefined : worst(r) ?? lastStep(r)); return;
  }
  const good = r.mood >= 60;
  finish(w, r, good ? 'ok' : 'failed', good ? 'They were pleased' : r.mood >= 53 ? 'It changed nothing for them' : 'They did not like it');
}

/** Ask for a decision. Every point comes from a step that was really carried out. */
function decideRun(w: World, r: Run, base: number, extra: Cause[] = []): { ok: boolean; causes: Cause[] } {
  const p = clamp(base + (r.mood - 58) / 60 + extra.reduce((t, c) => t + (c.points ?? 0) / 100, 0), 0.03, 0.92);
  r.odds = p; r.extra = [...(r.extra ?? []), ...extra];
  return { ok: rand(w) < p, causes: [{ label: `Chance it would work: ${Math.round(p * 100)}%` }, ...extra, ...runCauses(r)] };
}
const payIn = (w: World, r: Run, a: number, b: number) => {
  const on = addDays(w.date, randInt(w, a, b)), x = w.scheduled.find((q) => q.def === 'sys:pay' && q.ctx.eid === r.eid);
  if (x) { if (x.on > on) x.on = on; } else later(w, daysBetween(w.date, on), 'sys:pay', { eid: r.eid! });
};
function putIn(w: World, s: Student, blind: boolean, causes: Cause[]): boolean {
  if (!canTeach(w) || !isRegistered(w)) { s.status = 'waiting'; s.waitingSince ??= w.date; return false; }
  // without the level or the time, the place is a guess: the first group with a free chair
  const g = blind ? openGroups(w).find((x) => x.teacher !== -1 && membersOf(w, x.id).length < groupMax(w, x.place)) : bestGroup(w, s);
  if (!g) { s.status = 'waiting'; s.waitingSince ??= w.date; return false; }
  joinGroup(w, s, g.id, causes);
  if (blind && g.part !== s.part) addToFactor(s, 'The wrong time of day', -8);
  return true;
}
function operate(w: World, r: Run, s: Student, a: Act, blind: boolean) {
  const e = w.ledger.find((x) => x.id === r.eid), open = !!e && !e.paidOn && !e.void, me = w.staff.find((x) => x.id === r.staff)!;
  switch (a.op) {
    case 'boss': finish(w, r, 'boss', 'Passed to you'); toBoss(w, r); return;
    case 'end': r.pc = 1e6; return;
    // ---- enquiries ----
    case 'promise': later(w, 90, 'sys:promise', { sid: s.id }); return;
    case 'tenOff': s.price = Math.round(s.price * 0.9 / 10_000) * 10_000; return;
    case 'trial': {
      if (!canTeach(w)) { s.status = 'waiting'; s.waitingSince ??= w.date; finish(w, r, 'ok', 'On the waiting list until your contract allows lessons'); return; }
      const k = decideRun(w, r, 0.64);
      if (!k.ok) { lose(w, r, s, `${payerOf(s)} did not want a trial.`); return; }
      s.trust = clamp(s.trust + (r.mood - 58) * 0.3);
      const know = r.know.filter((x) => !x.startsWith('did:')).join(' ');
      later(w, randInt(w, 2, 4), 'trial', { sid: s.id, know }, [...r.causes, { label: `${me.name} booked it` }]);
      finish(w, r, 'ok', 'Trial booked'); return;
    }
    case 'waitlist': {
      const k = decideRun(w, r, 0.55);
      if (!k.ok) { lose(w, r, s, 'They did not want to wait.'); return; }
      s.status = 'waiting'; s.waitingSince ??= w.date;
      log(w, 'students', `${s.name} joined your waiting list`, { causes: k.causes, tone: 'good' }); finish(w, r, 'ok', 'On the waiting list'); return;
    }
    case 'recommend': case 'refuse':
      s.status = 'left'; if (a.op === 'recommend') w.business.reputation = clamp(w.business.reputation + 1);
      log(w, 'students', `${s.name} did not join`, { detail: a.op === 'recommend' ? `${me.name} sent them to another tutor.` : `${me.name} turned them down.`, causes: r.causes }); finish(w, r, 'ok', a.op === 'recommend' ? 'Sent to another tutor' : 'Turned down'); return;
    case 'half': r.ctx.half = 1; return;
    case 'place': case 'sell': case 'sellplace': {
      const over = clamp((s.budget - s.price) / num(w, 'price.market'), -0.5, 0.15), first = r.know.includes('price') ? [] : [{ label: 'Nobody had told them the price', points: -12 }];
      const k = decideRun(w, r, a.op === 'place' ? 0.26 : 0.42, [{ label: over < 0 ? 'More than they can easily pay' : 'They can afford it', points: Math.round(over * 100) }, ...first]);
      if (!k.ok) { lose(w, r, s, `${payerOf(s)} decided not to join.`); return; }
      s.trust = clamp(s.trust + 5);
      const full = s.price; if (r.ctx.half) s.price = Math.round(s.price / 2);
      const placed = a.op !== 'sell' && putIn(w, s, blind, k.causes);
      if (r.ctx.half && placed) s.price = full; else if (r.ctx.half) { s.price = full; post(w, 'marketing', -Math.round(full / 2), `Half-price first month for ${s.name}`); }
      if (!placed) { s.status = 'waiting'; s.waitingSince ??= w.date; log(w, 'students', `${s.name} wants to join`, { causes: k.causes, tone: 'good' }); if (canTeach(w) && isRegistered(w)) seat(w, s.id, k.causes); }
      finish(w, r, 'ok', placed ? 'Joined a group' : 'Wants to join'); return;
    }
    // ---- money ----
    case 'remind': if (open) payIn(w, r, 1, 6); return;
    case 'push': if (open) payIn(w, r, 0, 2); return;
    case 'delay': { const x = w.scheduled.find((q) => q.def === 'sys:pay' && q.ctx.eid === r.eid); if (x) x.on = addDays(x.on, 5); return; }
    case 'split': if (open) {
      const half = Math.round(e.amount / 2); e.amount -= half; e.paidOn = w.date; e.date = w.date;
      w.scheduled = w.scheduled.filter((x) => !(x.def === 'sys:pay' && x.ctx.eid === e.id));
      const rest = owe(w, 'fees', half, `${s.name}, second half`, { studentId: s.id, dueOn: addDays(w.date, 14) });
      later(w, 14, 'sys:pay', { eid: rest.id });
    } return;
    case 'fine': if (open) e.amount += Math.round(e.amount * 0.05); return;
    case 'pause': if (open && s.status === 'active') { s.status = 'paused'; payIn(w, r, 1, 5); } return;
    // ---- care ----
    case 'catch1': s.progress = clamp(s.progress + 1, 0, 99); return;
    case 'catch3': s.progress = clamp(s.progress + 2.5, 0, 99); return;
    case 'refund': post(w, 'fees', -Math.round(s.price / 6), `Refund to ${s.name}`); return;
    case 'refer': if (s.satisfaction >= 70 && chance(w, 0.12)) later(w, randInt(w, 3, 25), 'enquiry', { trust: 14, source: `${s.name}, a happy student` }, [{ label: `${me.name} asked ${payerOf(s)}` }]); return;
    // ---- leaving ----
    case 'lower': r.ctx.lower = 1; return;
    case 'hold': r.ctx.hold = 1; return;
    case 'free2': r.ctx.free = 1; return;
    case 'goodbye':
      if (r.know.includes('door') && chance(w, r.ctx.why === 'unhappy' ? 0.08 : 0.4)) later(w, randInt(w, 50, 160), 'sys:return', { sid: s.id }, [{ label: 'You parted on good terms' }]);
      toPerson(w, r, s); finish(w, r, 'ok', 'Said goodbye'); studentLeaves(w, s, r.causes, `${me.name} said goodbye.`); return;
    case 'keep': {
      const base = { own: 0.16, summer: 0.3, unhappy: 0.34, price: 0.4 }[String(r.ctx.why ?? 'own') as 'own'];
      const k = decideRun(w, r, base);
      if (!k.ok) { finish(w, r, 'failed', `${payerOf(s)} is leaving anyway.`); studentLeaves(w, s, [...r.causes, ...k.causes], `${me.name} tried to keep them.`); return; }
      if (r.ctx.lower) s.price = Math.round(s.price * 0.85 / 10_000) * 10_000;
      if (r.ctx.free) post(w, 'fees', -Math.round(s.price / 6), `Two free lessons for ${s.name}`);
      if (r.ctx.hold) { s.status = 'paused'; s.nextFeeOn = addDays(w.date, 30); later(w, 30, 'sys:back', { sid: s.id }); } else chargeFee(w, s);
      log(w, 'students', `${s.name} decided to stay`, { causes: k.causes, tone: 'good' }); finish(w, r, 'ok', 'They stay'); return;
    }
  }
}
/** The player's own card for the same situation. */
function toBoss(w: World, r: Run) {
  const by = [...r.causes, { label: 'Your steps say to ask you' }];
  if (r.task === 'enquiry') addCard(w, 'enquiry', { sid: r.sid! }, by);
  else if (r.task === 'trial') addCard(w, 'trial', { sid: r.sid! }, by);
  else if (r.task === 'late') { if (w.ledger.some((e) => e.id === r.eid && !e.paidOn && !e.void)) addCard(w, 'late', { sid: r.sid!, eid: r.eid! }, by); }
  else if (r.task === 'leaving') addCard(w, 'leaving', { ...r.ctx, sid: r.sid! }, by);
  else later(w, 0, 'sys:nudge', { sid: r.sid! }, by);
}

// ---------------- lessons ----------------
/** Runs the lesson steps against the clock, for every student in the room. */
export function runLesson(w: World, g: Group, group: Student[], who: Staff): { each: Map<number, Cause[]>; quality: number } {
  const v = current(w.sops.lesson), each = new Map<number, Cause[]>(group.map((s) => [s.id, []]));
  const skill: Cause = { label: `${who.name.split(' ')[0]}’s teaching skill`, points: (who.skill - 50) * 0.45 };
  const mood: Cause = { label: who.mood >= 55 ? 'A teacher who likes working for you' : 'A teacher who is losing interest', points: (who.mood - 60) * 0.15 };
  for (const list of each.values()) list.push(skill, mood);
  if (!w.sops.lesson?.on || !v?.steps.length) for (const list of each.values()) list.push({ label: 'No lesson steps to follow', points: -8 });
  else {
    const code = compile(v.steps), no = numbers(v.steps), length = w.setup.lessonMinutes, seen: string[] = [];
    const r: Run = { id: newId(w), task: 'lesson', v: v.n, staff: who.id, gid: g.id, from: w.date, on: w.date, pc: 0, mood: 60, min: 0, know: [], marks: [], state: 'open', ctx: {}, causes: [] };
    v.runs++;
    let cut: Step | undefined;
    while (r.pc < code.length && !cut) {
      const op = code[r.pc]!;
      if (op.op === 'jump') { r.pc = op.to; continue; }
      const base = { step: op.step.id, n: no.get(op.step.id)!, date: w.date, text: followed(w, 'lesson', op.step) };
      if (op.op === 'wait') { r.marks.push({ ...base, gap: true, note: 'Nobody can wait for days in a lesson. Skipped.' }); r.pc++; continue; }
      if (op.op === 'if') { const c = asking(w, 'lesson', op.step), yes = !!c && (c.often === undefined ? is({ w, g, group }, c.test) : chance(w, c.often)); r.marks.push({ ...base, note: !c ? `${UNREAD}, so it counted as no.` : yes ? 'Yes' : 'No' }); r.pc = yes ? r.pc + 1 : op.no; continue; }
      const a = doing(w, 'lesson', op.step); r.pc++;
      if (!a) { if (op.step.text) r.marks.push({ ...base, note: `Skipped. ${UNREAD}.` }); continue; }
      if (a.op === 'end') { r.marks.push(base); break; }
      if (r.min + a.min > length) { cut = op.step; r.marks.push({ ...base, gap: true, points: -6, note: `No time left. ${length - r.min} of ${a.min} minutes remained.` }); break; }
      r.min += a.min;
      const again = seen.includes(a.id); seen.push(a.id);
      let sum = 0; const why = new Map<string, { k: string; by: number; who: string[] }>();
      for (const s of group) { const p = again ? Math.min(0, points({ w, s, g, group }, a)) - 4 : points({ w, s, g, group }, a); sum += p; if (p < 0) for (const d of downs({ w, s, g, group }, a)) { const x = why.get(d.k) ?? { ...d, who: [] }; x.who.push(s.name.split(' ')[0]!); why.set(d.k, x); } each.get(s.id)!.push({ label: a.text, points: p * 0.6 }); }
      r.marks.push({ ...base, points: Math.round(sum / group.length), ...(sum < 0 && { why: [...why.values()].map((x) => (x.k && x.who.length < group.length ? x : { k: x.k, by: x.by })) }), ...(again && { again: true, note: 'The second time today.' }) });
    }
    const idle = length - r.min;
    if (cut) for (const l of each.values()) l.push({ label: 'The lesson ran out of time', points: -5 });
    else if (idle > 15) { for (const l of each.values()) l.push({ label: 'The lesson ended early', points: -Math.min(20, idle * 0.25) }); r.marks.push({ step: 0, n: 0, date: w.date, text: `Nothing left to do for ${idle} minutes`, points: -Math.round(Math.min(20, idle * 0.25)), gap: true }); }
    const q = avg([...each.values()].map((l) => quality(l)));
    r.extra = [{ label: 'I am not a strong teacher yet', points: Math.round(skill.points!) }, { label: 'I have lost interest in this job', points: Math.round(mood.points!) }].filter((x) => x.points <= -3);
    // keep one full record for each group
    w.runs = w.runs.filter((x) => !(x.task === 'lesson' && x.gid === g.id)); w.runs.push(r);
    finish(w, r, q >= 58 && !cut ? 'ok' : 'failed', cut ? 'The lesson ran out of time' : q >= 58 ? 'A good lesson' : 'A weak lesson', cut?.id);
  }
  return { each, quality: avg([...each.values()].map((l) => quality(l))) };
}
export const quality = (list: Cause[]) => clamp(60 + list.reduce((t, c) => t + (c.points ?? 0), 0));

// ---------------- hooks from the daily engine ----------------
/** Send a card to the team if they have steps for it. */
export function delegate(w: World, def: string, ctx: Card['ctx'], causes: Cause[]): boolean {
  if (def === 'enquiry') return start(w, 'enquiry', { sid: Number(ctx.sid), causes });
  if (def === 'trial') return start(w, 'trial', { sid: Number(ctx.sid), causes, ctx });
  if (def === 'late') return start(w, 'late', { sid: Number(ctx.sid), eid: Number(ctx.eid), causes });
  if (def === 'leaving' && !ctx.me) return start(w, 'leaving', { sid: Number(ctx.sid), causes, ctx: { why: ctx.why! } });
  return false;
}
export function monthlyReports(w: World) {
  if (!onTask(w, 'progress')) return;
  for (const s of w.students) if (s.status === 'active' && s.joinedOn && daysBetween(s.joinedOn, w.date) >= 20) start(w, 'progress', { sid: s.id });
}

// ---------------- the player's side ----------------
const edit = (w0: World, f: (w: World) => void) => { const w = clone(w0); f(w); return w; };
/** Save steps as a new version. A version that was never used is simply replaced. */
export const saveSop = (w0: World, t: TaskId, list: Step[]) => edit(w0, (w) => {
  const sop = (w.sops[t] ??= { on: false, use: 0, versions: [] }), last = sop.versions[sop.versions.length - 1];
  if (last && !last.runs) { last.steps = list; last.from = w.date; last.fails = {}; sop.use = last.n; return; }
  const n = (last?.n ?? 0) + 1;
  sop.versions.push({ n, from: w.date, steps: list, runs: 0, ok: 0, failed: 0, passed: 0, fails: {} }); sop.use = n;
  log(w, 'team', `New steps for “${task(t).name.toLowerCase()}”`, { detail: `Version ${n}.` });
});
/** Switching a task on for the first time uses the ready steps. */
export const switchSop = (w0: World, t: TaskId, on: boolean) => edit(w0, (w) => turn(w, t, on));
export const turn = (w: World, t: TaskId, on: boolean) => { if (on && !w.sops[t]) w.sops[t] = { on: false, use: 1, versions: [{ n: 1, from: w.date, steps: basic(w, t), runs: 0, ok: 0, failed: 0, passed: 0, fails: {} }] }; const s = w.sops[t]; if (s) s.on = on && !!current(s)?.steps.length; };
export const pickVersion = (w0: World, t: TaskId, n: number) => edit(w0, (w) => { const s = w.sops[t]; if (s?.versions.some((v) => v.n === n)) { s.use = n; log(w, 'team', `Back to version ${n} of “${task(t).name.toLowerCase()}”`); } });
export const handIn = (w0: World, keys: string[]) => edit(w0, (w) => { w.asked = [...new Set([...(w.asked ?? []), ...keys])]; });
export type { Role, TaskId };
