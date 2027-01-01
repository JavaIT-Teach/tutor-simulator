import { autoResult } from './auto';
import goalsJson from '../data/goals.json';
import type { Aim, Card, CardView, Cause, ISODate, Outcome, Result, Student, World } from './types';
import { addToFactor, activeStudents, canAdvertise, cash, clamp, clone, log, money, num, on, openGroups, post, rand, randInt, newId } from './core';
import { addDays, daysBetween, showDate, yearOf } from './dates';
import { payerOf, remember } from './people';
import { spread } from './market';
import { roll } from './effects';
import { addCard, studentLeaves } from './sim';
import { delegate, helper } from './team';
import { planned } from './study';
import { giveSupport, supportFree, supportOf, supportPlaces, supportQuality, supports } from './support';

interface Goal { goal: string; short: string; who: string; ask: string; days?: number[]; day?: string; or?: string; atLeast?: number; step?: number; book?: boolean }
const GOALS = goalsJson.goals as Goal[];
const goalOf = (goal: string) => GOALS.find((g) => g.goal === goal) ?? GOALS[GOALS.length - 1]!;
export const goalsFor = (adult: boolean) => GOALS.filter((g) => g.who === 'all' || g.who === (adult ? 'adult' : 'pupil')).map((g) => g.goal);
export const testName = (goal: string) => goalOf(goal).short;

// ---------------- how good their English is ----------------
const MIDDLE = { 1: 3.6, 2: 4.7, 3: 5.9 } as const, NEXT = { 1: 4, 2: 5.5 } as const;
/** One hidden scale for everyone, close to the IELTS band. */
export const english = (s: Student) => (s.aim ? s.aim.start + (s.aim.want - s.aim.start) * s.progress / 100 + (s.aim.extra ?? 0) : MIDDLE[s.level]);
export const stage = (n: number) => (n >= 7 ? 'C1' : n >= 5.5 ? 'B2' : n >= 4 ? 'B1' : 'A2');
export const levelOf = (s: Student) => stage(Math.max(english(s), { 1: 0, 2: 4, 3: 5.5 }[s.level]));
/** What one lesson adds. A better lesson adds a lot more, and every step up is harder than the last. */
const gain = (w: World, quality: number, now: number, flair = 1) => num(w, 'learn.hundred') / 100 * (w.setup.lessonMinutes / 90) * (quality / 72) ** 1.6 * flair * clamp(1.25 - (now - 4) * 0.13, 0.5, 1.4);
const lessonsIn = (w: World, days: number) => Math.max(0, days) / 7 * w.setup.lessonsPerWeek * 0.85;

