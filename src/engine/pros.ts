/** The professionals a growing practice needs, and when each one starts to pay. The game suggests them when the time comes. */
import type { Card, CardView, Result, Role, World } from './types';
import { hireAdvice, teacherNeed, type Advice } from './advice';
import { agencyAdvice, agencyBlock, hireAgency } from './chain';
import { supportShort, unhelped } from './support';
import {  startHours, ROLES, activeStudents, branches, clamp, districtName, inOffice, isRegistered, managerOf, money, monthlyPicture, num, per, siteOf, week } from './core';
import { daysBetween } from './dates';
import { couldFind } from './finance';
import { setFiles } from './office';
import { addCard } from './sim';
import { hireBlock, hiring, lookFor, offers } from './staff';
import { repNeed } from './sales';
import { siteMoney } from './sites';

export type ProId = Role | 'accountant' | 'agency';
export interface Pro { id: ProId; name: string; state: 'have' | 'now' | 'later'; /** What it takes, in a few words. */ note: string; /** How close you are, 0 to 1. */ near: number; at?: number }
const ORDER: ProId[] = ['accountant', 'assistant', 'teacher', 'support', 'sales', 'manager', 'marketing', 'head', 'hr', 'finance', 'agency'];
export const proName = (id: ProId) => (id === 'accountant' ? 'Accountant' : id === 'agency' ? 'Expansion agency' : ROLES[id].name);
export const hoursOf = (w: World, r: Role) => (r === 'assistant' && !w.staff.some((s) => s.role === r) ? startHours(w) : undefined);
/** The verdict on hiring one at the usual pay. */
const usualAdvice = (w: World, r: Role, at?: number): Advice => hireAdvice(w, r, offers(w, r, hoursOf(w, r))[1]!, hoursOf(w, r), at);
function look(w: World, id: ProId, net = monthlyPicture(w).net): Pro {
  const n = activeStudents(w).length;
  const base = { id, name: proName(id) };
  if (id === 'accountant') { if (w.law.files === 'accountant' || w.staff.some((s) => s.role === 'finance')) return { ...base, state: 'have', note: '', near: 1 }; const now = isRegistered(w) && (n >= 12 || (n >= 5 && week(w).rest < num(w, 'time.restNeed'))); return { ...base, state: now ? 'now' : 'later', note: now ? 'You still do the tax papers yourself' : 'From about 12 students', near: clamp(n / 12, 0, 1) }; }
  if (id === 'agency') { if (w.agency) return { ...base, state: 'have', note: '', near: 1 }; const a = agencyAdvice(w), fee = num(w, 'office.agency') * 4; return { ...base, state: a.tone === 'good' ? 'now' : 'later', note: a.tone === 'good' ? 'They say where to open next' : a.key ?? 'When you want to open more branches', near: branches(w).length ? Math.min(1, n / 25, Math.max(0, net) / fee) : 0 }; }
  const at = id === 'manager' ? branches(w).find((x) => !managerOf(w, x)) : undefined, have = id === 'manager' ? branches(w).length > 0 && branches(w).every((x) => managerOf(w, x)) : w.staff.some((s) => s.role === id) && !(id === 'support' && supportShort(w));
  if (id === 'teacher') { const need = isRegistered(w) ? teacherNeed(w) : undefined; if (need) return { ...base, state: 'now', note: need, near: 1 }; return have ? { ...base, state: 'have', note: '', near: 1 } : { ...base, state: 'later', note: 'When your week is full', near: clamp(1 - (week(w).rest - num(w, 'time.restNeed')) / 40, 0, 1) }; }
  const late = id === 'assistant' && have && !!w.seen.overtime && daysBetween(w.seen.overtime, w.date) < 14 && w.staff.every((s) => s.role !== 'assistant' || daysBetween(s.from, w.date) > 14);
  const more = id === 'assistant' ? repNeed(w) : undefined; if (more) return { ...base, state: 'now', note: more.why, near: 1, ...(more.at && { at: more.at }) };
  if (late) return { ...base, state: 'now', note: 'Your account rep works overtime. Hire one more', near: 1 };
  if (have) return { ...base, state: 'have', note: '', near: 1 };
  const a = usualAdvice(w, id, at), wage = offers(w, id, hoursOf(w, id))[1]!, now = a.tone === 'good' && !hireBlock({ ...w, scheduled: [], inbox: [] }, id, at);
  const near = id === 'assistant' ? n / Math.max(1, Math.ceil((4 + num(w, 'time.perStaff')) / num(w, 'time.adminPerStudent'))) : id === 'manager' ? (branches(w).length ? Math.max(0, siteMoney(w, at).left) / (wage * 2) : 0) : id === 'support' ? Math.min(unhelped(w).length / 3, Math.max(0, net) / (wage * 2.5)) : id === 'finance' ? Math.min(net / (wage * 1.5), couldFind(w) / wage) : Math.max(0, net) / (wage * 2.5);
  return { ...base, state: now ? 'now' : 'later', note: now ? WHY[id](w, at) : a.key ?? 'Not yet', near: clamp(near, 0, now ? 1 : 0.95), ...(at && { at }) };
}
export const pros = (w: World): Pro[] => { const net = monthlyPicture(w).net; return ORDER.map((id) => look(w, id, net)); };
const WHY: Record<Exclude<Role, 'teacher'>, (w: World, at?: number) => string> = {
  assistant: () => 'You still answer every message', marketing: () => 'You still do the marketing yourself', hr: (w) => `You look after ${w.staff.length} people alone`,
  manager: (w, at) => `Nobody runs ${districtName(siteOf(w, at).base)}`, finance: () => 'Nobody checks where your money goes', sales: (w) => `${w.staff.filter((s) => s.role === 'assistant').length} account reps have no head`, head: () => 'Too many students miss their goals', support: (w) => `${unhelped(w).length} students are behind${w.staff.some((s) => s.role === 'support') ? ' and have no place' : ''}`,
};
/** Who to think about next: those you need now, then the closest ones. */
export const nextPros = (w: World) => pros(w).filter((p) => p.state !== 'have').sort((a, b) => Number(b.state === 'now') - Number(a.state === 'now') || b.near - a.near);

