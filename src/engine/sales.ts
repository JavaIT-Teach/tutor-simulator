/**
 * The sales department. Account representatives look after students: they win over people who went cold, keep those who study here,
 * and send somebody to a closer branch or to a teacher who suits them better. The head of sales decides how many students one of them can carry.
 * Every number here is a GUESS.
 */
import type { Cause, Staff, Student, World } from './types';
import { handled } from './auto';
import { offerSeat } from './arrange';
import { freeSeats } from './advice';
import { activeStudents, addToFactor, allSites, branches, canAdvertise, canTeach, clamp, clone, districtName, farFrom, inOffice, isRegistered, on, log, membersOf, money, monthlyPicture, num, openGroups, per, rand, siteOf, teachers, waiting } from './core';
import { daysBetween } from './dates';
import { standing } from './market';
import { movePerson, placesFor } from './places';
import { enquiry, roomToGrow } from './sim';
import { hiring, hireBlock, offers } from './staff';
import { seek } from './leaders';

const first = (s: Staff) => s.name.split(' ')[0]!;
const since = (w: World, d?: string) => (d ? daysBetween(d, w.date) : 999);
/** The same two people always get on equally well. From 0 to 1. */
const luck = (a: number, b: number) => { const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x); };

// ---------------- who looks after whom ----------------
export const reps = (w: World) => w.staff.filter((s) => s.role === 'assistant');
/** The branch they work in. A branch that has closed counts as the first place. */
export const repPlace = (w: World, s: Staff) => (allSites(w).includes(s.at) ? s.at : undefined);
export const repsAt = (w: World, at?: number) => reps(w).filter((s) => repPlace(w, s) === at);
/** Where a student has lessons. Nothing for people online or without a group. */
export const branchOf = (w: World, s: Student): { at?: number } | undefined => { const g = s.status === 'active' || s.status === 'paused' ? w.groups.find((x) => x.id === s.groupId && !x.closedOn) : undefined; return g?.place === 'room' ? { at: g.at } : undefined; };
const mine = (s: Student) => s.status !== 'left';
/** Counted in one go, because this is asked for everybody. */
export const loads = (w: World) => { const n = new Map<number, number>(); for (const s of w.students) if (s.rep !== undefined && mine(s)) n.set(s.rep, (n.get(s.rep) ?? 0) + 1); return n; };
export const clients = (w: World, id: number) => w.students.filter((s) => s.rep === id && mine(s));

/** How many students this person can really carry before the work gets sloppy. Hidden. */
const strength = (w: World, s: Staff) => num(w, 'sales.load') * (s.hours ?? num(w, 'staff.assistantHours')) / num(w, 'staff.assistantHours') * (0.7 + (s.warm * 1.4 + s.skill * 0.6) / 2 / 100 * 0.6);
/** The most students for one person: what the head of sales thinks, or your own rule without one. A weak head guesses badly. */
export function limitOf(w: World, s: Staff): number {
  const h = w.staff.find((x) => x.role === 'sales'), flat = num(w, 'sales.load') * (s.hours ?? num(w, 'staff.assistantHours')) / num(w, 'staff.assistantHours');
  const n = h ? strength(w, s) * (1 + (luck(h.id, s.id) - 0.5) * (1 - h.skill / 100)) : flat; return Math.max(5, Math.round(n / 5) * 5);
}
/** Above 1 they carry more than they can. */
const count = (w: World, s: Staff, n?: Map<number, number>) => (n ? n.get(s.id) ?? 0 : clients(w, s.id).length);
export const strain = (w: World, s: Staff, n?: Map<number, number>) => count(w, s, n) / strength(w, s);

// ---------------- where their hours go ----------------
export const hoursOf = (w: World, s: Staff) => (s.hours ?? num(w, 'staff.assistantHours')) * 60;
/** Everyday messages, calls and payments for their own students. With a full list it takes most of the week, and a strong person is faster. */
export const careMinutes = (w: World, s: Staff, n?: Map<number, number>) => Math.round(hoursOf(w, s) * num(w, 'sales.care') / 100 * strain(w, s, n) + (on(w, 'calls') ? count(w, s, n) * 0.6 : 0));
/** What is left for problems, new people and finding students. */
export const taskRoom = (w: World, s: Staff, n?: Map<number, number>) => Math.max(0, hoursOf(w, s) - careMinutes(w, s, n));
/** Last week, or this one so far for somebody who has just started. */
export const weekOf = (w: World, s: Staff) => s.week ?? { care: careMinutes(w, s), tasks: s.minutes, find: 0 };

