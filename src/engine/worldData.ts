import type { EventDef, Fx, Rewrite } from '../data/events';
import { EVENTS } from '../data/events';
import { ACTS, CONDS, TASKS, opsFor, wordsFor, type OwnStep } from '../data/sops';
import type { ISODate, Label, World } from './types';
import { ASSUMPTIONS } from './core';
import { validDate } from './dates';
import { rewritten } from './effects';
import { all, LONGEST, NEED, plain } from './sop';

/** public/world/world.json: the only file the weekly update may edit. */
export interface Sourced { source: string; date: ISODate; label: Label }
export interface WorldData {
  schema: 1;
  updatedOn: ISODate;
  rate: Sourced & { uzsPerUsd: number; note?: string };
  assumptions: (Sourced & { id: string; value: number; note?: string })[];
  events: (EventDef & Sourced)[];
  /** New consequences for choices in built-in events. Written by the weekly review. */
  rewrites?: (Rewrite & Sourced & { reason: string })[];
  /** What the steps written by the player do. Matched by their text. */
  steps?: (OwnStep & Sourced)[];
  changelog: (Sourced & { title: string; body: string; effect: string })[];
}

const METRICS = ['energy', 'health', 'family', 'skill', 'goodwill', 'reputation', 'trust', 'satisfaction', 'students', 'waiting', 'roomGroups', 'onlineGroups', 'month', 'daysIn', 'canTeach', 'canAdvertise', 'onNotice', 'employed', 'familyPlan', 'spare', 'progress', 'memory', 'permit', 'campaigns', 'ownRoom', 'standing', 'thanks', 'staff', 'teachers', 'assistants', 'receipts', 'debts', 'copied', 'registered', 'reached', 'missed'];
const DEPTS = ['job', 'students', 'money', 'life', 'market', 'legal', 'teaching', 'space'];
const builtIn = new Set(EVENTS.map((e) => e.id));

class Bad extends Error {}
const need = (ok: unknown, what: string) => { if (!ok) throw new Bad(`World data: ${what}`); };
const text = (v: unknown, what: string, max = 400) => need(typeof v === 'string' && v.trim() && v.length <= max, `${what} must be text up to ${max} characters`);
const within = (v: unknown, lo: number, hi: number, what: string) => need(typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi, `${what} must be a number from ${lo} to ${hi}`);
const whole = (v: unknown, lo: number, hi: number, what: string) => { within(v, lo, hi, what); need(Number.isInteger(v), `${what} must be a whole number`); };
/** Marks something the weekly AI review made up, so it is never mistaken for a fact. */
export const AI = 'AI review';
function sourced(o: Sourced, what: string, fiction = false) {
  if (fiction && o.source === AI) need(o.label === 'guess', `${what} was written by the AI review, so its label must be guess`);
  else need(typeof o.source === 'string' && /^https:\/\/[^\s]+$/.test(o.source), `${what} needs an https source`);
  need(typeof o.date === 'string' && validDate(o.date), `${what} needs a date like 2027-01-31`);
  need(['verified', 'estimate', 'guess'].includes(o.label), `${what} needs a label: verified, estimate or guess`);
}

