/** What your team does by itself. How well it goes depends on who you hired, how they feel and who they talk to. */
import type { Card, Cause, Job, Staff, Student, World } from './types';
import { JOBS, addToFactor, branches, canTeach, clamp, pick, siteOf, inOffice, log, num, onTask, randInt, waiting } from './core';
import { addDays, daysBetween } from './dates';
import { handled, seat } from './auto';
import { roll } from './effects';
import { remember } from './people';
import { placesFor } from './places';
import { chargeFee, later, newCard, studentLeaves } from './sim';
import { freeSeats } from './advice';
import { DECK } from './deck';
import { onDuty, solve } from './duty';
import { loads, refer, repFor, repMods, taskRoom } from './sales';

/** Work that can wait: it only gets the hours that are left. Everything else is done anyway, in overtime. */
const SPARE: Partial<Record<Job, number>> = { progress: 0.7, absent: 1 };
/** Minutes a week for single tasks. An account rep needs the rest for everyday contact with their students. */
const limit = (w: World, s: Staff) => Math.max(1, taskRoom(w, s));
/** Who can do this today? */
export function worker(w: World, t: Job, s?: Student): Staff | undefined {
  if (!onTask(w, t)) return undefined;
  const role = JOBS[t];
  const own = s && role === 'assistant' ? repFor(w, s) : undefined;
  const n = role === 'assistant' ? loads(w) : undefined, most = new Map<Staff, number>(), room = (x: Staff) => { let m = most.get(x); if (m === undefined) most.set(x, m = Math.max(1, taskRoom(w, x, n))); return m; };
  const list = w.staff.filter((s) => s.role === role && (!s.offUntil || s.offUntil < w.date) && (role === 'teacher' || s.minutes < room(s) * (SPARE[t] ?? 99))).sort((a, b) => a.minutes / room(a) - b.minutes / room(b)); return own && list.includes(own) && (own.minutes < room(own) || list[0]!.minutes >= room(list[0]!)) ? own : list[0];
}
/** Count the minutes. Past their hours people get tired of the job, and you hear that you need one more. */
function spend(w: World, x: Staff, t: Job) { x.minutes += MINUTES[t]; if (x.role === 'assistant' && x.minutes > limit(w, x)) { x.mood = clamp(x.mood - 0.5); w.seen.overtime = w.date; } }
const since30 = (w: World, s: Student) => !s.movedAsk || daysBetween(s.movedAsk, w.date) >= 30;
const first = (s: Staff) => s.name.split(' ')[0]!;
/** Minutes for each piece of work. Guesses. */
const MINUTES: Record<Job, number> = { enquiry: 20, trial: 50, late: 6, absent: 8, progress: 5, leaving: 25, goal: 15 };
/** 0 is somebody ordinary. About -0.4 to 0.4. Talking to people is mostly warmth; a trial is half teaching. */
const good = (x: Staff, t: Job) => ((t === 'trial' ? x.warm + x.skill : x.warm * 1.4 + x.skill * 0.6) / 2 - 58) / 100;
const how = (x: Staff, t: Job, weight: number) => [
  { label: `${first(x)} is ${good(x, t) >= 0 ? 'good' : 'not strong'} at this`, add: good(x, t) * weight },
  { label: x.mood >= 55 ? `${first(x)} likes the job` : `${first(x)} is losing interest`, add: (x.mood - 60) * 0.002 }];
const trust = (s: Student, weight = 0.003) => ({ label: 'How much they trusted you before', add: (s.trust - 50) * weight });
const wait = (w: World, s: Student) => { s.status = 'waiting'; s.waitingSince ??= w.date; };

