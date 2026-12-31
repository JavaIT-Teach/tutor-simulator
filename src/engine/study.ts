/**
 * The head of teaching. Reads every failed test, says what lets people down most, and offers fixes the player can pick.
 * Fixes that go on every month only work while a head of teaching is there to run them.
 */
import type { Card, CardView, Fix, Outcome, Result, World } from './types';
import { activeStudents, behind, cash, clamp, clone, inOffice, log, measureCost, money, num, on, openGroups, post, teachers } from './core';
import { addDays, dayOf, daysBetween } from './dates';
import { onTrack, outcomes } from './results';
import { addCard } from './sim';

export type Reason = 'teacher' | 'away' | 'far' | 'slow' | 'day';
export const REASONS: Record<Reason, { name: string; ours: boolean }> = {
  teacher: { name: 'Weak lessons', ours: true }, far: { name: 'Too much to learn in the time', ours: true }, away: { name: 'Missed lessons', ours: true },
  slow: { name: 'They learn slowly', ours: false }, day: { name: 'A bad day at the test', ours: false },
};
const KIND: [RegExp, Reason][] = [[/lessons, worth about/, 'teacher'], [/^Came to /, 'away'], [/long way still to go/, 'far'], [/need more time than most/, 'slow'], [/^A bad day/, 'day']];
/** What was written down on the day of the test. The biggest minus is the reason. */
function reasonOf(w: World, o: Outcome): Reason {
  const e = w.log.find((l) => l.date === o.date && l.title === `${o.name} did not reach their goal`), worst = e?.causes.filter((c) => (c.points ?? 0) < 0).sort((a, b) => a.points! - b.points!)[0];
  return KIND.find(([r]) => worst && r.test(worst.label))?.[1] ?? 'far';
}
export const SPAN = 180;
export interface Study { all: number; failed: number; why: { id: Reason; n: number }[]; people: { id: number; name: string; met: number; all: number; skill: number; weak: boolean }[]; behind: number }
export function study(w: World): Study {
  const list = outcomes(w).filter((o) => daysBetween(o.date, w.date) <= SPAN), bad = list.filter((o) => !o.met), by = new Map<Reason, number>();
  for (const o of bad) { const r = reasonOf(w, o); by.set(r, (by.get(r) ?? 0) + 1); }
  const rate = list.length ? 1 - bad.length / list.length : 0;
  const row = (id: number, name: string, skill: number) => { const mine = list.filter((o) => (o.teacher ?? 0) === id), met = mine.filter((o) => o.met).length; return { id, name, met, all: mine.length, skill, weak: skill < 50 || (mine.length >= 5 && met / mine.length < rate - 0.15) }; };
  const people = [...teachers(w).map((t) => row(t.id, t.name, t.skill)), ...(openGroups(w).some((g) => !g.teacher) || list.some((o) => !o.teacher) ? [row(0, 'You', w.me.skill)] : [])];
  return { all: list.length, failed: bad.length, why: [...by].map(([id, n]) => ({ id, n })).sort((a, b) => b.n - a.n), people: people.sort((a, b) => Number(b.weak) - Number(a.weak) || a.skill - b.skill), behind: activeStudents(w).filter((s) => !onTrack(w, s)).length };
}

// ---------------- what to do about it ----------------
export interface Remedy { id: string; label: string; hint: string; does: string; on: boolean; locked?: string; score: number }
export const FIXES: Record<Fix, { label: string; does: string; for: Reason[] }> = {
  extra: { label: 'An extra class for those behind', does: 'They learn faster', for: ['far', 'slow'] },
  mock: { label: 'Practice tests before the real one', does: 'Fewer bad days', for: ['day'] },
  calls: { label: 'Call after every missed lesson', does: 'More people come', for: ['away'] },
  dates: { label: 'Promise less when people join', does: 'Goals that fit the time', for: ['far', 'slow'] },
};
/** The weakest hired teacher who has not just been on a course. */
const pupil = (w: World) => teachers(w).filter((t) => t.skill < 80 && (!w.seen[`course:${t.id}`] || daysBetween(w.seen[`course:${t.id}`]!, w.date) > 120)).sort((a, b) => a.skill - b.skill)[0];
/** Every fix, the one that answers the biggest problem first. */
export function remedies(w: World, st = study(w)): Remedy[] {
  const count = (r: Reason[]) => st.why.filter((x) => r.includes(x.id)).reduce((n, x) => n + x.n, 0), t = pupil(w), price = num(w, 'teach.course'), weak = t && st.people.find((p) => p.id === t.id)?.weak;
  const cost: Record<Fix, string> = { extra: `${money(measureCost(w, { extra: w.date }))} a month`, mock: `${money(measureCost(w, { mock: w.date }))} a month`, calls: 'Free · Uses your account rep’s time', dates: 'Free · Slightly fewer people ask' };
  return [
    ...(t ? [{ id: `course:${t.id}`, label: `Send ${t.name.split(' ')[0]} on a course`, hint: `Costs ${money(price)}`, does: 'Better lessons', on: false, score: count(['teacher']) * 1.2 + (weak ? 3 : 0) + 0.5, ...(cash(w) < price && { locked: 'Not enough cash' }) }] : []),
    ...(Object.keys(FIXES) as Fix[]).map((k) => ({ id: k, label: FIXES[k].label, hint: cost[k], does: FIXES[k].does, on: !!w.fixes?.[k], score: count(FIXES[k].for) - (k === 'dates' ? 0.4 : 0), ...(k === 'calls' && !w.staff.some((s) => s.role === 'assistant') && { locked: 'You need an assistant' }) })),
  ].sort((a, b) => b.score - a.score);
}
function apply(w: World, id: string, want = true): Result {
  if (id.startsWith('course:')) {
    const t = w.staff.find((s) => s.id === Number(id.slice(7))), price = num(w, 'teach.course'); if (!t || cash(w) < price) return { title: 'Not possible now', text: '', causes: [] };
    post(w, 'wages', -price, `A course for ${t.name}`); w.seen[`course:${t.id}`] = w.date; const was = Math.round(t.skill);
    t.skill = clamp(t.skill + (95 - t.skill) * num(w, 'teach.courseGain') / 100, 0, 95); t.mood = clamp(t.mood + 5);
    log(w, 'team', `${t.name} went on a course`, { detail: `Teaching ${was} to ${Math.round(t.skill)} out of 100.`, tone: 'good' });
    return { title: `${t.name.split(' ')[0]} is on the course`, text: `Teaching goes from ${was} to ${Math.round(t.skill)} out of 100.`, causes: [], tone: 'good' };
  }
  const k = id as Fix; if (!FIXES[k]) return { title: '', text: '', causes: [] };
  w.fixes = { ...w.fixes }; if (want) w.fixes[k] = w.date; else delete w.fixes[k];
  log(w, 'teaching', want ? `Started: ${FIXES[k].label.toLowerCase()}` : `Stopped: ${FIXES[k].label.toLowerCase()}`);
  return { title: want ? 'It starts this week' : 'Stopped', text: want ? `${FIXES[k].does}. It shows in results after a few months.` : '', causes: [], tone: want ? 'good' : undefined };
}
export const setFix = (w0: World, id: string, want = true): { world: World; result: Result } => { const w = clone(w0), result = apply(w, id, want); return { world: w, result }; };

