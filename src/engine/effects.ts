import { EVENTS, type EventChoice, type EventDef, type Fx, type Metric, type Rewrite } from '../data/events';
import { RETIRED, SMALL } from '../data/retired';
import { liftDistrict, running, standing } from './market';
import { meet, memoryOf, payerOf, remember } from './people';
import { goodbye } from './staff';
import { owedLessons } from './solo';
import { methodOf } from './grow';
import { moodOf } from './economy';
import type { Card, Cause, Result, Staff, Student, World } from './types';
import { branches, monthlyPicture, siteOf, usedShare, activeStudents, addToFactor, canAdvertise, canTeach, cash, clamp, daysIn, districtName, log, money, newId, num, openGroups, pick, post, rand, randInt, waiting, week, working } from './core';
import { addDays, daysBetween, monthOf } from './dates';

const builtIn = new Map(EVENTS.map((e) => [e.id, e]));
/** The same event with newer consequences. The original is not touched. */
export function rewritten(def: EventDef, list: Rewrite[] = []): EventDef {
  const mine = list.filter((r) => r.event === def.id);
  if (!mine.length) return def;
  return { ...def, choices: def.choices.map((c) => {
    const r = mine.find((x) => x.choice === c.id);
    return r ? { ...c, ok: r.ok ?? c.ok, ...(r.fail && { fail: r.fail }), ...(r.base !== undefined && c.chance && { chance: { ...c.chance, base: r.base } }) } : c;
  }) };
}
const original = (id: string) => builtIn.get(id);
export const findEvent = (w: World, id: string): EventDef | undefined => (original(id) ? rewritten(original(id)!, w.feed.rewrites) : undefined) ?? w.feed.events.find((e) => e.id === id);
export const subjectOf = (w: World, c: Card): Student | undefined => w.students.find((s) => s.id === c.ctx.sid);

const since = (w: World) => (w.results ?? []).filter((o) => daysBetween(o.date, w.date) <= 365);
export function metric(w: World, m: Metric, s?: Student): number {
  switch (m) {
    case 'energy': case 'health': case 'family': case 'skill': return w.me[m];
    case 'goodwill': return w.job.goodwill;
    case 'reputation': return w.business.reputation;
    case 'trust': return s?.trust ?? 50;
    case 'satisfaction': return s?.satisfaction ?? 50;
    case 'students': return activeStudents(w).length;
    case 'waiting': return waiting(w).length;
    case 'roomGroups': return openGroups(w).filter((g) => g.place === 'room').length;
    case 'onlineGroups': return openGroups(w).filter((g) => g.place === 'online').length;
    case 'month': return monthOf(w.date);
    case 'daysIn': return daysIn(w);
    case 'canTeach': return Number(canTeach(w));
    case 'canAdvertise': return Number(canAdvertise(w));
    case 'onNotice': return Number(w.job.status === 'notice');
    case 'employed': return Number(working(w));
    case 'familyPlan': return w.plan.family;
    case 'spare': return week(w).rest;
    case 'progress': return s?.progress ?? 0;
    case 'memory': return s ? memoryOf(w, s.mind) : 0;
    case 'campaigns': return running(w).length;
    case 'ownRoom': return Number(!!w.business.lease);
    case 'standing': return standing(w, w.business.base);
    case 'receipts': return w.law.receipts ? 1 : 0;
    case 'registered': return w.business.registeredOn ? 1 : 0;
    case 'debts': return w.debts.length;
    case 'copied': return w.kit.some((k) => k.kind === 'books' && k.grade === 'used') ? 1 : 0;
    case 'thanks': return w.business.thanks;
    case 'staff': return w.staff.length;
    case 'teachers': return w.staff.filter((x) => x.role === 'teacher').length;
    case 'assistants': return w.staff.filter((x) => x.role === 'assistant').length;
    case 'reached': return since(w).filter((o) => o.met).length;
    case 'missed': return since(w).filter((o) => !o.met).length;
    case 'stage': return stageOf(w);
    case 'branches': return branches(w).length;
    case 'use': return Math.round(usedShare(w, byUse(w).at(-1)) * 100);
    case 'useLow': return Math.round(usedShare(w, byUse(w)[0]) * 100);
    case 'wageShare': { const p = monthlyPicture(w); return p.fees ? Math.round(p.wages / p.fees * 100) : 0; }
    case 'pass': { const l = (w.results ?? []).filter((o) => daysBetween(o.date, w.date) <= 180); return l.length ? Math.round(l.filter((o) => o.met).length / l.length * 100) : 100; }
    case 'cashMonths': return Math.floor(cash(w) / Math.max(5_000_000, activeStudents(w).reduce((n, x) => n + x.price, 0)));
    case 'teamMood': return w.staff.length ? Math.round(w.staff.reduce((n, x) => n + x.mood, 0) / w.staff.length) : 100;
    case 'method': return methodOf(w);
    case 'homeGroups': return openGroups(w).filter((g) => g.place === 'room' && siteOf(w, g.at).space === 'home').length;
    case 'hourGroups': return openGroups(w).filter((g) => g.place === 'room' && siteOf(w, g.at).space === 'cowork').length;
    case 'owed': return cash(w) > 0 && w.real ? Math.min(100, Math.round(owedLessons(w) / cash(w) * 100)) : 0;
    case 'times': return w.real && daysIn(w) > 200 ? { good: 1, mid: 0, bad: -1 }[moodOf(w)] : 0;
    case 'permit': return Number(!!w.permitOn);
  }
}