/** Share of their hours that were full last week. More than 1 is overtime. */
export const busyOf = (w: World, s: Staff) => { const t = weekOf(w, s); return (t.care + t.tasks + t.find) / hoursOf(w, s); };

/** Give a student somebody in their own branch. People stay with the one they know if they can. */
export function repFor(w: World, s: Student): Staff | undefined {
  const all = reps(w); if (!all.length) { delete s.rep; return undefined; }
  const b = branchOf(w, s), now = all.find((x) => x.id === s.rep), near = b ? repsAt(w, b.at) : [];
  if (now && (!b || repPlace(w, now) === b.at || !near.length)) return now;
  const n = loads(w), room = (x: Staff) => (n.get(x.id) ?? 0) / limitOf(w, x), far = (x: Staff) => (b ? 0 : Math.min(2, farFrom(w, s, repPlace(w, x))) * 0.15);
  const best = (near.length ? near : all).map((x) => ({ x, v: room(x) + far(x) })).sort((p, q) => p.v - q.v)[0]!.x; s.rep = best.id; return best;
}
function shareOut(w: World) {
  const all = reps(w), n = new Map(all.map((x) => [x.id, 0])), most = new Map(all.map((x) => [x.id, limitOf(w, x)]));
  const list = w.students.filter(mine), over: Student[] = [];
  for (const s of list) { const x = all.find((k) => k.id === s.rep), b = branchOf(w, s); if (x && n.get(x.id)! < most.get(x.id)! && (!b || repPlace(w, x) === b.at)) n.set(x.id, n.get(x.id)! + 1); else over.push(s); }
  const fill = (x: Staff) => n.get(x.id)! / most.get(x.id)!;
  for (const s of over) {
    if (!all.length) { delete s.rep; continue; }
    const b = branchOf(w, s), here = b ? all.filter((x) => repPlace(w, x) === b.at) : all, x = (here.length ? here : all).reduce((a, k) => (fill(k) < fill(a) ? k : a)); s.rep = x.id; n.set(x.id, n.get(x.id)! + 1);
  }
}
export const moveRep = (w0: World, id: number, at?: number): World => { const w = clone(w0), s = w.staff.find((x) => x.id === id); if (!s || s.role !== 'assistant') return w0; if (at) s.at = at; else delete s.at; shareOut(w); log(w, 'team', `${s.name} works in ${districtName(siteOf(w, at).base)} now`); return w; };

