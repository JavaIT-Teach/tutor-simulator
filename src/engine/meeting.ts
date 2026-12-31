/**
 * A decision your managers bring to you takes a few steps: you may ask two questions, pick a plan and choose who runs it.
 * Weeks later they report how it is going, and only at the end you see the result. Every number here is a GUESS.
 */
import type { EventChoice, EventDef, Fx } from '../data/events';
import { ROLES, cash, clamp, log, money, newId, randInt } from './core';
import { addDays, daysBetween } from './dates';
import { applyFx, choiceHint, choiceLock, fill, findEvent, metric, part, resolveEvent, roll, staffOf, subjectOf } from './effects';
import { addCard, later } from './sim';
import type { Card, CardView, ChoiceView, Dept, Project, Result, Role, Staff, World } from './types';

const NOTHING: Result = { title: '', text: '', causes: [] };
export const QUESTIONS = 2;
const TOPICS = { risk: 'Will it work?', money: 'What does it bring in?', students: 'What will students say?', team: 'What will the team say?' } as const;
type Topic = keyof typeof TOPICS;
const HOME: Partial<Record<Dept, Role>> = { money: 'finance', team: 'hr', market: 'marketing', teaching: 'head', space: 'manager' };
const LEADERS: Role[] = ['head', 'finance', 'hr', 'marketing', 'manager', 'sales'];
export const isMeeting = (d?: EventDef) => !!d?.board && !d.followUp;
const asked = (c: Card) => String(c.ctx.asked ?? '').split(',').filter(Boolean) as Topic[];
const oddsOf = (w: World, c: EventChoice) => (c.chance ? clamp(c.chance.base + c.chance.mods.reduce((n, m) => n + (metric(w, m.metric) - m.from) * m.per, 0), 0.03, 0.97) : undefined);

/** What a question tells you about one plan. It is always true, for the case that the plan works. */
export function tell(w: World, c: EventChoice, t: Topic): string | undefined {
  const fx = c.ok.fx, tw = (k: string) => fx.reduce((n, f) => (f.op === 'twist' && f.knob === k ? n * f.times : n), 1), words: string[] = [];
  if (t === 'risk') { const p = oddsOf(w, c); if (p !== undefined) words.push(`Works ${Math.round(p * 100)} times in 100`); if ([...fx, ...(c.fail?.fx ?? [])].some((f) => f.op === 'later')) words.push('Will come back to you'); }
  if (t === 'money') { const n = fx.reduce((s, f) => (f.op === 'share' && f.percent > 0 ? s + part(w, f.percent) : s), 0); if (n) words.push(`Brings ${money(n)}`); if (tw('wages') !== 1) words.push(tw('wages') > 1 ? 'Pay goes up' : 'Pay goes down'); if (tw('rent') !== 1) words.push(tw('rent') > 1 ? 'Rent goes up' : 'Rent goes down'); }
  if (t === 'students') { if (tw('demand') !== 1) words.push(tw('demand') > 1 ? 'More people ask' : 'Fewer people ask'); if (tw('leave') !== 1) words.push(tw('leave') > 1 ? 'More students leave' : 'Fewer students leave'); const s = fx.reduce((n, f) => n + (f.op === 'everyone' ? f.satisfaction : f.op === 'business' && f.key === 'reputation' ? f.by : 0), 0); if (s) words.push(s > 0 ? 'Students like it' : 'Students do not like it'); }
  if (t === 'team') { const s = fx.reduce((n, f) => n + (f.op === 'crew' ? f.mood : f.op === 'staff' ? (f.leaves ? -20 : (f.mood ?? 0) / 3) : 0), 0); if (s) words.push(s > 0 ? 'The team likes it' : 'The team does not like it'); }
  return words.slice(0, 2).join(' · ') || undefined;
}
const label = (w: World, c: Card, x: EventChoice) => fill(w, x.label, subjectOf(w, c), staffOf(w, c));
/** What the plan is about, and the plan. */
const facts = (about: string, title: string): [string, string][] => [['pin', about], ['goal', title]];
/** The plans with what you have learned, and the questions that are left. */
export function meetingView(w: World, c: Card, def: EventDef): { choices: ChoiceView[]; asks: ChoiceView[]; left: number } {
  const done = asked(c), left = QUESTIONS - done.length, none: Record<Topic, string> = { risk: 'Safe', money: 'No extra money', students: 'Students do not mind', team: 'The team does not mind' };
  return {
    left,
    choices: def.choices.map((x) => { const hint = choiceHint(w, x)?.split(' · ').filter((h) => h !== 'Not certain' || !done.includes('risk')) ?? []; return { id: x.id, label: label(w, c, x), hint: [...hint, ...done.map((t) => tell(w, x, t) ?? none[t])].join(' · ') || undefined, locked: choiceLock(w, x) }; }),
    asks: left > 0 ? (Object.keys(TOPICS) as Topic[]).filter((t) => !done.includes(t) && def.choices.some((x) => tell(w, x, t))).map((t) => ({ id: `ask:${t}`, label: TOPICS[t] })) : [],
  };
}
export function meet(w: World, c: Card, def: EventDef, id: string): Result {
  if (id.startsWith('ask:')) { c.ctx.asked = [...asked(c), id.slice(4)].join(','); w.inbox.unshift(c); return NOTHING; }
  if (!def.choices.find((x) => x.id === id)?.run) return resolveEvent(w, c, def, id);
  front(w, addCard(w, 'runner', { ...c.ctx, from: def.id, pick: id }, c.causes)); return NOTHING;
}
const front = (w: World, c: Card) => { w.inbox = [c, ...w.inbox.filter((x) => x !== c)]; };