/** Send something that came up to the team. Returns false when it stays with the player. */
export function delegate(w: World, def: string, ctx: Card['ctx'], causes: Cause[]): boolean {
  if (def === 'goal' || def === 'missed') return afterTest(w, def, ctx, causes);
  if (def === 'late' && (ctx.me || !worker(w, 'late')) && collects(w, ctx, causes)) return true;
  if (ctx.me || !['enquiry', 'trial', 'late', 'leaving'].includes(def)) return false;
  const t = def as Job, s = w.students.find((k) => k.id === ctx.sid), x = worker(w, t, s);
  if (!x || !s) return false;
  spend(w, x, t);
  ({ enquiry, trial, late, leaving } as Record<string, (w: World, x: Staff, s: Student, causes: Cause[], ctx: Card['ctx']) => void>)[t]!(w, x, s, causes, ctx);
  return true;
}
/** A little better or worse than you would be, depending on who asks. */
export const helper = (w: World, c: Card) => { const x = w.staff.find((s) => s.id === c.ctx.wid); return x ? [{ label: `${first(x)} is ${good(x, 'goal') >= 0 ? 'good' : 'not strong'} at this`, add: good(x, 'goal') * 0.4 }] : []; };
/** The test is over. The account rep celebrates or comforts, and asks them to stay. New people first while there are free places, otherwise a new goal. */
function afterTest(w: World, def: 'goal' | 'missed', ctx: Card['ctx'], causes: Cause[]): boolean {
  const s = w.students.find((k) => k.id === ctx.sid), x = worker(w, 'goal', s); if (!x || !s) return false;
  spend(w, x, 'goal'); const id = def === 'missed' ? 'again' : freeSeats(w) > 2 && waiting(w).length < 4 ? 'friends' : 'next';
  const r = DECK[def]!.resolve(w, newCard(w, def, { ...ctx, wid: x.id }, causes), id), stays = s.status === 'active';
  log(w, 'team', `${first(x)} spoke with ${s.name} after the test`, { detail: stays ? `They stay. Next: ${s.goal}.` : 'They finish here.', causes: r.causes }); handled(w, def, def === 'missed' && !stays, def === 'missed' && !stays ? `${s.name}: failed the test and left` : undefined);
  return true;
}
/** Money that a reminder did not bring. The account rep agrees two smaller payments, or the finance manager when the account rep has no hours left. */
function collects(w: World, ctx: Card['ctx'], causes: Cause[]): boolean {
  const x = worker(w, 'late'); if (w.leave?.debts === false || (!x && !inOffice(w, 'finance')) || !w.students.some((s) => s.id === ctx.sid)) return false;
  if (x) spend(w, x, 'late');
  DECK.late!.resolve(w, newCard(w, 'late', ctx, causes), 'half'); handled(w, 'debts'); return true;
}
function lost(w: World, t: Job, s: Student, note: string, causes: Cause[]) {
  s.status = 'left'; handled(w, t, true, `${s.name}: ${note}`);
  log(w, 'students', `${s.name} did not join`, { detail: `${note}.`, causes });
}
function enquiry(w: World, x: Staff, s: Student, causes: Cause[]) {
  const book = canTeach(w) && placesFor(w, s).some((p) => p.gid && p.part === s.part && p.fit >= 10 && (p.place === 'room' || s.onlineOk));
  const r = roll(w, book ? 0.76 : 0.68, [...how(x, 'enquiry', 0.5), ...repMods(w, x, s), trust(s)]), why = [...causes, ...r.causes];
  if (!r.ok) { lost(w, 'enquiry', s, book ? `did not want the trial ${first(x)} offered` : `did not want to wait for a place`, why); return; }
  s.trust = clamp(s.trust + 1 + good(x, 'enquiry') * 8); handled(w, 'enquiry');
  if (book) { later(w, randInt(w, 2, 4), 'trial', { sid: s.id }, [...causes, { label: `${first(x)} booked it` }]); return; }
  wait(w, s); log(w, 'students', `${s.name} joined your waiting list`, { causes: why, tone: 'good' });
}
function trial(w: World, x: Staff, s: Student, causes: Cause[]) {
  const over = clamp((s.budget - s.price) / num(w, 'price.market'), -0.5, 0.15);
  const r = roll(w, 0.58, [...how(x, 'trial', 0.4), { label: over < 0 ? 'More than they can easily pay' : 'They can afford it', add: over }, trust(s)]), why = [...causes, ...r.causes];
  if (!r.ok) { lost(w, 'trial', s, `did not join after the trial with ${first(x)}`, why); return; }
  s.trust = clamp(s.trust + 5); wait(w, s); handled(w, 'trial');
  log(w, 'students', `${s.name} wants to join`, { causes: why, tone: 'good' }); seat(w, s.id, r.causes);
}
/** A reminder first. If the money has still not come after a week, it is your decision. */
function late(w: World, x: Staff, s: Student, causes: Cause[], ctx: Card['ctx']) {
  const r = roll(w, 0.78, how(x, 'late', 0.4)), pay = w.scheduled.find((q) => q.def === 'sys:pay' && q.ctx.eid === ctx.eid), on = addDays(w.date, randInt(w, 1, 6));
  handled(w, 'late', !r.ok, r.ok ? undefined : `${s.name}: the reminder did not work`);
  if (r.ok) { if (!pay) later(w, daysBetween(w.date, on), 'sys:pay', { eid: ctx.eid! }); else if (pay.on > on) pay.on = on; }
  else later(w, 7, 'late', { ...ctx, me: 1 }, [...causes, { label: `${first(x)} reminded them once` }]);
}
function leaving(w: World, x: Staff, s: Student, causes: Cause[], ctx: Card['ctx']) {
  // a move across the city is no reason to stop when there is a branch near the new home
  const town = causes.some((c) => /another part of the city/.test(c.label)) && branches(w).length > 1; if (town) s.district = siteOf(w, pick(w, branches(w))).base;
  if (w.leave?.refer !== false && since30(w, s) && refer(w, x, s)) { handled(w, 'leaving'); chargeFee(w, s); log(w, 'students', `${s.name} decided to stay`, { detail: town ? 'They study closer to their new home now.' : 'Their account rep solved the problem.', causes, tone: 'good' }); return; }
  const base = { own: 0.27, summer: 0.72, unhappy: 0.45, price: 0.52 }[String(ctx.why ?? 'own')] ?? 0.3;
  const r = roll(w, base, [...how(x, 'leaving', 0.4), ...repMods(w, x, s), trust(s, 0.004)]), why = [...causes, ...r.causes];
  if (!r.ok) { handled(w, 'leaving', true, `${s.name}: left`); studentLeaves(w, s, why, `${first(x)} tried to keep them.`); return; }
  handled(w, 'leaving');
  if (ctx.why === 'summer') { s.status = 'paused'; s.nextFeeOn = addDays(w.date, 30); later(w, 30, 'sys:back', { sid: s.id }); } else chargeFee(w, s);
  log(w, 'students', `${s.name} decided to stay`, { causes: why, tone: 'good' });
}
/** A small kindness, or a small annoyance. */
const touch = (w: World, x: Staff, s: Student, label: string, by: number) => { const d = clamp(by + good(x, 'absent') * 5, -3, 4); addToFactor(s, label, d); s.trust = clamp(s.trust + d); if (d < -1.5) remember(w, s.mind, 'Your team was careless with them', -3); return d; };
/** Two missed lessons in a row. */
export function missed(w: World, s: Student) {
  const x = worker(w, 'absent', s); if (!x) return;
  x.minutes += MINUTES.absent; const d = touch(w, x, s, 'Your account rep asked after them', 2.6); handled(w, 'absent', d < 0, d >= 0 ? undefined : `${s.name}: felt scolded for missing lessons`);
}
/** Cards that were waiting for you although the team can do them now. */
export function handOver(w0: World): World {
  const mine = (c: Card) => !!onDuty(w0, c) || (!!worker(w0, 'goal') && ['goal', 'missed', 'queue'].includes(c.def)); if (!w0.inbox.some(mine)) return w0;
  const w = structuredClone(w0);
  for (const c of w.inbox.filter(mine)) if (c.def === 'queue' ? w.leave?.place !== false && w.staff.some((s) => s.role === 'teacher') : onDuty(w, c) ? solve(w, c) : delegate(w, c.def, c.ctx, c.causes)) w.inbox = w.inbox.filter((x) => x !== c);
  return w;
}
/** On the 26th, a few words about the students, the least happy first. It never takes more than half of the hours. */
export function monthlyReports(w: World) {
  let n = 0, sour = 0;
  for (const s of w.students.filter((k) => k.status === 'active' && k.joinedOn && daysBetween(k.joinedOn, w.date) >= 20).sort((a, b) => a.satisfaction - b.satisfaction)) { const x = worker(w, 'progress', s); if (!x) break; x.minutes += MINUTES.progress; n++; if (touch(w, x, s, 'Progress reports', 0.7) < 0) sour++; }
  if (n) handled(w, 'progress', sour * 2 > n, sour * 2 <= n ? undefined : 'Progress reports: families found them cold');
}

/** What a hired teacher brings to every lesson. */
export const teacherParts = (x: Staff): Cause[] => [{ label: 'A prepared teacher', points: 8 }, { label: `${first(x)}’s teaching skill`, points: (x.skill - 50) * 0.45 }, { label: x.mood >= 55 ? 'A teacher who likes working for you' : 'A teacher who is losing interest', points: (x.mood - 60) * 0.15 }];