function checkFx(f: Fx, what: string, ids: Set<string>, hasSubject: boolean) {
  const at = `${what}, effect ${f?.op}`;
  switch (f?.op) {
    case 'cash': whole(f.amount, -20_000_000, 20_000_000, at); text(f.note, at, 60); break;
    case 'me': need(['energy', 'health', 'family', 'skill'].includes(f.key), at); within(f.by, -30, 30, at); break;
    case 'business': need(['reputation', 'audience', 'curriculum'].includes(f.key), at); within(f.by, -60, 60, at); break;
    case 'goodwill': within(f.by, -30, 30, at); break;
    case 'subject': need(hasSubject, `${at} needs an event with a subject`); if (f.satisfaction !== undefined) within(f.satisfaction, -30, 30, at); if (f.trust !== undefined) within(f.trust, -30, 30, at); text(f.factor, at, 60); break;
    case 'everyone': within(f.satisfaction, -15, 15, at); text(f.factor, at, 60); break;
    case 'subjectPrice': need(hasSubject, `${at} needs an event with a subject`); within(f.times, 0.5, 1.5, at); break;
    case 'later': need(ids.has(f.event), `${at}: no event called ${f.event}`); whole(f.min, 1, 365, at); whole(f.max, f.min, 365, at); break;
    case 'enquiry': whole(f.min, 1, 365, at); whole(f.max, f.min, 365, at); within(f.trust, -30, 30, at); text(f.source, at, 60); break;
    case 'off': whole(f.days, 1, 14, at); break;
    case 'commit': text(f.label, at, 40); within(f.hours, 1, 25, at); whole(f.days, 1, 120, at); whole(f.weeklyPay, 0, 10_000_000, at); break;
    case 'salary': within(f.times, 0.5, 1.5, at); break;
    case 'cancelNotice': break;
    case 'shortenNotice': within(f.times, 0.1, 1, at); break;
    case 'roomDiscount': within(f.share, 0.01, 0.6, at); whole(f.days, 1, 365, at); break;
    case 'remember': need(hasSubject, `${at} needs an event with a subject`); text(f.text, at, 80); within(f.weight, -15, 12, at); break;
    case 'progress': need(hasSubject, `${at} needs an event with a subject`); within(f.by, -15, 15, at); break;
    case 'standing': within(f.by, -12, 12, at); break;
    case 'rentTimes': within(f.times, 0.7, 1.4, at); break;
    case 'contact': need(['school', 'company', 'landlord', 'employer', 'tutor'].includes(f.kind), at); within(f.stance, -25, 25, at); break;
    default: throw new Bad(`World data: ${what} uses an effect the engine does not have`);
  }
}

function checkEvent(e: EventDef & Sourced, ids: Set<string>) {
  const at = `event ${e.id}`;
  need(typeof e.id === 'string' && /^w_[a-z0-9_]{3,40}$/.test(e.id), `event ids must start with w_ (got ${e.id})`);
  need(!builtIn.has(e.id), `${at} already exists in the game`);
  sourced(e, at, true);
  checkStory(e, ids);
}

function checkStory(e: EventDef, ids: Set<string>) {
  const at = `event ${e.id}`;
  need(DEPTS.includes(e.dept), `${at} has an unknown department`);
  text(e.title, `${at} title`, 60); text(e.body, `${at} body`); text(e.why, `${at} why`);
  if (e.quote !== undefined) text(e.quote, `${at} quote`, 120);
  within(e.weight, e.followUp ? 0 : 1, 60, `${at} weight`);
  if (e.cooldown !== undefined) whole(e.cooldown, 30, 2000, `${at} cooldown`);
  need(e.subject === undefined || ['any', 'happy', 'unhappy', 'pupil', 'adult'].includes(e.subject), `${at} subject`);
  need(e.priority === undefined || (e.subject && ['results', 'price', 'care', 'status'].includes(e.priority)), `${at} priority`);
  for (const c of e.when ?? []) need(Array.isArray(c) && METRICS.includes(c[0]) && ['>=', '<='].includes(c[1]) && Number.isFinite(c[2]), `${at} has a condition the engine cannot read`);
  need(Array.isArray(e.choices) && e.choices.length >= 2 && e.choices.length <= 4, `${at} needs 2 to 4 choices`);
  need(new Set(e.choices.map((c) => c.id)).size === e.choices.length, `${at} repeats a choice id`);
  for (const c of e.choices) {
    const ca = `${at}, choice ${c.id}`;
    need(typeof c.id === 'string' && /^[a-z0-9_]+$/.test(c.id), `${ca} id`);
    text(c.label, `${ca} label`, 70);
    if (c.hint !== undefined) text(c.hint, `${ca} hint`, 80);
    need(c.lock === undefined || ['employerStudents', 'privateWork'].includes(c.lock), `${ca} lock`);
    need(!!c.chance === !!c.fail, `${ca}: a chance needs a fail result, and a fail result needs a chance`);
    if (c.chance) {
      within(c.chance.base, 0.05, 0.95, `${ca} chance`);
      need(Array.isArray(c.chance.mods), `${ca} mods`);
      for (const m of c.chance.mods) { need(METRICS.includes(m.metric), `${ca} mod`); within(m.per, -0.05, 0.05, `${ca} mod`); within(m.from, 0, 1000, `${ca} mod`); text(m.label, `${ca} mod`, 60); }
    }
    for (const o of [c.ok, c.fail]) {
      if (!o) continue;
      text(o.text, `${ca} result`); need(Array.isArray(o.fx), `${ca} effects`);
      need(o.tone === undefined || ['good', 'bad'].includes(o.tone), `${ca} tone`);
      for (const f of o.fx) checkFx(f, ca, ids, !!e.subject);
    }
  }
  // the player must always have a way out that needs no money and no permission
  need(e.choices.some((c) => !c.lock && c.ok && !c.ok.fx.some((f) => f.op === 'cash' && f.amount < 0)), `${at} needs one choice that is free and always open`);
}