/** Once a week: the head watches lessons, helps the teachers, and runs what you agreed. */
export function studyWeek(w: World) {
  const x = inOffice(w, 'head'); if (!x) return;
  const t = teachers(w), up = (1 + x.skill / 25) / Math.max(1, t.length) * num(w, 'staff.coach') / 100;
  for (const s of t) s.skill = clamp(s.skill + Math.max(0, 92 - s.skill) * up);
  if (on(w, 'extra')) { const n = Math.ceil(behind(w) / 8) * num(w, 'staff.teacherLesson'); if (n) post(w, 'wages', -n, 'Extra class'); }
  if (on(w, 'calls')) { const a = w.staff.find((s) => s.role === 'assistant'); if (a) a.minutes += Math.round(activeStudents(w).length * 0.6); }
}
/** On the first: practice tests. On the tenth: what the head has found, if there is anything left to decide. */
export function studyDay(w: World) {
  const x = inOffice(w, 'head'); if (!x) return;
  if (dayOf(w.date) === 1 && on(w, 'mock')) { const n = measureCost(w, { mock: w.date }); if (n) post(w, 'supplies', -n, 'Practice tests'); }
  if (dayOf(w.date) !== 10 && w.date !== addDays(x.from, 7)) return;
  if (w.inbox.some((c) => c.def === 'weak') || (w.seen.weak && daysBetween(w.seen.weak, w.date) < 25)) return;
  const st = study(w); if (st.failed >= 3 && st.failed / st.all > 0.2 && remedies(w, st).some((r) => !r.on && !r.locked && r.score >= 1)) { w.seen.weak = w.date; addCard(w, 'weak'); }
}
/** In one line, what the head would say. */
export function verdict(st: Study): string {
  const top = st.why[0]; if (!top) return 'Nobody failed lately.';
  const weak = st.people.find((p) => p.weak && p.all >= 5);
  return `${weak ? `${weak.name === 'You' ? 'Your own' : `${weak.name.split(' ')[0]}’s`} students fail most. ` : ''}Main reason: ${REASONS[top.id].name.toLowerCase()}.`;
}
export const STUDY_CARDS: Record<string, { view(w: World, c: Card): CardView; resolve(w: World, c: Card, id: string): Result }> = {
  weak: {
    view(w) {
      const st = study(w), list = remedies(w, st).filter((r) => !r.on && r.score >= 0.5).slice(0, 3), best = list.find((r) => !r.locked)?.id;
      return { dept: 'teaching', title: 'Why students fail', body: verdict(st), stats: [['Failed', `${st.failed} of ${st.all}`], ...st.why.slice(0, 2).map((x) => [REASONS[x.id].name, String(x.n)] as [string, string])],
        choices: [...list.map((r) => ({ id: r.id, label: r.label, hint: `${r.hint} · ${r.does}`, ...(r.locked ? { locked: r.locked } : r.id === best && { best: 'it answers the biggest problem' }) })), { id: 'ok', label: 'Change nothing now' }] };
    },
    resolve: (w, _c, id) => (id === 'ok' ? { title: '', text: '', causes: [] } : apply(w, id)),
  },
};
/** A plan makes people more ready to try again. */
export const planned = (w: World) => (inOffice(w, 'head') ? [{ label: 'The head of teaching showed them a plan', add: 0.12 }] : []);
