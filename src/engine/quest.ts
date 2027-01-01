/** Big goals, and problems that fit the size of your business. How hard both are follows how you did before. */
import { CHALLENGES, type Challenge, type Measure } from '../data/challenges';
import { activeStudents, allSites, branches, cash, clamp, log, money, monthlyPicture, post, rand, siteOf } from './core';
import { addDays, addMonths, daysBetween, dayOf, showDate, weekday } from './dates';
import { drawEvent, part, stageOf } from './effects';
import { liftDistrict, standing } from './market';
import { outcomes } from './results';
import { addCard } from './sim';
import type { Card, CardView, Quest, Result, World } from './types';

const since = (w: World, d?: string) => (d ? daysBetween(d, w.date) : 9999);
const POINTS: Measure[] = ['pass', 'standing', 'mood', 'family', 'energy'];
export const allChallenges = (w: World): Challenge[] => [...CHALLENGES, ...(w.feed.challenges ?? [])];
export const hardness = (w: World) => w.hard ?? 1;

/** What a goal is measured by, today. */
export function measure(w: World, k: Measure): number {
  switch (k) {
    case 'students': return activeStudents(w).length;
    case 'profit': return monthlyPicture(w).business;
    case 'branches': return branches(w).length;
    case 'audience': return Math.round(w.business.audience);
    case 'family': case 'energy': return Math.round(w.me[k]);
    case 'mood': return w.staff.length ? Math.round(w.staff.reduce((n, s) => n + s.mood, 0) / w.staff.length) : 0;
    case 'standing': { const d = [...new Set(allSites(w).map((at) => siteOf(w, at).base))]; return Math.round(d.reduce((n, x) => n + standing(w, x), 0) / d.length); }
    case 'pass': { const l = outcomes(w).filter((o) => since(w, o.date) <= 180); return l.length ? Math.round(l.filter((o) => o.met).length / l.length * 100) : 0; }
  }
}
export const NAMES: Record<Measure, string> = { students: 'Students', profit: 'Profit a month', branches: 'Branches', pass: 'Students who reach their goal', standing: 'Your name in your districts', mood: 'Mood of the team', family: 'Family', energy: 'Energy', audience: 'Followers' };
export const showGoal = (k: Measure, n: number) => (k === 'profit' ? money(n) : k === 'pass' ? `${n}%` : POINTS.includes(k) ? `${n} of 100` : n.toLocaleString('en-US'));

/** The line to reach, or not to fall below. Undefined when it makes no sense today. */
export function goalFor(w: World, c: Challenge): number | undefined {
  const now = measure(w, c.kind), h = hardness(w);
  if (c.how === 'keep') {
    if (POINTS.includes(c.kind)) { const g = Math.round(Math.min(85, c.by * (0.85 + 0.15 * h))); return now >= g + 6 ? g : undefined; }
    return now > 0 ? Math.round(now * (1 - (100 - c.by) / 100 / Math.sqrt(h)) / (c.kind === 'profit' ? 100_000 : 1)) * (c.kind === 'profit' ? 100_000 : 1) : undefined;
  }
  if (c.kind === 'branches') return now >= 10 ? undefined : now + Math.max(1, Math.round(c.by * h / 1.4));
  if (POINTS.includes(c.kind)) { const g = Math.round(now + c.by * h); return now > 0 && g <= 95 ? g : undefined; }
  if (now <= 0) return undefined;
  const g = now * (1 + c.by * h / 100); return c.kind === 'profit' ? Math.ceil(g / 100_000) * 100_000 : Math.max(now + 3, Math.ceil(g));
}
/** Up to three goals that fit you today, new ones first. */
export function choices(w: World): Challenge[] {
  const s = stageOf(w), done = new Map((w.quests ?? []).map((q) => [q.id, q.on])), last = w.quests?.at(-1)?.id;
  const l = allChallenges(w).filter((c) => s >= c.stage[0] && s <= c.stage[1] && c.id !== last && goalFor(w, c) !== undefined && (c.kind !== 'pass' || outcomes(w).filter((o) => since(w, o.date) <= 180).length >= 10) && (c.kind !== 'mood' || w.staff.length >= 3))
    .map((c) => ({ c, v: rand(w) + Math.min(3, since(w, done.get(c.id)) / 700) + (c.twist ? 0.4 : 0) })).sort((a, b) => b.v - a.v).map((x) => x.c);
  const out: Challenge[] = []; for (const c of l) if (!out.some((x) => x.kind === c.kind)) out.push(c);
  return out.slice(0, 3);
}
export const prizeFor = (w: World, c: Challenge) => Math.max(500_000, part(w, c.prize * Math.sqrt(hardness(w))));
export function begin(w: World, c: Challenge) {
  const goal = goalFor(w, c); if (goal === undefined) return;
  const until = addMonths(w.date, c.months), h = hardness(w);
  w.quest = { id: c.id, title: c.title, kind: c.kind, how: c.how, base: measure(w, c.kind), goal, from: w.date, until, prize: prizeFor(w, c) };
  for (const t of c.twist ?? []) (w.twists ??= []).push({ knob: t.knob, times: Math.round((1 + (t.times - 1) * clamp(h, 0.6, 1.8)) * 100) / 100, until, label: t.label });
  log(w, 'market', `Big goal: ${c.title}`, { detail: `${NAMES[c.kind]}: ${c.how === 'keep' ? 'not below' : 'from ' + showGoal(c.kind, w.quest.base) + ' to'} ${showGoal(c.kind, goal)} by ${showDate(until, true)}.`, major: true });
}
/** From 0 to 1. For "keep" goals it is the time that has passed. */
export const progress = (w: World, q: Quest) => clamp(q.how === 'keep' ? daysBetween(q.from, w.date) / Math.max(1, daysBetween(q.from, q.until)) : (measure(w, q.kind) - q.base) / Math.max(1, q.goal - q.base), 0, 1);

