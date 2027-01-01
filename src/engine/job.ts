/** Working for somebody else: the boss, the timetable, pay, and other workplaces. */
import jobsJson from '../data/jobs.json';
import type { Card, CardView, ChoiceView, Part, PrivateWork, Result, StudentsRule, World } from './types';
import { cash, clamp, clone, log, money, num, openGroups, post, rand, randInt, week, working } from './core';
import { addDays, addMonths, dayOf, daysBetween, monthOf, prevMonthStart, showDate } from './dates';
import { addCard, later, salaryFor } from './sim';
import { roll } from './effects';

export interface Workplace { id: string; name: string; short: string; pay: string; hours: number; parts: Part[]; private: PrivateWork; students: StudentsRule; skill: number; byGroup: boolean }
export const WORKPLACES = jobsJson.jobs as Workplace[];
export const workplace = (id: string) => WORKPLACES.find((j) => j.id === id)!;
/** The last day, if you give notice today. */
export function noticeEnd(w: World): string {
  const { noticeAmount: n, noticeUnit } = w.setup;
  return noticeUnit === 'months' ? addMonths(w.date, n) : addDays(w.date, n);
}
type Act = (w: World) => void;
const act = (w0: World, f: Act): World => { const w = clone(w0); f(w); return w; };
const round = (n: number) => Math.round(n / 100_000) * 100_000;
const first = (c: Card) => c.def === 'newTerm';

// ---------------- asking your boss ----------------
export const bossBlock = (w: World) => w.job.status !== 'employed' ? 'You are leaving' : w.job.askedOn && daysBetween(w.job.askedOn, w.date) < 75 ? `Ask again after ${showDate(addDays(w.job.askedOn, 75))}` : w.inbox.length ? 'Something else needs you first' : undefined;
export const askBoss = (w0: World) => act(w0, (w) => { if (!bossBlock(w)) addCard(w, 'bossTalk'); });
/** The part of the day you would get back: the evening first, because that is when most people can study. */
const freePart = (w: World): Part | undefined => (w.setup.busyParts.length < 2 ? undefined : (['evening', 'afternoon', 'morning'] as Part[]).find((p) => w.setup.busyParts.includes(p)));
const LESS = 0.3, half = (n: number) => Math.round(n * 2) / 2;
/** One more group at work: its hours, and the same pay an hour as the rest of your week. */
export const oneMoreGroup = (w: World) => { const hours = num(w, 'job.groupHours'); return { hours, pay: round(w.job.salary * hours / Math.max(hours, w.setup.jobHours)) }; };
/** You typed it wrong, or your contract changed. */
export const correctJob = (w0: World, salary: number, hours: number) => act(w0, (w) => {
  if (!working(w) || !(salary > 0) || !(hours >= 1 && hours <= 70)) return;
  w.job.salary = w.setup.salary = Math.round(salary); w.setup.jobHours = half(hours);
});
function bossView(w: World, c: Card): CardView {
  const part = freePart(w), g = oneMoreGroup(w), choices: ChoiceView[] = [];
  if (!first(c)) choices.push({ id: 'raise', label: 'Ask for 10% more pay', hint: 'They may say no', locked: w.job.raisedOn && daysBetween(w.job.raisedOn, w.date) < 300 ? 'You had a raise this year' : undefined });
  choices.push({ id: 'more', label: 'Take one more group', hint: `${g.hours} more hours · Pays ${money(g.pay)} more`, locked: w.setup.jobHours + g.hours > 56 ? 'Your week is full' : undefined });
  choices.push({ id: 'less', label: part ? `Ask for free ${part}s` : 'Ask for free evenings', hint: `Pays ${money(round(w.job.salary * LESS))} less · They may say no`, locked: part ? undefined : 'You only work one part of the day' });
  choices.push({ id: 'ok', label: first(c) ? 'Keep my timetable' : 'Nothing today' });
  return { dept: 'job', title: first(c) ? 'The new term' : 'Time with your boss', body: first(c) ? 'Your boss plans the timetable. What do you want?' : 'The door is open. What do you ask for?',
    stats: [['Pay', money(w.job.salary)], ['Hours a week', String(w.setup.jobHours)], ['How they see you', w.job.goodwill >= 65 ? 'Well' : w.job.goodwill >= 40 ? 'Fine' : 'Badly']], choices };
}
function bossAnswer(w: World, c: Card, id: string): Result {
  w.job.askedOn = w.date;
  if (id === 'ok') return { title: '', text: '', causes: [] };
  const liked = { label: 'How your boss sees you', add: (w.job.goodwill - 50) * 0.01 };
  if (id === 'more') {
    const { hours, pay: more } = oneMoreGroup(w); w.job.salary += more; w.setup.jobHours += hours; w.job.goodwill = clamp(w.job.goodwill + 6);
    log(w, 'job', 'You took one more group at work', { detail: `${money(more)} more a month, ${hours} more hours a week.`, causes: c.causes });
    return { title: 'One more group', text: 'Your boss writes your name in before you finish the sentence.', causes: [] };
  }
  if (id === 'raise') {
    const r = roll(w, 0.35, [liked, { label: 'How well you teach', add: (w.me.skill - 55) * 0.012 }]);
    if (!r.ok) { w.job.goodwill = clamp(w.job.goodwill - 3); return { title: 'Not this year', text: '“Show me results first. Then we talk.”', causes: r.causes, tone: 'bad' }; }
    w.job.salary = round(w.job.salary * 1.1); w.job.raisedOn = w.date; log(w, 'job', 'Your boss raised your pay', { detail: `${money(w.job.salary)} a month now.`, causes: r.causes, major: true, tone: 'good' });
    return { title: 'You get the raise', text: `${money(w.job.salary)} a month from now on.`, causes: r.causes, tone: 'good' };
  }
  const part = freePart(w)!, r = roll(w, first(c) ? 0.6 : 0.5, [liked]);
  if (!r.ok) { w.job.goodwill = clamp(w.job.goodwill - 4); return { title: `Your ${part}s stay full`, text: '“That is when the children come. I need you then.”', causes: r.causes, tone: 'bad' }; }
  w.setup.busyParts = w.setup.busyParts.filter((p) => p !== part); w.setup.jobHours = Math.max(8, half(w.setup.jobHours * (1 - LESS))); w.job.salary -= round(w.job.salary * LESS);
  log(w, 'job', `Your ${part}s are free now`, { detail: `Work pays ${money(w.job.salary)} a month.`, causes: r.causes, major: true });
  return { title: `Your ${part}s are free`, text: `Work pays ${money(w.job.salary)} now.`, causes: r.causes, tone: 'good' };
}