const short = (s?: Staff) => s?.name.split(' ')[0] ?? 'You';
const MINE = 6;
const plan = (w: World, c: Card) => { const def = findEvent(w, String(c.ctx.from)); return { def, x: def?.choices.find((k) => k.id === c.ctx.pick) }; };
/** How much one person helps. The first word is what the player sees. */
export function fit(s: Staff | undefined, dept: Dept): { mods: { label: string; add: number }[]; words: string[] } {
  if (!s) return { mods: [{ label: 'You run it yourself', add: 0.1 }], words: [`${MINE} h a week`, 'Good chance'] };
  const mods = [{ label: `How good ${short(s)} is`, add: clamp((s.skill - 62) * 0.006, -0.18, 0.18) }], words = [s.skill >= 72 ? 'Strong' : s.skill >= 55 ? 'Average' : 'Weak'];
  if (HOME[dept] === s.role) { mods.push({ label: 'It is their own area', add: 0.08 }); words.push('Their own area'); }
  if (s.mood < 50) { mods.push({ label: `${short(s)} is in a bad mood`, add: -0.1 }); words.push('Bad mood'); }
  return { mods, words };
}
const busy = (w: World, id: number) => w.projects?.some((p) => p.who === id);
const candidates = (w: World, dept: Dept) => w.staff.filter((s) => LEADERS.includes(s.role) && !(s.offUntil && s.offUntil > w.date))
  .sort((a, b) => Number(!!busy(w, a.id)) - Number(!!busy(w, b.id)) || Number(b.role === HOME[dept]) - Number(a.role === HOME[dept]) || b.skill - a.skill)
  .filter((s, i, l) => l.findIndex((x) => x.role === s.role) === i).slice(0, 3);