function checkStep(s: OwnStep & Sourced) {
  text(s.text, 'a step', LONGEST);
  const at = `step "${s.text}"`, isIf = s.kind === 'if';
  need(TASKS.some((t) => t.id === s.task), `${at} has an unknown task`);
  need(['say', 'do', 'hand', 'if'].includes(s.kind), `${at} has an unknown kind`);
  need(s.source === AI, `${at} must have the source ${AI}`); sourced(s, at, true); text(s.reason, `${at} reason`, 200);
  const words = (q: unknown) => { const ok = wordsFor(s.task, isIf ? 'if' : 'step'); need(typeof q === 'string' && q && q.split(' ').every((x) => ok.has(x.replace(/^!/, ''))), `${at} tests something the engine cannot read: ${q}`); };
  const own = [s.min, s.fx, s.set, s.need, s.op, s.test, s.often].some((x) => x !== undefined);
  if (s.like !== undefined) { need(!own, `${at}: "like" already says everything, so leave the other fields out`); need((isIf ? CONDS : ACTS).some((x) => x.id === s.like && x.tasks.includes(s.task)), `${at}: this task has no block called ${s.like}`); return; }
  if (s.need !== undefined) need(Array.isArray(s.need) && s.need.length >= 1 && s.need.length <= (isIf ? 1 : 3) && s.need.every((x) => x in NEED && !(isIf && x === 'pupil')), `${at} needs something unknown`);
  if (isIf) {
    need([s.min, s.fx, s.set, s.op].every((x) => x === undefined), `${at}: an If only uses test, need and often`);
    need((s.test === undefined) !== (s.often === undefined), `${at}: an If needs either test or often`);
    if (s.often !== undefined) { within(s.often, 0.02, 0.98, `${at} often`); need(s.need === undefined, `${at}: often does not go with need`); } else words(s.test);
    return;
  }
  need(s.test === undefined && s.often === undefined, `${at}: only an If uses test and often`);
  whole(s.min, 0, 60, `${at} minutes`);
  need(Array.isArray(s.fx) && s.fx.length <= 5, `${at} needs a list of up to 5 effects`);
  for (const f of s.fx!) { need(Array.isArray(f) && f.length >= 1 && f.length <= 2, `${at} effects`); whole(f[0], -20, 10, `${at} effect`); if (f[1] !== undefined) words(f[1]); }
  need(s.set === undefined || (Array.isArray(s.set) && s.set.length <= 5 && s.set.every((x) => ACTS.some((a) => a.tasks.includes(s.task) && a.set?.includes(x)))), `${at} finds out something unknown`);
  need(s.op === undefined || opsFor(s.task).has(s.op), `${at}: this task has no action called ${s.op}`);
  need((s.kind === 'hand') === (s.op !== undefined && ACTS.some((a) => a.kind === 'hand' && a.tasks.includes(s.task) && a.op === s.op)), `${at}: an action that finishes the work must have the kind hand, and hand needs such an action`);
}