// ---------------- other workplaces ----------------
export const typicalPay = (w: World, id: string) => num(w, workplace(id).pay);
export const lookBlock = (w: World): string | undefined => w.job.status === 'notice' ? 'You are already leaving' : w.scheduled.some((x) => x.def === 'jobAnswer') || w.job.next ? 'You are waiting for an answer' : w.job.lookedOn && daysBetween(w.job.lookedOn, w.date) < 60 ? `Try again after ${showDate(addDays(w.job.lookedOn, 60))}` : undefined;
/** What would stop you from taking this job with the students you teach yourself. */
function clash(w: World, j: Workplace): string | undefined {
  if (j.private !== 'allowed' && w.students.some((s) => s.status === 'active' || s.status === 'paused')) return 'They forbid private lessons, and you have students';
  if (openGroups(w).some((g) => !g.teacher && j.parts.includes(g.part))) return 'You teach your own group at that time';
  return undefined;
}
export const applyBlock = (w: World, id: string) => (working(w) && w.job.kind === id ? 'You work in one now' : lookBlock(w) ?? clash(w, workplace(id)));
export const jobOdds = (w: World, id: string) => clamp(0.6 + (w.me.skill - workplace(id).skill) * 0.045, 0.04, 0.92);
export const applyFor = (w0: World, id: string) => act(w0, (w) => {
  if (applyBlock(w, id)) return;
  w.job.lookedOn = w.date; w.me.energy = clamp(w.me.energy - 2);
  log(w, 'job', `You applied: ${workplace(id).name.toLowerCase()}`);
  later(w, randInt(w, 7, 18), 'jobAnswer', { job: id });
});
function startJob(w: World) {
  const n = w.job.next!, j = workplace(n.kind), month = `${w.date.slice(0, 8)}01`;
  // the old job pays what is still open
  const last = (dayOf(w.date) <= num(w, 'job.payDay') ? salaryFor(w, prevMonthStart(w.date)) : 0) + (dayOf(w.date) > 1 ? salaryFor(w, month) : 0);
  if (last) post(w, 'salary', last, 'Last pay from your old job');
  w.setup.hasJob = true; w.setup.jobHours = j.hours; w.setup.busyParts = [...j.parts]; w.setup.privateWork = j.private; w.setup.employerStudents = j.students; w.setup.noticeAmount = 14; w.setup.noticeUnit = 'days'; w.setup.salary = n.salary;
  w.job = { status: 'employed', salary: n.salary, goodwill: 55, kind: j.id, from: w.date, byGroup: j.byGroup }; delete w.permitOn;
  w.commitments = w.commitments.filter((c) => !c.label.startsWith('Cover classes'));
  const boss = w.contacts.find((c) => c.kind === 'employer'); if (boss) { boss.stance = 50; delete boss.lastMet; boss.meetings = 0; }
  log(w, 'job', `First day: ${j.name.toLowerCase()}`, { detail: `${money(n.salary)} a month.`, major: true, tone: 'good' });
  later(w, 3, 'newTerm');
}
/** Every morning. True when the old job ended because a new one starts. */
export function jobDay(w: World): boolean { if (!w.job.next || w.date < w.job.next.on) return false; startJob(w); return true; }