/** Where you are on the road: 1 no students yet, 2 a small practice, 3 a school, 4 a big school, 5 rich and strong. */
export function stageOf(w: World): 1 | 2 | 3 | 4 | 5 {
  const n = activeStudents(w).length, b = branches(w).length, months = cash(w) / Math.max(5_000_000, activeStudents(w).reduce((s, x) => s + x.price, 0));
  return n < 1 ? 1 : n < 25 ? 2 : n >= 150 || (n >= 80 && (b >= 3 || months >= 4)) ? 5 : n >= 70 || b >= 2 ? 4 : 3;
}
const byUse = (w: World) => [...branches(w)].sort((a, b) => usedShare(w, a) - usedShare(w, b));
const LIVE = ['waiting', 'use', 'useLow', 'wageShare', 'pass', 'cashMonths'];
export const staffOf = (w: World, c: Card) => w.staff.find((x) => x.id === c.ctx.wid);
export const fill = (w: World, t: string, s?: Student, who?: Staff) =>
  t.replace(/\{m:(\d+)\}/g, (_, n) => money(scaled(w, Number(n)))).replace(/\{(\w+)\}/g, (_, k) => (LIVE.includes(k) ? String(metric(w, k as Metric)) : k === 'full' ? districtName(siteOf(w, byUse(w).at(-1)).base) : k === 'empty' ? districtName(siteOf(w, byUse(w)[0]).base) : k === 'staff' ? who?.name.split(' ')[0] ?? 'A colleague' : k === 'base' ? districtName(w.business.base) : k === 'student' ? s?.name ?? 'A student' : k === 'payer' ? (s ? payerOf(s) : 'A parent') : String(Math.round(metric(w, k as Metric, s)))));

const scaled = (w: World, n: number) => Math.round((n * num(w, 'events.costScale')) / 1000) * 1000;
const cost = (w: World, fx: Fx[]) => -fx.reduce((s, f) => (f.op === 'cash' && f.amount < 0 ? s + scaled(w, f.amount) : f.op === 'share' && f.percent < 0 ? s + part(w, f.percent) : s), 0);
/** A part of one month of fees. A loss is never more than a quarter of your cash. */
export const part = (w: World, percent: number) => { const n = Math.round(activeStudents(w).reduce((s, x) => s + x.price, 0) * percent / 100 / 10_000) * 10_000; return n < 0 ? Math.max(n, -Math.round(Math.max(0, cash(w)) / 4 / 10_000) * 10_000) : n; };

/** What the player can fairly know before choosing: price, time and days lost. */
export function choiceHint(w: World, c: EventChoice): string | undefined {
  const bits: string[] = [];
  const pay = cost(w, c.ok.fx);
  if (pay) bits.push(`Costs ${money(pay)}`);
  for (const f of c.ok.fx) {
    if (f.op === 'off') bits.push(`${f.days} days off`);
    if (f.op === 'commit') bits.push(`${f.hours} h a week, pays ${money(scaled(w, f.weeklyPay))} a week`);
  }
  if (c.hint) bits.push(c.hint);
  if (c.chance) bits.push('Not certain');
  return bits.join(' · ') || undefined;
}
export function choiceLock(w: World, c: EventChoice): string | undefined {
  if (c.lock === 'employerStudents' && w.setup.employerStudents === 'banned') return 'Your contract does not allow this';
  if ((c.lock === 'employerStudents' || c.lock === 'privateWork') && !canTeach(w)) return 'Your contract does not allow private work yet';
  const pay = cost(w, c.ok.fx);
  if (pay > 0 && pay > cash(w)) return `You need ${money(pay)}`;
  return undefined;
}