function dateFor(w: World, g: Goal): ISODate {
  if (!g.day) return addDays(w.date, randInt(w, g.days![0]!, g.days![1]!));
  const y = yearOf(w.date);
  return [y, y + 1, y + 2].flatMap((x) => [`${x}-${g.day}`, ...(g.or ? [`${x}-${g.or}`] : [])]).sort().find((d) => daysBetween(w.date, d) >= g.atLeast!)!;
}
/** Give a student a start, a target and a date. `keep` is for people from older careers, who keep the share they had already done. */
export function makeAim(w: World, s: Student, o: { keep?: boolean; again?: boolean } = {}) {
  const g = goalOf(s.goal), old = s.aim, [lo, hi] = goalsJson.starts[s.level] as [number, number], now = old ? english(s) : lo + rand(w) * (hi - lo);
  s.flair ??= 0.82 + rand(w) * 0.36;
  const by = o.again ? addDays(w.date, randInt(w, 60, 110)) : dateFor(w, g), hoped = Math.max(0.3, gain(w, 70, now) * lessonsIn(w, daysBetween(w.date, by)) * (0.84 + rand(w) * 0.5) * (on(w, 'dates') ? 0.85 : 1));
  const done = o.keep ? Math.min(85, s.progress) / 100 : 0, start = o.again ? old!.start : now - hoped / (1 - done) * done;
  let want = o.again ? old!.want : now + hoped;
  if (g.step && !o.again) want = on(w, 'dates') ? Math.max(Math.ceil((now + 0.1) / g.step) * g.step, Math.floor(want / g.step) * g.step) : Math.max(Math.ceil((now + 0.3) / g.step) * g.step, Math.round(want / g.step) * g.step);
  want = Math.min(want, 8.5); if (want - start < 0.2) want = start + 0.2;
  s.aim = { goal: s.goal, from: w.date, by, start, want, sum: 0, n: 0, came: s.attended, missed: s.missed, tries: (o.again ? old!.tries : 0) + 1, hist: o.again ? old!.hist : [[w.date, now]] };
  s.progress = clamp((now - start) / (want - start) * 100, 0, 99);
}
/** After a lesson. */
export function learn(w: World, s: Student, quality: number) {
  const a = s.aim; if (!a) return;
  a.sum += quality; a.n++;
  const before = s.progress; study(w, s, quality, 1, true);
  if (before < 100 && s.progress >= 100 && goalOf(a.goal).book && daysBetween(w.date, a.by) > 28 && !autoResult(w, 'ready', { sid: s.id })) addCard(w, 'ready', { sid: s.id });
}
/** `own` is one of their usual lessons. */
export function study(w: World, s: Student, quality: number, lessons: number, own = false) {
  const a = s.aim!, add = gain(w, quality, english(s), s.flair) * (quality > 0 && own && on(w, 'extra') && !onTrack(w, s, false) ? 1 + num(w, 'teach.extra') / 100 : 1) * lessons / (a.want - a.start) * 100, to = s.progress + add;
  s.progress = Math.min(100, to); if (to > 100) a.extra = (a.extra ?? 0) + (to - 100) / 100 * (a.want - a.start);
  if (s.level < 3 && english(s) >= NEXT[s.level as 1 | 2]) {
    s.level = (s.level + 1) as 2 | 3;
    log(w, 'students', `${s.name} is ${stage(NEXT[(s.level - 1) as 1 | 2])} now`, { detail: `After ${s.attended} lessons. A group at the old level may soon be too easy.`, tone: 'good', causes: [{ label: `Lessons worth about ${Math.round(a.sum / Math.max(1, a.n))} out of 100` }] });
    addToFactor(s, 'They moved up a level', 5);
  }
}
/** Where they will be on the day if lessons go on as they are. */
export function forecast(w: World, s: Student, extra = false, /** Count the help of a support teacher? */ help = true): number {
  const a = s.aim; if (!a) return english(s);
  const q = a.n > 5 ? a.sum / a.n : openGroups(w).find((x) => x.id === s.groupId)?.lastQuality ?? 65;
  const x = help ? supportOf(w, s) : undefined, more = x && s.status === 'active' ? gain(w, supportQuality(x), english(s), a.n > 20 ? s.flair : 1) * num(w, 'support.lessons') * Math.max(0, daysBetween(w.date, a.by)) / 7 : 0;
  return english(s) + more + gain(w, q, english(s), a.n > 20 ? s.flair : 1) * (extra ? 1 + num(w, 'teach.extra') / 100 : 1) * (s.status === 'active' ? lessonsIn(w, daysBetween(w.date, a.by)) : 0);
}
export const onTrack = (w: World, s: Student, extra = false, help = true) => !s.aim || forecast(w, s, extra, help) >= s.aim.want - 0.05;

// ---------------- in words ----------------
const half = (n: number) => (Math.round(n * 2) / 2).toFixed(1);
const mark = (got: number, want: number) => clamp(Math.round(70 + (got - want) * 22), 5, 99);
export function needs(a: Pick<Aim, 'goal' | 'want'>): string {
  return a.goal === 'an IELTS exam' ? half(a.want) : '70 of 100';
}
export const aimText = (a: Pick<Aim, 'goal' | 'want'>) => `${testName(a.goal)}, needs ${needs(a)}`;
/** IELTS in bands. Every other goal as a mark out of 100, where 70 is enough. */
export const score = (goal: string, n: number, want: number) => (goal === 'an IELTS exam' ? half(n) : `${mark(n, want)}`);
export const nowText = (s: Student) => (s.aim ? `about ${score(s.aim.goal, english(s), s.aim.want)}` : levelOf(s));
export function gotText(o: Pick<Outcome, 'goal' | 'got' | 'want' | 'met'>): string {
  switch (o.goal) {
    case 'an IELTS exam': return `IELTS ${half(o.got)}`;
    case 'university entrance': return o.met ? `${Math.max(70, mark(o.got, o.want))} of 100, admitted` : `${Math.min(69, mark(o.got, o.want))} of 100, not admitted`;
    case 'school grades': return o.met ? 'a 5 at school' : o.got >= o.want - 0.4 ? 'a 4 at school' : 'a 3 at school';
    case 'a job interview': return o.met ? 'got the job' : 'did not get the job';
    case 'moving abroad': return o.met ? 'passed the visa interview' : 'did not pass the visa interview';
    default: return o.met ? 'can speak freely now' : 'still gets stuck when speaking';
  }
}