/** Check everything before the app or a test uses it. Throws a readable error on the first problem. */
export function parseWorldData(raw: unknown): WorldData {
  const d = raw as WorldData;
  need(d && d.schema === 1, 'schema must be 1');
  need(typeof d.updatedOn === 'string' && validDate(d.updatedOn), 'updatedOn must be a date');
  need(d.rate, 'rate is missing');
  within(d.rate.uzsPerUsd, 1000, 100_000, 'rate');
  sourced(d.rate, 'rate');
  need(Array.isArray(d.assumptions) && Array.isArray(d.events) && Array.isArray(d.changelog), 'assumptions, events and changelog must be lists');
  const known = new Set(ASSUMPTIONS.map((a) => a.id)), seen = new Set<string>();
  for (const a of d.assumptions) {
    need(known.has(a.id), `no assumption called ${a.id}`);
    need(!seen.has(a.id), `assumption ${a.id} appears twice`); seen.add(a.id);
    const base = ASSUMPTIONS.find((x) => x.id === a.id)!.value;
    within(a.value, base / 10, base * 10, `assumption ${a.id}`);
    sourced(a, `assumption ${a.id}`);
  }
  const ids = new Set([...builtIn, ...d.events.map((e) => e.id)]);
  need(new Set(d.events.map((e) => e.id)).size === d.events.length, 'an event id appears twice');
  for (const e of d.events) checkEvent(e, ids);
  need(d.rewrites === undefined || Array.isArray(d.rewrites), 'rewrites must be a list');
  const pairs = new Set<string>();
  for (const r of d.rewrites ?? []) {
    const at = `rewrite of ${r.event}, choice ${r.choice}`, def = EVENTS.find((e) => e.id === r.event), c = def?.choices.find((x) => x.id === r.choice);
    need(def && c, `${at}: the game has no such built-in event and choice`);
    need(!pairs.has(at), `${at} appears twice`); pairs.add(at);
    need(r.ok || r.fail || r.base !== undefined, `${at} changes nothing`);
    need(c!.chance || (!r.fail && r.base === undefined), `${at}: this choice has no chance of failing`);
    sourced(r, at, true); text(r.reason, `${at} reason`, 300);
    checkStory(rewritten(def!, [r]), ids);
  }
  need(d.steps === undefined || Array.isArray(d.steps), 'steps must be a list');
  const own = new Set<string>();
  for (const s of d.steps ?? []) { checkStep(s); const k = `${s.task}:${s.kind === 'if'}:${plain(s.text)}`; need(plain(s.text) && !own.has(k), `step "${s.text}" is empty or appears twice`); own.add(k); }
  for (const c of d.changelog) { sourced(c, `changelog "${c.title}"`, true); text(c.title, 'changelog title', 90); text(c.body, 'changelog body', 500); text(c.effect, 'changelog effect', 200); }
  return d;
}

/**
 * Bring a world update into a saved career. Only the feed changes: the player's own figures,
 * money, people and history stay as they are. Events still in use are kept even if dropped upstream.
 */
export function applyWorldData(w: World, d: WorldData): World {
  const used = new Set([...w.inbox.map((c) => c.def), ...w.scheduled.map((s) => s.def)]);
  // an old event in use may itself lead to another one, so follow those links too
  const old = new Map(w.feed.events.map((e) => [e.id, e]));
  const queue = [...used];
  while (queue.length) {
    const e = old.get(queue.pop()!);
    for (const c of e?.choices ?? []) for (const f of [...c.ok.fx, ...(c.fail?.fx ?? [])]) if (f.op === 'later' && !used.has(f.event)) { used.add(f.event); queue.push(f.event); }
  }
  const fresh = new Set(d.events.map((e) => e.id));
  const kept = w.feed.events.filter((e) => used.has(e.id) && !fresh.has(e.id)).map((e) => ({ ...e, followUp: true }));
  // a step the player still has keeps working, even if it was dropped upstream
  const same = (a: OwnStep, b: OwnStep) => a.task === b.task && (a.kind === 'if') === (b.kind === 'if') && plain(a.text) === plain(b.text);
  const mine = new Set(Object.entries(w.sops).flatMap(([t, s]) => s!.versions.flatMap((v) => all(v.steps).flatMap((x) => (x.t !== 'wait' && x.text ? `${t}:${plain(x.text)}` : [])))));
  const steps = [...(d.steps ?? []), ...(w.feed.steps ?? []).filter((x) => mine.has(`${x.task}:${plain(x.text)}`) && !d.steps?.some((y) => same(x, y)))];
  return { ...w, feed: { updatedOn: d.updatedOn, values: Object.fromEntries(d.assumptions.map((a) => [a.id, a.value])), events: structuredClone([...d.events, ...kept]), rewrites: structuredClone(d.rewrites ?? []), ...(steps.length && { steps: structuredClone(steps) }) } };
}