/** Roll a chance and keep the reasons, so the player can see them afterwards. */
export function roll(w: World, base: number, mods: { label: string; add: number }[]): { ok: boolean; causes: Cause[] } {
  const p = clamp(base + mods.reduce((s, m) => s + m.add, 0), 0.03, 0.97);
  const causes: Cause[] = [
    { label: `Chance it would work: ${Math.round(p * 100)}%` },
    { label: 'Starting chance', points: Math.round(base * 100) },
    ...mods.filter((m) => Math.abs(m.add) >= 0.005).map((m) => ({ label: m.label, points: Math.round(m.add * 100) })),
  ];
  return { ok: rand(w) < p, causes };
}

export function applyFx(w: World, fx: Fx[], card: Card, logId: number) {
  const s = subjectOf(w, card);
  for (const f of fx) {
    switch (f.op) {
      case 'cash': post(w, 'event', scaled(w, f.amount), f.note, { logId }); break;
      case 'share': { const n = part(w, f.percent); if (n) post(w, 'event', n, f.note, { logId }); break; }
      case 'crew': for (const x of w.staff) x.mood = clamp(x.mood + f.mood); break;
      case 'twist': (w.twists ??= []).push({ knob: f.knob, times: f.times, until: addDays(w.date, f.days), label: f.label }); break;
      case 'me': w.me[f.key] = clamp(w.me[f.key] + f.by); break;
      case 'business':
        w.business[f.key] = f.key === 'audience' ? Math.max(0, w.business.audience + f.by) : clamp(w.business[f.key] + f.by); break;
      case 'goodwill': w.job.goodwill = clamp(w.job.goodwill + f.by); break;
      case 'subject':
        if (s) { addToFactor(s, f.factor, f.satisfaction ?? 0); s.trust = clamp(s.trust + (f.trust ?? 0)); } break;
      case 'everyone': for (const x of activeStudents(w)) addToFactor(x, f.factor, f.satisfaction); break;
      case 'subjectPrice': if (s) s.price = Math.round((s.price * f.times) / 1000) * 1000; break;
      case 'later':
        w.scheduled.push({ id: newId(w), on: addDays(w.date, randInt(w, f.min, f.max)), def: f.event, ctx: { ...card.ctx }, causes: [{ label: 'An earlier decision of yours', logId }] }); break;
      case 'enquiry':
        w.scheduled.push({ id: newId(w), on: addDays(w.date, randInt(w, f.min, f.max)), def: 'enquiry', ctx: { trust: f.trust, source: fill(w, f.source, s) }, causes: [{ label: fill(w, f.source, s), logId }] }); break;
      case 'off': { const until = addDays(w.date, f.days); if (!w.me.offUntil || w.me.offUntil < until) w.me.offUntil = until; break; }
      case 'commit': w.commitments.push({ id: newId(w), label: f.label, hours: f.hours, until: addDays(w.date, f.days), weeklyPay: scaled(w, f.weeklyPay) }); break;
      case 'salary': w.job.salary = Math.round((w.job.salary * f.times) / 1000) * 1000; break;
      case 'cancelNotice': if (w.job.status === 'notice') { const j = { ...w.job, status: 'employed' as const }; delete j.noticeGivenOn; delete j.endsOn; delete j.next; w.job = j; } break;
      case 'shortenNotice':
        if (w.job.endsOn) w.job.endsOn = addDays(w.date, Math.max(3, Math.round(daysBetween(w.date, w.job.endsOn) * f.times))); break;
      case 'roomDiscount':
        // never swap a better deal for a worse one
        if (w.business.roomDiscount && w.business.roomDiscount.until >= w.date && w.business.roomDiscount.share > f.share) break;
        w.business.roomDiscount = { share: f.share, until: addDays(w.date, f.days) }; break;
      case 'remember': if (s) remember(w, s.mind, f.text, f.weight); break;
      case 'progress': if (s) s.progress = clamp(s.progress + f.by, 0, 99); break;
      case 'standing': liftDistrict(w, w.business.base, f.by); break;
      case 'rentTimes': if (w.business.lease) w.business.lease.monthly = Math.round(w.business.lease.monthly * f.times / 10_000) * 10_000; break;
      case 'law': if (f.receipts === false) delete w.law.receipts; if (f.receipts) w.law.receipts ??= w.date; if (f.inspect && rand(w) < f.inspect) w.scheduled.push({ id: newId(w), on: addDays(w.date, randInt(w, 10, 50)), def: 'sys:inspect', ctx: {}, causes: [{ label: 'Somebody talked about how you take money' }] }); break;
      case 'staff': { const x = staffOf(w, card); if (!x) break;
        x.mood = clamp(x.mood + (f.mood ?? 0)); x.skill = clamp(x.skill + (f.skill ?? 0), 0, 95);
        if (f.off) x.offUntil = addDays(w.date, f.off);
        if (f.leaves) goodbye(w, x, `${x.name} left your team`, card.causes); break; }
      case 'contact': meet(w, f.kind, f.stance); break;
      case 'loan': w.loan += f.amount; post(w, 'loan', f.amount, 'Borrowed from family', { logId }); break;
    }
  }
}