// ---------------- the day itself ----------------
export const outcomes = (w: World) => w.results ?? [];
/** Take the test today. Everything that decided it is written down. */
export function sit(w: World, s: Student, gone = false): Outcome {
  const a = s.aim!, g = goalOf(a.goal), chance = (rand(w) + rand(w) - 1) * 0.25, luck = chance < 0 && on(w, 'mock') ? chance / 2 : chance, raw = english(s) + luck, got = g.step ? Math.round(raw / g.step) * g.step : raw, met = got >= a.want - 0.001;
  const group = w.groups.find((x) => x.id === s.groupId), who = group?.teacher && group.teacher > 0 ? w.staff.find((x) => x.id === group.teacher) : undefined;
  const o: Outcome = { id: newId(w), sid: s.id, name: s.name, goal: a.goal, start: a.hist[0]?.[1] ?? a.start, want: a.want, got, met, date: w.date, months: Math.max(1, Math.round(daysBetween(s.joinedOn ?? a.from, w.date) / 30.4)), ...(who && { teacher: who.id }), ...(gone && { gone }) };
  (w.results ??= []).push(o);
  const q = a.n ? a.sum / a.n : 0, came = s.attended - a.came, all = came + s.missed - a.missed, need = a.want - (a.hist[a.hist.length - 1]?.[1] ?? a.start);
  const causes: Cause[] = a.n ? [
    { label: `${who ? `${who.name.split(' ')[0]}’s lessons` : 'Your lessons'}, worth about ${Math.round(q)} out of 100`, points: Math.round((q - 68) * 1.2) },
    ...(all ? [{ label: `Came to ${came} of ${all} lessons`, points: Math.round((came / all - 0.85) * 60) || 0 }] : []),
    { label: (s.flair ?? 1) >= 1 ? 'They learn quickly' : 'They need more time than most', points: Math.round(((s.flair ?? 1) - 1) * 50) },
    { label: luck >= 0 ? 'A good day' : 'A bad day', points: Math.round(luck * 30) },
    ...(!met && need > 0.4 ? [{ label: 'There was a long way still to go', points: -Math.round(need * 10) }] : []),
  ].sort((x, y) => Math.abs(y.points!) - Math.abs(x.points!)) : [];
  const near = !met && got >= a.want - 0.5, share = gone ? 0.35 : 1;
  w.business.reputation = clamp(w.business.reputation + (met ? (100 - w.business.reputation) / 30 : near ? -0.8 : -1.9) * (a.told && !met ? 0.5 : 1) * share);
  spread(w, s, (met ? 6 : near ? -2 : -4.5) * share);
  log(w, 'students', met ? `${s.name} reached their goal` : `${s.name} did not reach their goal`, { detail: `Result: ${gotText(o)}. ${a.goal === 'an IELTS exam' ? `They needed ${needs(a)}. ` : ''}${gone ? 'They had already left you, but people know who taught them.' : `${o.months} ${o.months === 1 ? 'month' : 'months'} with you.`}`, causes, major: true, tone: met ? 'good' : 'bad' });
  if (gone) return o;
  addToFactor(s, met ? 'They got the result they wanted' : 'A result below what they needed', met ? 14 : (near ? -7 : -14) * (a.told ? 0.5 : 1));
  s.trust = clamp(s.trust + (met ? 12 : near ? -5 : -12)); remember(w, s.mind, met ? 'You got them to their goal' : 'The result was not what they needed', met ? 10 : near ? -4 : -9);
  if (who) who.mood = clamp(who.mood + (met ? 4 : -3));
  return o;
}
/** Every day: tests, warnings a month before, and a mark on the chart once a month. */
export function resultsDay(w: World) {
  const first = w.date.endsWith('-01');
  for (const s of w.students) {
    if (s.status === 'left') { if (s.aim?.by === w.date && s.aim.n >= 30 && daysBetween(s.aim.hist[s.aim.hist.length - 1]![0], w.date) < 75) sit(w, s, true); continue; }
    if (s.status !== 'active' && s.status !== 'paused') continue;
    if (!s.aim) makeAim(w, s, { keep: true });
    const a = s.aim!, left = daysBetween(w.date, a.by);
    if (first && a.hist.length < 40) a.hist.push([w.date, english(s)]);
    if (left <= 0) { if (!w.inbox.some((c) => c.ctx.sid === s.id && (c.def === 'goal' || c.def === 'missed'))) { const o = sit(w, s), def = o.met ? 'goal' : 'missed', why = w.log[w.log.length - 1]!.causes, ctx = { sid: s.id, rid: o.id }; if (!delegate(w, def, ctx, why)) addCard(w, def, ctx, why); } }
    else if (left === 35 && s.status === 'active' && a.n >= 8 && forecast(w, s) < a.want - 0.15 && !autoResult(w, 'soon', { sid: s.id })) addCard(w, 'soon', { sid: s.id });
  }
}
/** How often students reach their goal, since a date. */
export function record(w: World, teacher?: number, since = addDays(w.date, -365)) {
  const list = outcomes(w).filter((o) => o.date >= since && (teacher === undefined || (o.teacher ?? 0) === teacher));
  return { met: list.filter((o) => o.met).length, all: list.length };
}