// ---------------- what the department needs ----------------
/** Branches nobody looks after. */
export const lonely = (w: World) => branches(w).filter((at) => !repsAt(w, at).length);
export interface RepNeed { at?: number; why: string; full: boolean }
/** Why one more account representative is needed, if one is. Only once there is a first one. */
export function repNeed(w: World): RepNeed | undefined {
  if (!reps(w).length) return undefined;
  const empty = lonely(w)[0], bare = lonely(w).length > 0; if (bare) return { at: empty, why: `No account rep in ${districtName(siteOf(w, empty).base)}`, full: false };
  for (const at of [...new Set(reps(w).map((s) => repPlace(w, s)))]) {
    const l = repsAt(w, at), n = l.reduce((t, s) => t + clients(w, s.id).length, 0), most = l.reduce((t, s) => t + limitOf(w, s), 0);
    if (n > most) { const s = [...l].sort((a, b) => clients(w, b.id).length / limitOf(w, b) - clients(w, a.id).length / limitOf(w, a))[0]!; return { at, why: `${first(s)} has ${clients(w, s.id).length} students. The limit is ${limitOf(w, s)}`, full: true }; }
  }
  const late = since(w, w.seen.overtime) < 14 && reps(w).every((s) => since(w, s.from) > 14); return late ? { at: repPlace(w, reps(w)[0]!), why: `${first(reps(w)[0]!)} works overtime`, full: false } : undefined;
}
/** The head of sales, or the HR director, puts people where they are missing, then gives longer hours, then hires. */
function staffing(w: World) {
  const head = inOffice(w, 'sales'), by = head ?? inOffice(w, 'hr'); if (!by || !reps(w).length || w.leave?.reps === false) return;
  for (const at of lonely(w)) {
    const s = reps(w).filter((x) => { const p = repPlace(w, x); return repsAt(w, p).length > 1 || !branches(w).includes(p); }).sort((a, b) => clients(w, a.id).length - clients(w, b.id).length)[0]; if (!s) break;
    if (at) s.at = at; else delete s.at; const text = `${s.name} works in ${districtName(siteOf(w, at).base)} now`; log(w, 'team', text, { detail: `${first(by)} arranged it. Every branch needs an account rep.` }); handled(w, 'spread', false, text);
  }
  const net = monthlyPicture(w).net, full = num(w, 'staff.assistantHours'), tired = reps(w).filter((s) => (s.hours ?? full) < full && clients(w, s.id).length > limitOf(w, s)).sort((a, b) => clients(w, b.id).length - clients(w, a.id).length).slice(0, 3); let left = net;
  for (const s of tired) { const to = Math.min(full, s.hours! * 2), k = to / s.hours!, more = Math.round(s.wage * (k - 1)); if (left < more) break; left -= more; s.wage += more; if (to < full) s.hours = to; else delete s.hours; handled(w, 'hours', false, `${s.name}: ${to} hours a week now`); log(w, 'team', `${s.name} works ${to} hours a week now`, { detail: `${first(by)} asked them, because they had too many students. They earn ${money(s.wage)} ${per('assistant')}.` }); }
  const n = repNeed(w), wage = offers(w, 'assistant')[1]!; if (!n || tired.length || hiring(w) || hireBlock(w, 'assistant') || left < wage) return;
  // the HR director finds teachers too, so the head of sales looks for their own people
  if (head) seek(w, 'assistant', head, n.at);
}