const paid = (f: Fx) => (f.op === 'share' && f.percent < 0) || (f.op === 'cash' && f.amount < 0);
function start(w: World, c: Card, def: EventDef, x: EventChoice, who: number) {
  const id = newId(w), days = randInt(w, 18, 32), title = label(w, c, x), s = w.staff.find((k) => k.id === who);
  const ctx = Object.fromEntries(['sid', 'wid'].filter((k) => c.ctx[k] !== undefined).map((k) => [k, c.ctx[k]!])), p: Project = { id, title, about: fill(w, def.title, subjectOf(w, c), staffOf(w, c)), dept: def.dept, choice: structuredClone(x), who, on: w.date, next: addDays(w.date, days), ctx, mods: fit(s, def.dept).mods };
  (w.projects ??= []).push(p); later(w, days, 'sys:project', { pid: id });
  if (!who) w.commitments.push({ id: newId(w), label: title, hours: MINE, until: addDays(w.date, 60), weeklyPay: 0 });
  const e = log(w, def.dept, title, { detail: `${who ? `${s?.name} runs it.` : 'You run it yourself.'} It is about: ${p.about}.`, causes: c.causes, major: true });
  applyFx(w, x.ok.fx.filter(paid), c, e.id);
}
const drop = (w: World, p: Project) => { w.projects = w.projects?.filter((x) => x !== p); if (!w.projects?.length) delete w.projects; if (!p.who) w.commitments = w.commitments.filter((k) => k.label !== p.title); };
/** A project reaches its next step: first the report from halfway, then the end. */
export function projectDay(w: World, pid: number) {
  const p = w.projects?.find((x) => x.id === pid); if (!p) return;
  if (p.trouble !== undefined) { finish(w, p); return; }
  const s = w.staff.find((x) => x.id === p.who), gone = !!p.who && !s;
  p.trouble = gone || !roll(w, 0.55, p.mods.map((m) => ({ ...m, add: m.add * 1.5 }))).ok;
  p.mods.push(gone ? { label: 'The person who ran it left', add: -0.25 } : p.trouble ? { label: 'It went badly at first', add: -0.2 } : { label: 'It went well from the start', add: 0.12 });
  addCard(w, 'project', { pid, line: randInt(w, 0, 2), ...(s && { wid: s.id }) });
}
function finish(w: World, p: Project) {
  const x = p.choice, c: Card = { id: 0, def: 'projectEnd', date: w.date, ctx: p.ctx, causes: [] };
  drop(w, p);
  // a plan that could not fail still goes badly if nobody helped it: then half of the good part is lost
  const r = roll(w, x.chance?.base ?? 0.85, [...(x.chance?.mods ?? []).map((m) => ({ label: m.label, add: (metric(w, m.metric) - m.from) * m.per })), ...p.mods]), out = r.ok || !x.fail ? x.ok : x.fail, half = !r.ok && !x.fail;
  const cost = (l: Fx[]) => l.reduce((n, f) => (f.op === 'share' && f.percent < 0 ? n + f.percent : n), 0), more = cost(out.fx) - cost(x.ok.fx), fx = out.fx.filter((f) => !paid(f)).map((f) => (half ? weaker(f) : f));
  if (more < 0) fx.push({ op: 'share', percent: more, note: p.title });
  const s = w.staff.find((k) => k.id === p.who), good = r.ok && out.tone !== 'bad', text = `${fill(w, out.text, subjectOf(w, c), staffOf(w, c))}${half ? ' But it took too long, and brought less than you hoped.' : ''}`;
  const e = log(w, p.dept, p.title, { detail: text, causes: r.causes, major: true, tone: good ? out.tone : 'bad' });
  applyFx(w, fx, c, e.id); if (s) { s.mood = clamp(s.mood + (good ? 6 : -5)); if (good) s.skill = clamp(s.skill + 1, 0, 95); }
  addCard(w, 'projectEnd', { title: p.title, about: p.about, text, dept: p.dept, good: good ? 1 : 0, ...(s && { wid: s.id }) }, r.causes);
}
/** Half of the good part. The bad part stays as it is. */
const weaker = (f: Fx): Fx => (f.op === 'share' && f.percent > 0 ? { ...f, percent: Math.round(f.percent / 2) } : f.op === 'twist' && (f.knob === 'demand' ? f.times > 1 : f.times < 1) ? { ...f, times: 1 + (f.times - 1) / 2 } : (f.op === 'business' || f.op === 'me') && f.by > 0 ? { ...f, by: Math.round(f.by / 2) } : f);