// ---------------- sharing a result ----------------
const own = (w0: World, f: (w: World) => Result): { world: World; result: Result } => { const w = clone(w0), result = f(w); return { world: w, result }; };
export const shareable = (w: World) => outcomes(w).filter((o) => o.met && o.share === 'yes');
export const canAsk = (w: World, o: Outcome) => o.met && !o.share && daysBetween(o.date, w.date) < 540;
/** What they say when you ask to use their story. */
export function askShare(w: World, o: Outcome): Result {
  const s = w.students.find((x) => x.id === o.sid), r = roll(w, 0.62, s ? [{ label: 'How much they trust you', add: (s.trust - 50) * 0.008 }, ...(s.mind.priority === 'status' ? [{ label: 'They like to be seen', add: 0.2 }] : []), ...(s.mind.guarded ? [{ label: 'They are private people', add: -0.2 }] : [])] : []);
  o.share = r.ok ? 'yes' : 'no';
  return r.ok ? { title: 'They say yes', text: canAdvertise(w) ? 'You can post the result, and use it in adverts.' : 'They agree. Your contract does not let you post it yet, so you keep it for later.', causes: r.causes, tone: 'good' } : { title: 'They would rather not', text: '“We are private people.” You respect that.', causes: r.causes };
}
export const askToShare = (w0: World, id: number) => own(w0, (w) => askShare(w, w.results!.find((o) => o.id === id)!));
/** A free post in your own channel. It works once. */
export const storyReach = (o: Outcome) => Math.max(5, Math.round(25 + (o.got - o.start) * 35));
export function publish(w: World, o: Outcome, team = false): Result {
  const more = storyReach(o);
  o.posted = w.date; if (!team) w.me.energy = clamp(w.me.energy - 2); w.business.audience += more; w.business.reputation = clamp(w.business.reputation + 1.5 * (1 - w.business.reputation / 100));
  log(w, 'market', `${team ? 'Your marketing director' : 'You'} posted ${o.name}’s result`, { detail: `${more} new followers.`, tone: 'good' });
  return { title: 'Posted', text: `“${o.name}: ${gotText(o)}.” ${more} people start following you.`, causes: [], tone: 'good' };
}
export const postStory = (w0: World, id: number) => own(w0, (w) => publish(w, w.results!.find((x) => x.id === id)!));