/** `by` is somebody from the team who chose instead of the player: then it does not cost the player any energy or days. */
export function resolveEvent(w: World, card: Card, def: EventDef, choiceId: string, by?: string): Result {
  const c = def.choices.find((x) => x.id === choiceId);
  if (!c) throw new Error(`No choice ${choiceId} in ${def.id}`);
  const s = subjectOf(w, card), who = staffOf(w, card);
  let out = c.ok, causes: Cause[] = [...card.causes];
  if (c.chance) {
    const r = roll(w, c.chance.base, c.chance.mods.map((m) => ({ label: m.label, add: (metric(w, m.metric, s) - m.from) * m.per })));
    if (!r.ok && c.fail) out = c.fail;
    causes = [...causes, ...r.causes];
  }
  const title = fill(w, def.title, s, who), text = fill(w, out.text, s, who);
  const e = log(w, def.dept, title, { detail: by ? `${by} took care of it: ${fill(w, c.label, s, who)}.` : `You chose: ${fill(w, c.label, s, who)}. ${text}`, causes, major: def.major, tone: out.tone });
  applyFx(w, by ? out.fx.filter((f) => f.op !== 'me' && f.op !== 'off') : out.fx, card, e.id);
  return { title: fill(w, c.label, s, who), text, causes, tone: out.tone };
}

/** Every random event whose conditions match the world right now. */
export type Kind = 'usual' | 'big' | 'board';
export function eventOptions(w: World, kind: Kind = 'usual') {
  const options: { def: EventDef; s?: Student; who?: Staff; weight: number }[] = [];
  const size = stageOf(w);
  // variety: what is new to the player comes first, and one part of life does not fill the whole month
  const recent = Object.entries(w.seen).filter(([id]) => builtIn.has(id) || id.startsWith('w_')).sort((a, b) => (a[1] < b[1] ? 1 : -1)).slice(0, 3).map(([id]) => findEvent(w, id)?.dept);
  for (const def of [...EVENTS, ...w.feed.events]) {
    if (!!def.big !== (kind === 'big') || !!def.board !== (kind === 'board') || def.views?.some((v) => !w.staff.some((x) => x.role === v.role)) || RETIRED.has(def.id) || size > (SMALL[def.id] ?? 5) || def.followUp || def.weight <= 0) continue;
    const last = w.seen[def.id];
    if (last && (def.once || daysBetween(last, w.date) < (def.cooldown ?? 120))) continue;
    const fits = (x?: Student) => (def.when ?? []).every(([m, op, n]) => (op === '>=' ? metric(w, m, x) >= n : metric(w, m, x) <= n));
    const crew = def.staff ? w.staff.filter((x) => def.staff === 'any' || x.role === def.staff) : [];
    if (def.staff && !crew.length) continue;
    let s: Student | undefined;
    if (def.subject) {
      const pool = activeStudents(w).filter((x) =>
        ({ any: true, happy: x.satisfaction >= 72, unhappy: x.satisfaction <= 52, pupil: !x.adult, adult: x.adult })[def.subject!]
        && (!def.priority || x.mind.priority === def.priority) && fits(x));
      if (!pool.length) continue;
      s = pick(w, pool);
    } else if (!fits()) continue;
    const weight = def.weight * (last ? 0.25 : def.id.startsWith('w_') ? 2 : 1) * (def.major ? 1 : 0.5) ** recent.filter((d) => d === def.dept).length;
    options.push({ def, s, weight, ...(crew.length && { who: pick(w, crew) }) });
  }
  return options;
}
/** Pick one of them. */
export function drawEvent(w: World, kind: Kind = 'usual'): Card | undefined {
  const options = eventOptions(w, kind); if (!options.length) return undefined;
  let r = rand(w) * options.reduce((n, o) => n + o.weight, 0);
  const hit = options.find((o) => (r -= o.weight) < 0) ?? options[options.length - 1]!;
  return { id: newId(w), def: hit.def.id, date: w.date, ctx: { ...(hit.s && { sid: hit.s.id }), ...(hit.who && { wid: hit.who.id }) }, causes: [{ label: fill(w, hit.def.why, hit.s, hit.who) }] };
}