function finish(w: World, q: Quest, won: boolean) {
  delete w.quest; w.quests = [...(w.quests ?? []), { id: q.id, title: q.title, on: w.date, won, goal: `${NAMES[q.kind]}: ${showGoal(q.kind, q.goal)}` }];
  const c = allChallenges(w).find((x) => x.id === q.id); if (c?.twist) w.twists = w.twists?.filter((t) => !(t.until === q.until && c.twist!.some((x) => x.label === t.label)));
  w.hard = Math.round(clamp(hardness(w) + (won ? 0.2 : -0.25), 0.5, 2.5) * 100) / 100; w.seen.quest = w.date;
  if (!won) { w.business.reputation = clamp(w.business.reputation - 2); for (const s of w.staff) s.mood = clamp(s.mood - 3); }
  log(w, 'market', won ? `You did it: ${q.title}` : `Not this time: ${q.title}`, { major: true, tone: won ? 'good' : 'bad', detail: `${NAMES[q.kind]}: ${showGoal(q.kind, measure(w, q.kind))}. The goal was ${showGoal(q.kind, q.goal)}.` });
  addCard(w, 'questEnd', { won: won ? 1 : 0, title: q.title, kind: q.kind, goal: q.goal, now: measure(w, q.kind), prize: q.prize });
}

/** Can the business carry a serious problem? Then one may come. If things are bad already, the game leaves you alone. */
export function canCarry(w: World): boolean {
  const m = monthlyPicture(w); return stageOf(w) >= 3 && m.net > 0 && cash(w) > (m.fees - m.business) * 2 && w.me.energy > 35;
}
/** Every day: watch the goal, offer a new one, and send something serious to those who can carry it. */
export function questDay(w: World) {
  if (w.small && !w.quest) return;
  if (w.twists?.some((t) => t.until < w.date)) w.twists = w.twists.filter((t) => t.until >= w.date);
  const q = w.quest, day = dayOf(w.date);
  if (q) {
    const now = measure(w, q.kind);
    if (q.how === 'grow' ? now >= q.goal : w.date >= q.until && now >= q.goal) finish(w, q, true);
    else if (w.date >= q.until || (q.how === 'keep' && day === 1 && since(w, q.from) > 45 && now < q.goal)) finish(w, q, false);
  } else if (!w.inbox.length && stageOf(w) >= 2 && since(w, w.seen.quest) >= 14) {
    const l = choices(w); w.seen.quest = w.date; if (l.length) addCard(w, 'quest', Object.fromEntries(l.map((c, i) => [`c${i}`, c.id])));
  }
  // your managers come to you with what is not theirs to decide
  if (weekday(w.date) === 1 && !w.inbox.length && stageOf(w) >= 3 && since(w, w.seen.board) >= 18 && (w.projects?.length ?? 0) < 3 && rand(w) < 0.6) {
    const c = drawEvent(w, 'board'); if (c) { w.seen[c.def] = w.date; w.seen.board = w.date; w.inbox.push(c); }
  }
  if (day === 12 && !w.inbox.length && since(w, w.seen.big) >= 75 / Math.max(0.7, hardness(w)) && canCarry(w) && rand(w) < 0.45 + 0.15 * hardness(w)) {
    const c = drawEvent(w, 'big'); if (c) { w.seen[c.def] = w.date; w.seen.big = w.date; w.inbox.push(c); }
  }
}