// ---------------- cards ----------------
const subject = (w: World, c: Card) => w.students.find((s) => s.id === c.ctx.sid)!;
const NONE: Result = { title: '', text: '', causes: [] };
const extraCost = (w: World, s: Student) => { const g = openGroups(w).find((x) => x.id === s.groupId); return g?.teacher && g.teacher > 0 ? (w.staff.find((x) => x.id === g.teacher)?.wage ?? 0) * 6 : 0; };
export const RESULT_CARDS: Record<string, { view(w: World, c: Card): CardView; resolve(w: World, c: Card, id: string): Result }> = {
  soon: {
    view(w, c) {
      const s = subject(w, c), a = s.aim, pay = extraCost(w, s); if (!a) return { dept: 'teaching', title: s.name, body: '', choices: [{ id: 'wait', label: 'Carry on' }] };
      return { dept: 'teaching', title: `${s.name} is behind, with a month to go`, body: `The ${goalOf(a.goal).ask} is on ${showDate(a.by)}. At this pace they will probably fall short.`, stats: [['Now', nowText(s)], ['Needs', needs(a)], ['Lessons left', String(Math.round(lessonsIn(w, daysBetween(w.date, a.by))))]],
        choices: [
          ...(supports(w).length && !supportOf(w, s) ? [{ id: 'support', label: 'Send them to your support teacher', hint: `${supportPlaces(w)} free places`, locked: supportFree(w) ? undefined : 'No free place' }] : []),
          { id: 'extra', label: 'Give six extra lessons for free', hint: pay ? `Costs ${money(pay)}` : 'Takes 3 h a week for a month', ...(pay > cash(w) && { locked: 'Not enough cash' }) },
          ...(goalOf(a.goal).book ? [{ id: 'later', label: 'Suggest moving the date by two months', hint: 'They may refuse' }] : []),
          { id: 'tell', label: `Tell ${payerOf(s)} the truth now` }, { id: 'wait', label: 'Say nothing and keep teaching' }] };
    },
    resolve(w, c, id) {
      const s = subject(w, c), a = s.aim; if (!a) return NONE;
      if (id === 'support') { const x = supportFree(w), ok = giveSupport(w, s); return ok ? { title: 'Extra help starts', text: `${x!.name.split(' ')[0]} helps ${s.name} every week, outside the usual lessons.`, causes: [], tone: 'good' } : NONE; }
      if (id === 'extra') {
        const pay = extraCost(w, s); if (pay) post(w, 'wages', -pay, `Extra lessons for ${s.name}`); else w.commitments.push({ id: newId(w), label: `Extra lessons for ${s.name}`, hours: 3, until: addDays(w.date, 28), weeklyPay: 0 });
        study(w, s, 78, 11); addToFactor(s, 'You gave extra lessons', 5); remember(w, s.mind, 'You gave extra lessons before the test', 6);
        return { title: 'Six more lessons', text: `Just the two of you, on the weakest part. ${s.name} is now at ${nowText(s)}.`, causes: [], tone: 'good' };
      }
      if (id === 'later') {
        const r = roll(w, 0.55, [{ label: 'How much they trust you', add: (s.trust - 50) * 0.01 }]);
        if (r.ok) { a.by = addDays(a.by, 60); addToFactor(s, 'The date was moved', -2); return { title: 'A new date', text: `They book ${showDate(a.by)}.`, causes: r.causes, tone: 'good' }; }
        addToFactor(s, 'You wanted to move the date', -4); return { title: 'The date stays', text: '“We have planned everything around it.”', causes: r.causes };
      }
      if (id === 'tell') { a.told = w.date; addToFactor(s, 'You told them they were behind', -3); s.trust = clamp(s.trust + 3); return { title: 'A quiet minute', text: 'Nobody likes it. But nobody will be surprised later.', causes: [] }; }
      return { title: 'You keep teaching', text: 'Perhaps it will be enough.', causes: [] };
    },
  },
  ready: {
    view(w, c) {
      const s = subject(w, c), a = s.aim!;
      return { dept: 'students', title: `${s.name} is ready early`, body: `The ${goalOf(a.goal).ask} is on ${showDate(a.by, true)}. They could do it today.`, stats: [['Now', nowText(s)], ['Needs', needs(a)]], choices: [
        { id: 'book', label: 'Take the test in ten days' }, { id: 'higher', label: 'Aim higher and take three more months', hint: 'Not certain' }, { id: 'keep', label: 'Keep the date and keep working' }] };
    },
    resolve(w, c, id) {
      const s = subject(w, c), a = s.aim!;
      if (id === 'book') { a.by = addDays(w.date, 10); return { title: 'Booked', text: `The test is on ${showDate(a.by)}.`, causes: [] }; }
      if (id === 'higher') {
        const r = roll(w, 0.5, [{ label: 'How much they trust you', add: (s.trust - 50) * 0.01 }]);
        if (!r.ok) return { title: 'This is enough for them', text: `“${needs(a)} is all we need.” The date stays.`, causes: r.causes };
        const now = english(s); a.want = Math.min(9, a.want + 0.5); delete a.extra; s.progress = clamp((now - a.start) / (a.want - a.start) * 100, 0, 99); a.by = addDays(a.by, 90);
        return { title: 'A bigger goal', text: `They need ${needs(a)} by ${showDate(a.by, true)} now.`, causes: r.causes, tone: 'good' };
      }
      return { title: 'The date stays', text: 'Every extra week makes a bad day less dangerous.', causes: [] };
    },
  },
  missed: {
    view(w, c) {
      const s = subject(w, c), o = outcomes(w).find((x) => x.id === c.ctx.rid)!;
      return { dept: 'students', title: `${s.name} did not make it`, body: o.goal === 'an IELTS exam' ? `The result is ${gotText(o)}. They needed ${needs(o)}.` : `The result: ${gotText(o)}.`,
        choices: [
          { id: 'again', label: 'Offer to prepare for another try', hint: 'Not certain' },
          { id: 'half', label: 'Another try, with the first month at half price', hint: `You give up ${money(s.price / 2)}`, ...(s.price / 2 > cash(w) && { locked: 'Not enough cash' }) },
          { id: 'own', label: 'Say what you should have done better', hint: 'Not certain' }, { id: 'bye', label: 'Wish them well', hint: 'Lessons end' }] };
    },
    resolve(w, c, id) {
      const s = subject(w, c), o = outcomes(w).find((x) => x.id === c.ctx.rid)!, end = [{ label: `The result: ${gotText(o)}` }];
      if (id === 'bye') { studentLeaves(w, s, end, 'They did not get what they came for.'); return { title: 'A short goodbye', text: `${payerOf(s)} nods and gathers the papers.`, causes: [] }; }
      const r = roll(w, { again: 0.35, half: 0.55, own: 0.4 }[id as 'again'], [{ label: 'How much they trust you', add: (s.trust - 50) * 0.009 }, { label: o.got >= o.want - 0.5 ? 'It was close' : 'It was far off', add: o.got >= o.want - 0.5 ? 0.18 : -0.12 }, ...planned(w), ...helper(w, c)]);
      if (id === 'own') { w.business.reputation = clamp(w.business.reputation + 1); w.me.skill = clamp(w.me.skill + 0.6, 0, 92); s.trust = clamp(s.trust + 6); }
      if (!r.ok) { studentLeaves(w, s, end, 'They did not get what they came for.'); return { title: 'They stop here', text: id === 'own' ? '“Thank you for saying it.” They still leave.' : '“We will try somewhere else.”', causes: r.causes, tone: 'bad' }; }
      if (id === 'half') post(w, 'fees', -Math.round(s.price / 2), `Half-price month for ${s.name}`);
      makeAim(w, s, { again: true });
      return { title: 'One more try', text: `The new date is ${showDate(s.aim!.by, true)}.`, causes: r.causes, tone: 'good' };
    },
  },
};
/** A new goal for someone who stays after a success. */
export function nextGoal(w: World, s: Student) { const list = goalsFor(s.adult).filter((g) => g !== s.goal); s.goal = list[s.id % list.length]!; makeAim(w, s); }
export const comingTests = (w: World) => activeStudents(w).filter((s) => s.aim).sort((a, b) => (a.aim!.by < b.aim!.by ? -1 : 1));