// ---------------- getting better ----------------
export const courseBlock = (w: World) => w.scheduled.some((x) => x.def === 'courseDone') ? 'You are on a course now' : w.seen.courseDone && daysBetween(w.seen.courseDone, w.date) < 150 ? 'You finished one not long ago' : cash(w) < num(w, 'job.course') ? 'Not enough cash' : undefined;
export const takeCourse = (w0: World) => act(w0, (w) => {
  if (courseBlock(w)) return;
  post(w, 'event', -num(w, 'job.course'), 'Teaching course');
  w.commitments.push({ id: w.nextId++, label: 'Teaching course', hours: 4, until: addDays(w.date, 56), weeklyPay: 0 });
  later(w, 56, 'courseDone'); log(w, 'teaching', 'You started a teaching course', { major: true });
});

// ---------------- week by week ----------------
export function jobWeek(w: World) {
  if (w.job.status !== 'employed') return;
  const own = week(w).lessons, tired = w.me.energy < 42;
  w.job.goodwill = clamp(w.job.goodwill + (tired ? -1.2 : w.job.goodwill < 60 ? 0.25 : 0) - (own > 14 ? 0.5 : 0));
  // teaching every day makes you better, up to a point
  if (!tired) w.me.skill = clamp(w.me.skill + 0.1, 0, Math.max(w.me.skill, 78));
  if (w.job.goodwill >= 22 || w.inbox.some((c) => c.def === 'bossWarning')) return;
  const warned = w.job.warnedOn ? daysBetween(w.job.warnedOn, w.date) : 999;
  if (warned > 120) { w.job.warnedOn = w.date; addCard(w, 'bossWarning', {}, [{ label: tired ? 'You come to work exhausted' : 'Small things added up at work' }]); } else if (warned > 28 && w.job.goodwill < 18 && rand(w) < 0.3) {
    w.job = { ...w.job, status: 'notice', noticeGivenOn: w.date, endsOn: noticeEnd(w) };
    addCard(w, 'sacked', {}, [{ label: 'They warned you before' }]); log(w, 'job', 'They let you go', { detail: `Last day: ${showDate(w.job.endsOn!, true)}.`, major: true, tone: 'bad', causes: [{ label: 'They warned you before' }] });
  }
}
/** Four times a year there is a moment to ask for something. */
export function jobMonth(w: World) {
  if (w.job.status === 'employed' && [3, 6, 9, 12].includes(monthOf(w.date)) && !bossBlock({ ...w, inbox: [] }) && !w.inbox.some((c) => c.def === 'bossTalk')) addCard(w, 'bossTalk', {}, [{ label: 'The timetable changes this month' }]);
}