const BAD = ['“It costs more than we thought.”', '“People are slower than I hoped.”', '“We started too late, to be honest.”'], GOOD = ['“It goes better than I expected.”', '“We are a week ahead.”', '“People like it so far.”'];
const project = (w: World, c: Card) => w.projects?.find((p) => p.id === c.ctx.pid);
const HELP = -12, PUSH = -8;
export const MEETING_CARDS: Record<string, { view(w: World, c: Card): CardView; resolve(w: World, c: Card, id: string): Result }> = {
  runner: {
    view(w, c) {
      const { def, x } = plan(w, c); if (!def || !x) return { dept: 'team', title: 'The plan is off', body: 'Nobody needs an answer any more.', choices: [{ id: 'ok', label: 'Carry on' }] };
      return { dept: 'team', title: 'Who runs it?', body: '', facts: facts(fill(w, def.title, subjectOf(w, c), staffOf(w, c)), label(w, c, x)), choices: [
        ...candidates(w, def.dept).map((s) => ({ id: `w${s.id}`, who: s.id, label: `${short(s)}, ${ROLES[s.role].name.toLowerCase()}`, hint: fit(s, def.dept).words.join(' · '), locked: busy(w, s.id) ? 'Busy with another plan' : choiceLock(w, x) })),
        { id: 'w0', label: 'You', hint: fit(undefined, def.dept).words.join(' · '), locked: busy(w, 0) ? 'You already run one' : choiceLock(w, x) },
        { id: 'back', label: 'Look at the plans again' }] };
    },
    resolve(w, c, id) {
      const { def, x } = plan(w, c); if (!def || !x) return NOTHING;
      if (id === 'back') { const { from: _f, pick: _p, ...ctx } = c.ctx; front(w, addCard(w, def.id, ctx, c.causes)); return NOTHING; }
      const who = Number(id.slice(1)); start(w, c, def, x, who);
      return { title: who ? `${short(w.staff.find((s) => s.id === who))} starts this week` : 'You start this week', text: 'You hear how it goes in a few weeks.', causes: [] };
    },
  },
  project: {
    view(w, c) {
      const p = project(w, c), s = w.staff.find((x) => x.id === p?.who); if (!p) return { dept: 'team', title: 'The plan is over', body: 'There is nothing left to decide.', choices: [{ id: 'ok', label: 'Carry on' }] };
      const n = -part(w, HELP), k = -part(w, PUSH), poor = (v: number) => (v > cash(w) ? `You need ${money(v)}` : undefined);
      return { dept: p.dept, title: p.trouble ? 'The plan is in trouble' : 'The plan goes well', body: '', facts: facts(p.about, p.title), ...(s ? { quote: (p.trouble ? BAD : GOOD)[Number(c.ctx.line ?? 0)]!.slice(1, -1) } : p.who ? { quote: 'The person who ran this has left' } : {}), choices: p.trouble ? [
        { id: 'help', label: 'Put more money in', hint: `Costs ${money(n)} · Helps a lot`, locked: poor(n) },
        ...(p.who ? [{ id: 'self', label: 'Take over yourself', hint: `${MINE} h a week · Helps`, locked: busy(w, 0) ? 'You already run one' : undefined }] : []),
        { id: 'wait', label: 'Give it time', hint: 'Free · It may fail' },
        { id: 'stop', label: 'Stop it now', hint: 'The money so far is gone' }] : [
        { id: 'wait', label: 'Let them finish', hint: 'Free' },
        { id: 'push', label: 'Make it bigger', hint: `Costs ${money(k)} · More to win, more can go wrong`, locked: poor(k) }] };
    },
    resolve(w, c, id) {
      const p = project(w, c); if (!p) return NOTHING; const s = w.staff.find((x) => x.id === p.who);
      const pay = (percent: number) => applyFx(w, [{ op: 'share', percent, note: p.title }], c, log(w, p.dept, `More money for a plan: ${p.title}`).id);
      if (id === 'stop') { drop(w, p); if (s) s.mood = clamp(s.mood - 6); log(w, p.dept, `You stopped: ${p.title}`, { major: true, tone: 'bad' }); return { title: 'You stop it', text: 'It costs you what you paid, and nothing more.', causes: [] }; }
      if (id === 'help') { pay(HELP); p.mods.push({ label: 'You put more money in', add: 0.22 }); }
      if (id === 'self') { if (s) s.mood = clamp(s.mood - 10); p.who = 0; p.mods.push({ label: 'You took over', add: 0.16 }); w.commitments.push({ id: newId(w), label: p.title, hours: MINE, until: addDays(w.date, 40), weeklyPay: 0 }); }
      if (id === 'push') { pay(PUSH); p.mods.push({ label: 'You made it bigger', add: -0.12 }); p.choice.ok = { ...p.choice.ok, fx: [...p.choice.ok.fx.map(bigger), { op: 'share', percent: 14, note: p.title }] }; }
      const days = randInt(w, 16, 30); p.next = addDays(w.date, days); later(w, days, 'sys:project', { pid: p.id });
      return { title: { help: 'The money helps', self: 'You take over', push: 'You make it bigger' }[id] ?? 'You leave it to them', text: `You see the result around ${daysBetween(w.date, p.next)} days from now.`, causes: [] };
    },
  },
  projectEnd: {
    view: (_w, c) => ({ dept: c.ctx.dept as Dept, title: c.ctx.good ? 'It worked' : 'It did not work', body: String(c.ctx.text), facts: facts(String(c.ctx.about), String(c.ctx.title)), choices: [{ id: 'ok', label: c.ctx.good ? 'Good' : 'Carry on' }] }),
    resolve: () => NOTHING,
  },
};
const bigger = (f: Fx): Fx => (f.op === 'twist' && (f.knob === 'demand' ? f.times > 1 : f.times < 1) ? { ...f, times: clamp(1 + (f.times - 1) * 1.4, 0.55, 1.7) } : f);
/** Plans that are running, for the home screen. */
export const running = (w: World): { id: number; title: string; who: string; days: number; bad?: boolean }[] => (w.projects ?? []).map((p) => ({ id: p.id, title: p.title, who: p.who ? short(w.staff.find((s) => s.id === p.who) ?? { name: 'Nobody' } as Staff) : 'You', days: Math.max(0, daysBetween(w.date, p.next)), bad: p.trouble }));