// ---------------- the daily work ----------------
export type Focus = 'find' | 'both' | 'keep';
export const focusOf = (w: World): Focus => w.sales ?? 'both';
export const setFocus = (w0: World, f: Focus): World => { const w = clone(w0); w.sales = f; return w; };
/** How well somebody does this work today. About -0.6 to 0.4. */
const form = (w: World, s: Staff) => { const h = inOffice(w, 'sales'); return (s.warm * 1.4 + s.skill * 0.6 - 116) / 200 + (h ? (h.skill - 50) * 0.002 : 0) - clamp((strain(w, s) - 1) * 0.5, 0, 0.35); };
/** What changes the chance when this person talks to this student. */
export function repMods(w: World, x: Staff, s: Student): { label: string; add: number }[] {
  if (x.role !== 'assistant') return [];
  const b = branchOf(w, s), over = strain(w, x) - 1, h = inOffice(w, 'sales'), out: { label: string; add: number }[] = [];
  if (over > 0) out.push({ label: `${first(x)} has too many students`, add: -clamp(over * 0.4, 0, 0.25) });
  if (b && branches(w).includes(b.at) && !repsAt(w, b.at).length) out.push({ label: 'No account rep in their branch', add: -0.1 });
  if (s.rep === x.id && since(w, s.joinedOn) < 900 && since(w, s.joinedOn) > 60) out.push({ label: `${first(x)} knows them`, add: 0.05 });
  if (focusOf(w) !== 'both' && s.status === 'active') out.push(focusOf(w) === 'keep' ? { label: 'Your reps have time for students', add: 0.06 } : { label: 'Your reps are busy finding people', add: -0.06 });
  if (h && h.skill >= 60) out.push({ label: `${first(h)} trains them well`, add: (h.skill - 50) * 0.002 });
  return out;
}
/** People who asked once and never came. */
export const cold = (w: World) => w.students.filter((s) => s.status === 'left' && !s.joinedOn && (s.called ?? 0) < 2 && since(w, s.askedOn) >= 21 && since(w, s.askedOn) <= 270);
/** The hours that are left go into finding people. Returns the minutes they really used. */
function sell(w: World, x: Staff, list: Student[]): number {
  if (!canTeach(w) || !isRegistered(w) || waiting(w).length > 8 + freeSeats(w)) return 0;
  const left = Math.max(0, taskRoom(w, x) - x.minutes), free = left / hoursOf(w, x), push = { find: 1.6, both: 1, keep: 0.4 }[focusOf(w)], calls = list.length, good = form(w, x), at = repPlace(w, x);
  for (let i = Math.round(left / 240 * push); i > 0 && list.length; i--) {
    const near = list.findIndex((s) => farFrom(w, s, at) === 0), s = list.splice(near < 0 ? 0 : near, 1)[0]!, k = w.students.indexOf(s), again = { ...s, factors: { ...s.factors }, mind: { ...s.mind }, called: (s.called ?? 0) + 1 };
    // people who left are shared with older copies of the world, so a changed one is always a new one
    w.students[k] = again; if (rand(w) >= clamp(0.09 + good * 0.2 + (s.trust - 50) * 0.002, 0.02, 0.3)) continue;
    Object.assign(again, { status: 'waiting', waitingSince: w.date, askedOn: w.date, rep: x.id, price: w.business.price }); delete again.groupId; handled(w, 'cold');
    log(w, 'students', `${s.name} is interested again`, { detail: `${first(x)} called them.`, tone: 'good' }); offerSeat(w, again, [{ label: `${first(x)} called them again` }]);
  }
  const spent = Math.round(left * Math.min(1, push)); if (!canAdvertise(w)) return Math.min(spent, (calls - list.length) * 20);
  // new people: messages to followers, or a table near the branch, whichever works better
  const online = Math.min(0.45, 0.08 + w.business.audience / 4000), street = 0.06 + standing(w, siteOf(w, at).base) / 260, away = online > street;
  // one good chance for every 20 hours of the contract
  for (let k = Math.max(1, Math.round(hoursOf(w, x) / 1200)); k > 0; k--) if (rand(w) < Math.max(online, street) * (0.2 + free) * push * (1 + good) * roomToGrow(w)) { handled(w, 'found'); enquiry(w, away ? 'An account rep wrote to them' : 'An account rep met them near your branch', -4, [{ label: away ? `${first(x)} answered them online` : `${first(x)} talked to people near ${districtName(siteOf(w, at).base)}` }], { via: away ? 'follow' : 'outreach', ...(!away && { district: siteOf(w, at).base }) }); }
  return spent;
}