export const JOB_CARDS: Record<string, { view(w: World, c: Card): CardView; resolve(w: World, c: Card, id: string): Result }> = {
  newTerm: { view: bossView, resolve: bossAnswer }, bossTalk: { view: bossView, resolve: bossAnswer },
  bossWarning: {
    view: () => ({ dept: 'job', title: 'Your boss is not happy', body: 'One more problem and they look for somebody else.', choices: [
      { id: 'sorry', label: 'Promise to do better', hint: '3 extra hours a week for a month' }, { id: 'explain', label: 'Explain that you are tired', hint: 'Not certain' }, { id: 'shrug', label: 'Say nothing', hint: 'They may let you go' }] }),
    resolve(w, c, id) {
      if (id === 'sorry') { w.commitments.push({ id: w.nextId++, label: 'Extra work for your boss', hours: 3, until: addDays(w.date, 28), weeklyPay: 0 }); w.job.goodwill = clamp(w.job.goodwill + 18); return { title: 'You get another chance', text: 'You are the first one in for a month.', causes: c.causes }; }
      if (id === 'shrug') { w.job.goodwill = clamp(w.job.goodwill - 4); return { title: 'The room goes quiet', text: 'You hear them ask about you next door.', causes: c.causes, tone: 'bad' }; }
      const r = roll(w, 0.5, [{ label: 'How well you teach', add: (w.me.skill - 55) * 0.012 }]); w.job.goodwill = clamp(w.job.goodwill + (r.ok ? 14 : -3));
      return r.ok ? { title: 'They listen', text: '“Then sleep. I need you here in May.”', causes: r.causes, tone: 'good' } : { title: 'They do not listen', text: '“Everybody here is tired.”', causes: r.causes, tone: 'bad' };
    },
  },
  sacked: {
    view: (w) => ({ dept: 'job', title: 'They let you go', body: `You are paid until ${w.job.endsOn ? showDate(w.job.endsOn) : 'your last day'}.`, choices: [{ id: 'ok', label: 'Make a plan', go: 'you' }] }),
    resolve: () => ({ title: '', text: '', causes: [] }),
  },
  jobAnswer: {
    view(w, c) {
      const j = workplace(String(c.ctx.job));
      if (!c.ctx.pay) return { dept: 'job', title: 'They chose somebody else', body: `${j.name}: “We liked you. Come back with more experience.”`, choices: [{ id: 'ok', label: 'Carry on' }] };
      return { dept: 'job', title: `${j.name}: you got it`, body: j.private === 'allowed' ? 'Private lessons are allowed.' : j.private === 'noPaidWork' ? 'Private lessons are forbidden.' : 'Private lessons and adverts are forbidden.',
        stats: [['Pay', money(Number(c.ctx.pay))], ['You have now', working(w) ? money(w.job.salary) : 'no job'], ['Hours a week', `${j.hours}${working(w) ? `, now ${w.setup.jobHours}` : ''}`], ['Busy', j.parts.map((p) => `${p}s`).join(', ')]],
        choices: [{ id: 'yes', label: 'Take the job', hint: working(w) ? `You start after your notice, ${showDate(addDays(noticeEnd(w), 1))}` : 'You start in a week', locked: w.job.status === 'notice' ? 'You are already leaving' : clash(w, j) },
          ...(c.ctx.asked ? [] : [{ id: 'ask', label: 'Ask for 10% more', hint: 'They may take it back' }]), { id: 'no', label: working(w) ? 'Stay where I am' : 'Say no' }] };
    },
    resolve(w, c, id) {
      const pay = Number(c.ctx.pay), j = workplace(String(c.ctx.job));
      if (id === 'ask') {
        const r = roll(w, 0.45, [{ label: 'How well you teach', add: (w.me.skill - j.skill) * 0.02 }]);
        if (!r.ok && rand(w) < 0.35) return { title: 'They take the offer back', text: '“We have another person who is happy with it.”', causes: r.causes, tone: 'bad' };
        addCard(w, 'jobAnswer', { ...c.ctx, asked: 1, pay: r.ok ? round(pay * 1.1) : pay }, c.causes);
        return r.ok ? { title: 'They agree', text: `${money(round(pay * 1.1))} a month.`, causes: r.causes, tone: 'good' } : { title: 'The offer stays as it is', text: '“That is what we pay.”', causes: r.causes };
      }
      if (id !== 'yes') return { title: '', text: '', causes: [] };
      const was = working(w), on = was ? addDays(noticeEnd(w), 1) : addDays(w.date, 7);
      if (was) w.job = { ...w.job, status: 'notice', noticeGivenOn: w.date, endsOn: addDays(on, -1) };
      w.job.next = { kind: j.id, salary: pay, on, parts: [...j.parts], strict: j.private !== 'allowed' };
      log(w, 'job', `You accepted a job: ${j.name.toLowerCase()}`, { detail: `You start on ${showDate(on, true)}.`, major: true });
      return { title: `You start on ${showDate(on)}`, text: was ? 'You give notice where you are.' : 'A salary again, and less time.', causes: [], tone: 'good' };
    },
  },
  courseDone: {
    view: () => ({ dept: 'teaching', title: 'You finished the course', body: 'Your lessons are better, and it is on paper.', choices: [{ id: 'ok', label: 'Good' }] }),
    resolve: () => ({ title: '', text: '', causes: [] }),
  },
};
/** Called when the letter arrives, so that looking at the card changes nothing. */
export function answerArrives(w: World, ctx: Card['ctx']): Card['ctx'] {
  const id = String(ctx.job); if (rand(w) > jobOdds(w, id)) return { job: id };
  return { job: id, pay: round(typicalPay(w, id) * (0.88 + rand(w) * 0.24) * clamp(1 + (w.me.skill - workplace(id).skill) * 0.006, 0.95, 1.15)) };
}
export const courseGain = (w: World) => { w.me.skill = clamp(w.me.skill + (92 - w.me.skill) * 0.14, 0, 92); };