/** Once a week, at most one suggestion in two weeks. A no is respected for three months. The HR director speaks for the staff once there is one. */
export function prosWeek(w: World) {
  const since = (k: string) => (w.seen[k] ? daysBetween(w.seen[k]!, w.date) : 999); if (since('pro') < 14 || w.inbox.some((c) => c.def === 'pro' || c.def === 'hrAsk')) return;
  if (!isRegistered(w) || activeStudents(w).length < 4) return; // nobody needs a team yet
  const hr = !!inOffice(w, 'hr'), net = monthlyPicture(w).net, ask = ORDER.filter((id) => since(`pro:${id}`) > 90 && (id === 'accountant' || (id === 'agency' ? !agencyBlock(w) : !hr && !hiring(w))));
  let p: Pro | undefined; for (const id of ask) { const x = look(w, id, net); if (x.state === 'now' && (id === 'accountant' || id === 'agency' || !hireBlock(w, id, x.at))) { p = x; break; } } if (!p) return;
  w.seen.pro = w.seen[`pro:${p.id}`] = w.date; addCard(w, 'pro', { pro: p.id, why: p.note, ...(p.at && { at: p.at }) });
}
const A = (id: ProId) => (id === 'accountant' ? 'an accountant' : id === 'agency' ? 'an expansion agency' : ROLES[id].a);
export const PRO_CARDS: Record<string, { view(w: World, c: Card): CardView; resolve(w: World, c: Card, id: string): Result }> = {
  pro: {
    view(w, c) {
      const id = c.ctx.pro as ProId, at = c.ctx.at ? Number(c.ctx.at) : undefined, body = `${String(c.ctx.why)}.`, title = `Time for ${A(id)}?`, no = { id: 'no', label: 'Not now', hint: 'Asked again in three months' };
      if (id === 'accountant') return { dept: 'legal', title, body, choices: [{ id: 'yes', label: 'Hire an accountant', hint: `${money(num(w, 'office.accountant'))} a month · Saves ${num(w, 'time.papers')} h a week` }, no] };
      if (id === 'agency') { const lock = agencyBlock(w); return { dept: 'market', title, body, stats: agencyAdvice(w).nums, choices: [{ id: 'yes', label: 'Hire them', hint: `${money(num(w, 'office.agency'))} a month`, ...(lock && { locked: lock }) }, no] }; }
      const a = usualAdvice(w, id, at), lock = hireBlock(w, id, at);
      return { dept: 'team', title, body, stats: a.nums, choices: [{ id: 'yes', label: 'Post the job', hint: `${money(offers(w, id, hoursOf(w, id))[1]!)} ${per(id)}`, ...(lock ? { locked: lock } : a.tone === 'good' && { best: a.word.toLowerCase() }) }, no] };
    },
    resolve(w, c, id) {
      const p = c.ctx.pro as ProId, at = c.ctx.at ? Number(c.ctx.at) : undefined; if (id === 'no') return { title: 'Not now', text: 'You can still find them in Team.', causes: [] };
      if (p === 'accountant') { Object.assign(w, setFiles(w, 'accountant')); return { title: 'The papers are gone', text: 'They ask for a photo of everything.', causes: [], tone: 'good' }; }
      if (p === 'agency') { const r = hireAgency(w); Object.assign(w, r.world); return r.result; }
      Object.assign(w, lookFor(w, p, offers(w, p, hoursOf(w, p))[1]!, hoursOf(w, p), at)); return { title: 'Your job post is up', text: `${hiring(w) ? 'People answer in a week or so. Then you choose.' : ''}`, causes: [], tone: 'good' };
    },
  },
};