// ---------------- a better branch, a better teacher ----------------
/** How well a teacher suits a student. Most people want warmth, some want results first. */
export const suits = (s: Student, t: Staff) => (s.mind.priority === 'results' ? t.skill : t.warm) * 0.6 + luck(s.id, t.id) * 40;
const teacherNow = (w: World, s: Student) => { const id = w.groups.find((g) => g.id === s.groupId)?.teacher; return teachers(w).find((t) => t.id === id); };
/** Does this student still want somebody else? */
export const wantsTeacher = (w: World, s: Student) => s.status === 'active' && s.dislikes !== undefined && w.groups.find((g) => g.id === s.groupId)?.teacher === s.dislikes;
/** How many steps of travel another branch would save them. */
const saves = (w: World, s: Student) => { const b = s.status === 'active' ? branchOf(w, s) : undefined; if (!b) return 0; const now = farFrom(w, s, b.at); return now < 2 ? 0 : now - Math.min(...branches(w).map((at) => farFrom(w, s, at)), now); };
export const wantsBranch = (w: World, s: Student) => saves(w, s) >= 2;
/** Now and then somebody finds out that they do not get on with their teacher. */
function grumble(w: World) {
  if (teachers(w).length < 2) return;
  for (const s of activeStudents(w)) { if (s.dislikes !== undefined && !wantsTeacher(w, s)) delete s.dislikes; const t = teacherNow(w, s); if (!t || s.dislikes !== undefined || since(w, s.joinedOn) < 21 || suits(s, t) >= 34 || rand(w) >= 0.05) continue; s.dislikes = t.id; addToFactor(s, 'They do not get on with their teacher', -7); }
}
/** Offer a place that solves the problem. Undefined when there is none, otherwise whether they said yes. */
export function refer(w: World, x: Staff, s: Student): boolean | undefined {
  const t = teacherNow(w, s), g = openGroups(w).find((k) => k.id === s.groupId), no = wantsTeacher(w, s), far = wantsBranch(w, s); if (!g || (!no && !far)) return undefined;
  const now = g.place === 'room' ? farFrom(w, s, g.at) : 0;
  const p = placesFor(w, s).filter((k) => {
    if (!k.gid || (k.part !== s.part && k.part !== g.part) || (k.place === 'online' && !s.onlineOk && g.place !== 'online') || membersOf(w, k.gid).some((m) => Math.abs(m.level - s.level) > 1)) return false;
    const n = teachers(w).find((y) => y.id === k.teacher), trip = k.place === 'room' ? farFrom(w, s, k.at) : 0;
    return no ? k.teacher !== g.teacher && (!n || !t || suits(s, n) >= suits(s, t) + 10) && trip <= now + 1 : k.place === 'room' && trip <= now - 2 && (!n || suits(s, n) >= 34);
  }).sort((a, b) => b.fit - a.fit)[0]; if (!p) return undefined;
  const ok = movePerson(w, s, p, first(x), [no ? { label: 'They asked for another teacher', add: 0.25 } : { label: 'Much closer to their home', add: 0.15 }]);
  const n = teachers(w).find((y) => y.id === p.teacher); if (ok) { if (no) { delete s.dislikes; addToFactor(s, 'A teacher who suits them better', 8); } else addToFactor(s, 'A branch closer to home', 5); repFor(w, s); }
  x.minutes += 20; handled(w, no ? 'newTeacher' : 'newBranch', false, ok ? `${s.name}: now ${no ? `with ${n ? first(n) : 'you'}` : `in ${districtName(siteOf(w, p.at).base)}`}` : undefined); return ok;
}
function care(w: World, x: Staff) {
  if (w.leave?.refer === false) return;
  const list = clients(w, x.id).filter((s) => since(w, s.movedAsk) >= 30 && (wantsTeacher(w, s) || wantsBranch(w, s))).sort((a, b) => a.satisfaction - b.satisfaction); let done = 0;
  for (const s of list.slice(0, 6)) { if (refer(w, x, s) !== undefined) done++; if (done >= { find: 1, both: 2, keep: 4 }[focusOf(w)]) break; }
}
/** Once a week. */
export function salesWeek(w: World) {
  staffing(w); shareOut(w); grumble(w);
  const list = cold(w).sort((a, b) => b.trust - a.trust);
  for (const x of reps(w)) {
    if (x.offUntil && x.offUntil >= w.date) { x.week = { care: 0, tasks: x.minutes, find: 0 }; continue; }
    care(w, x); const find = w.leave?.enquiry !== false ? sell(w, x, list) : 0, base = careMinutes(w, x);
    // told to keep students, they give them the hours that would go into finding new ones
    const extra = focusOf(w) === 'keep' ? Math.max(0, taskRoom(w, x) - x.minutes - find) : 0; x.week = { care: base + extra, tasks: x.minutes, find };
  }
}

/** The whole department, for the Team page. */
export function salesView(w: World) {
  const act = activeStudents(w);
  const time = reps(w).map((s) => weekOf(w, s)), sum = (k: 'care' | 'tasks' | 'find') => time.reduce((n, t) => n + t[k], 0);
  return { time: { care: sum('care'), tasks: sum('tasks'), find: sum('find') }, head: w.staff.find((s) => s.role === 'sales'), people: reps(w).map((s) => ({ s, n: clients(w, s.id).length, most: limitOf(w, s), town: districtName(siteOf(w, repPlace(w, s)).base) })), lonely: lonely(w), cold: cold(w).length, teacher: act.filter((s) => wantsTeacher(w, s)).length, branch: act.filter((s) => wantsBranch(w, s)).length };
}
export const repAdvice = (w: World, wage: number): Cause | undefined => { const n = repNeed(w); return n && monthlyPicture(w).net > wage ? { label: n.why } : undefined; };