const offered = (w: World, c: Card) => [0, 1, 2].map((i) => allChallenges(w).find((x) => x.id === c.ctx[`c${i}`])).filter((x): x is Challenge => !!x && goalFor(w, x) !== undefined);
export const QUEST_CARDS: Record<string, { view(w: World, c: Card): CardView; resolve(w: World, c: Card, id: string): Result }> = {
  quest: {
    view(w, c) {
      const h = hardness(w);
      return { dept: 'market', title: 'What do you want next?', body: `Pick one big goal. ${h > 1.1 ? 'They are harder, because you keep winning.' : h < 0.9 ? 'They are easier this time.' : ''}`.trim(), choices: [
        ...offered(w, c).map((x) => ({ id: x.id, label: x.title, hint: `${NAMES[x.kind]}: ${x.how === 'keep' ? 'stay above' : `${showGoal(x.kind, measure(w, x.kind))} to`} ${showGoal(x.kind, goalFor(w, x)!)} · ${x.months} months${x.twist ? ` · ${x.twist.map((t, i) => (i ? t.label.toLowerCase() : t.label)).join(', ')}` : ''} · Prize ${money(prizeFor(w, x))}` })),
        { id: 'no', label: 'No big goal now', hint: 'You get asked again in two months' }] };
    },
    resolve(w, _c, id) {
      const x = allChallenges(w).find((k) => k.id === id); if (!x) { w.seen.quest = addDays(w.date, 46); return { title: 'A quiet time', text: 'No big goal for now.', causes: [] }; }
      begin(w, x); return { title: x.title, text: `${x.body} You have until ${showDate(w.quest?.until ?? w.date, true)}.`, causes: [], tone: 'good' };
    },
  },
  questEnd: {
    view(_w, c) {
      const won = c.ctx.won === 1, k = c.ctx.kind as Measure, stats: [string, string][] = [['Goal', showGoal(k, Number(c.ctx.goal))], ['You', showGoal(k, Number(c.ctx.now))]];
      return won ? { dept: 'market', title: `You did it: ${c.ctx.title}`, body: 'How do you use the prize?', stats, choices: [{ id: 'cash', label: 'Keep the money', hint: `You get ${money(Number(c.ctx.prize))}` }, { id: 'team', label: 'Share it with the team', hint: 'They are happier' }, { id: 'city', label: 'Give free seats in your districts', hint: 'Your name grows' }] }
        : { dept: 'market', title: `Not this time: ${c.ctx.title}`, body: 'The next goals will be easier.', stats, choices: [{ id: 'ok', label: 'Carry on' }] };
    },
    resolve(w, c, id) {
      if (c.ctx.won !== 1) return { title: 'You carry on', text: 'Nobody wins every year.', causes: [] };
      if (id === 'team') { for (const s of w.staff) s.mood = clamp(s.mood + 12); return { title: 'The team celebrates', text: 'They will remember this one.', causes: [], tone: 'good' }; }
      if (id === 'city') { for (const at of allSites(w)) liftDistrict(w, siteOf(w, at).base, 6); w.business.reputation = clamp(w.business.reputation + 2); return { title: 'Your name grows', text: 'Families talk about it.', causes: [], tone: 'good' }; }
      const n = Number(c.ctx.prize); post(w, 'event', n, `Prize: ${c.ctx.title}`); return { title: 'Money in the bank', text: `${money(n)}.`, causes: [], tone: 'good' };
    },
  },
};
