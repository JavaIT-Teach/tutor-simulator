import peopleJson from '../data/people.json';
import type { Cause, Group, Role, Staff, World } from './types';
import { ROLES, knob, inOffice, managerOf, per, siteOf, canTakeGroup, clamp, clone, isTrader, log, money, newId, num, openGroups, membersOf, groupName, pick, post, rand, randInt, addToFactor } from './core';
import { dayOf, daysBetween, daysInMonth, monthOf, yearOf } from './dates';
import { mayPlace } from './auto';
import { giveFaces } from './faces';
import { hoursOf, strain, weekOf } from './sales';
import { partingCost } from './office';
import { addCard, later } from './sim';
import { follow } from './grow';

/** A shorter contract costs its share of a full one. */
export const usual = (w: World, role: Role, hours?: number) => (role === 'assistant' ? num(w, 'staff.assistantMonth') * (hours ?? num(w, 'staff.assistantHours')) / num(w, 'staff.assistantHours') : num(w, ROLES[role].pay));
/** What others would pay this person. Good teachers cost more. */
export const worth = (w: World, s: Staff) => usual(w, s.role, s.hours) * (w.real && s.role === 'teacher' ? clamp(0.7 + s.skill * 0.006, 0.85, 1.25) : 1);
const round = (n: number, role: Role) => (role !== 'teacher' ? Math.round(n / 50_000) * 50_000 : Math.round(n / 5_000) * 5_000);
export const offers = (w: World, role: Role, hours?: number) => [0.85, 1, 1.25].map((k) => round(usual(w, role, hours) * k, role));
export const roleName = (r: Role) => ROLES[r].name;
const first = (s: Staff) => s.name.split(' ')[0]!;

const ABOUT: Record<Role, string[]> = {
  assistant: ['Two years at a phone shop', 'Studies in the mornings', 'Ran the front desk of a clinic', 'Worked in a big language center', 'First job after school', 'Sold tours for three summers'],
  teacher: ['Just finished university', 'Four years at a state school', 'IELTS 8, never taught a group', 'Six years in a big center', 'Taught children at a summer camp', 'Taught adults online for two years'],
  sales: ['Led a team at a phone company', 'Ran a call center', 'Sold flats for six years', 'Head of the front desk in a big center', 'Built the sales team of a gym', 'Two years in insurance'],
  marketing: ['Ran the channel of a big gym', 'Three years at an advertising agency', 'Films everything', 'Sold phones online', 'Built a popular channel', 'Marketing at a chain of cafés'],
  hr: ['Hired drivers for a taxi company', 'Six years at a bank', 'Staff manager in a private school', 'Two years at a job agency', 'Ran the team of a call center', 'Studied psychology'],
  finance: ['Counted money for a building company', 'Five years at a bank', 'Did the books of three cafés', 'Worked at the tax office', 'Finance at a chain of pharmacies', 'Studied economics'],
  head: ['Trained teachers for six years', 'Wrote a course for a big center', 'Examiner for speaking tests', 'Deputy head of a language school', 'Taught for fifteen years', 'Ran the IELTS department of a center'],
  support: ['Last year of university', 'IELTS 7, no experience yet', 'Gave homework help for a year', 'Former student of a big center', 'Tutored younger cousins for years', 'Teaching assistant at a private school'],
  manager: ['Ran a language center for four years', 'Managed a clothes shop', 'Deputy head of a school', 'Looked after a sports club', 'Ran the front desk of a hotel', 'Managed a clinic'],
};
export const hiring = (w: World) => w.scheduled.find((s) => s.def === 'applicants') ?? w.inbox.find((c) => c.def === 'applicants');
/** Alone you can look after eight people. With an HR director only money, rooms and students set the limit. */
export const mostStaff = (w: World) => (w.real && w.business.form !== 'company' ? num(w, 'law.staffMax') : inOffice(w, 'hr') ? Infinity : 8);
export const hireBlock = (w: World, role?: Role, at?: number): string | undefined => (!isTrader(w) ? 'Become a sole trader first' : hiring(w) ? 'You are already looking' : w.real && w.business.form !== 'company' && w.staff.length >= num(w, 'law.staffMax') ? 'Sole traders may hire five people. Open a company in Money' : w.staff.length >= mostStaff(w) + (role === 'hr' ? 1 : 0) ? 'Eight people is all you can look after. An HR director can take more' : (role === 'hr' || role === 'marketing' || role === 'finance' || role === 'head' || role === 'sales') && w.staff.some((s) => s.role === role) ? 'You have one already' : role === 'manager' && (siteOf(w, at).space !== 'own' || managerOf(w, at)) ? (managerOf(w, at) ? 'This branch has a manager' : 'You need your own room first') : undefined);
export const lookFor = (w0: World, role: Role, wage: number, hours?: number, at?: number): World => {
  if (hireBlock(w0, role, at)) return w0;
  const w = clone(w0), k = wage / usual(w, role, hours);
  log(w, 'team', `You are looking for ${ROLES[role].a}`, { detail: `You offer ${money(wage)} ${per(role)}.` });
  later(w, randInt(w, 3, k < 0.95 ? 12 : 7), 'applicants', { role, wage, ...(hours && { hours }), ...(at && { at }) });
  return w;
};
/** The names on file. A big team needs more, so first names and family names are mixed, women's with women's and men's with men's. */
function freshNames(taken: Set<string>): string[] {
  const list = peopleJson.staff.filter((n) => !taken.has(n)); if (list.length >= 3) return list;
  const two = peopleJson.staff.map((n) => n.split(' ') as [string, string]), her = (x: string) => /[ao]va$|ina$/.test(x), his = (x: string) => /[oe]v$/.test(x);
  const mixed = two.flatMap(([a, x]) => two.filter(([, y]) => (her(x) && her(y)) || (his(x) && his(y))).map(([, y]) => `${a} ${y}`)).filter((n) => !taken.has(n));
  // in a very big team two people may share a name
  return mixed.length >= 3 ? mixed : [...peopleJson.staff];
}
/** Three people who answered. What you offer decides who comes. */
export function applicants(w: World, role: Role, wage: number, hours?: number, o: { at?: number; better?: number } = {}) {
  const k = wage / usual(w, role, hours), taken = new Set([...w.staff, ...w.candidates].map((s) => s.name)), names = freshNames(taken), abouts = [...ABOUT[role]];
  w.candidates = Array.from({ length: 3 }, () => {
    const roll = () => clamp(22 + rand(w) * 62 + (k - 1) * 60 + (o.better ?? 0), 8, 96), name = pick(w, names); names.splice(names.indexOf(name), 1);
    const about = pick(w, abouts); abouts.splice(abouts.indexOf(about), 1);
    return { id: newId(w), name, role, from: w.date, wage: round(wage * (0.96 + rand(w) * 0.12), role), owed: 0, skill: roll(), warm: roll(), loyal: clamp(30 + rand(w) * 60), mood: 68, minutes: 0, about, ...(hours && { hours }), ...(o.at && { at: o.at }) };
  });
  giveFaces(w);
}
export const trait = (n: number) => (n >= 75 ? 'very strong' : n >= 58 ? 'good' : n >= 40 ? 'fair' : 'weak');
export function hire(w: World, s: Staff, causes: Cause[] = [], byHr = false) {
  s.from = w.date; w.staff.push(s); w.candidates = [];
  if (byHr) s.papers = 'full'; else addCard(w, 'papers', { wid: s.id });
  if (s.role === 'marketing' && w.adBudget === undefined) addCard(w, 'adBudget', { wid: s.id });
  if (s.role === 'teacher' && !(byHr && mayPlace(w))) addCard(w, 'firstDay', { wid: s.id });
  log(w, 'team', `${s.name} works for you now`, { detail: `${roleName(s.role)}, ${money(s.wage)} ${per(s.role)}.`, causes, major: true, tone: 'good' });
}
/** Pay what is owed, then hand their groups to somebody who is free. */
export function goodbye(w: World, s: Staff, title: string, causes: Cause[] = [], extra = 0, /** How many of their students may follow them. */ share = extra ? 0.5 : 1) {
  if (s.role !== 'teacher') s.owed += Math.round(s.wage * Math.min(dayOf(w.date), daysBetween(s.from, w.date)) / daysInMonth(yearOf(w.date), monthOf(w.date)));
  if (s.owed + extra) post(w, 'wages', -(s.owed + extra), `Last pay for ${s.name}`);
  if (share) follow(w, s, share);
  w.staff = w.staff.filter((x) => x !== s);
  for (const x of w.students) if (x.support === s.id) delete x.support;
  const mine = openGroups(w).filter((g) => g.teacher === s.id), left: string[] = [];
  for (const g of mine) {
    const next = w.staff.find((x) => x.role === 'teacher' && canTakeGroup(w, g.id, x.id));
    if (next) g.teacher = next.id; else if (canTakeGroup(w, g.id)) delete g.teacher; else { g.teacher = -1; left.push(groupName(w, g)); }
    for (const x of membersOf(w, g.id)) addToFactor(x, 'Their teacher left', -4);
  }
  log(w, 'team', title, { detail: `${mine.length ? `${mine.length} ${mine.length === 1 ? 'group has' : 'groups have'} a new teacher.` : ''}${left.length ? ` Nobody can teach: ${left.join('; ')}.` : ''}`.trim(), causes, major: true, tone: 'bad' });
}
export const letGo = (w0: World, id: number): World => {
  const w = clone(w0), s = w.staff.find((x) => x.id === id);
  if (s) { if (s.papers === 'none' && rand(w) < 0.3) later(w, randInt(w, 10, 40), 'sys:inspect', {}, [{ label: `${s.name} worked without papers, and told somebody` }]); goodbye(w, s, `You let ${s.name} go`, [], partingCost(w, s)); }
  for (const x of w.staff) x.mood = clamp(x.mood - 7);
  return w;
};
export const payMore = (w0: World, id: number, percent: number): World => {
  const w = clone(w0), s = w.staff.find((x) => x.id === id)!;
  s.wage = round(s.wage * (1 + percent / 100), s.role); s.mood = clamp(s.mood + percent * 1.1);
  log(w, 'team', `${s.name} earns more now`, { detail: `${money(s.wage)} ${per(s.role)}.` });
  return w;
};
export const assign = (w0: World, gid: number, teacher?: number): World => {
  if (!canTakeGroup(w0, gid, teacher)) return w0;
  const w = clone(w0), g = w.groups.find((x) => x.id === gid)!, was = g.teacher;
  if (was === teacher) return w0;
  if (teacher) g.teacher = teacher; else delete g.teacher;
  if (was !== -1) for (const s of membersOf(w, gid)) addToFactor(s, 'A new teacher', -2);
  log(w, 'team', `${teacher ? first(w.staff.find((s) => s.id === teacher)!) : 'You'} took over a group`);
  return w;
};
export const teacherOf = (w: World, g: Group) => w.staff.find((s) => s.id === g.teacher);

/** On the first of the month: pay, and think about whether this job is worth it. */
export function payday(w: World) {
  for (const s of w.staff) {
    if (s.role !== 'teacher') { const all = daysInMonth(yearOf(w.date), monthOf(w.date)); s.owed += Math.round(s.wage * Math.min(1, daysBetween(s.from, w.date) / all)); }
    if (s.owed) post(w, 'wages', -Math.round(s.owed * knob(w, 'wages')), `Pay for ${s.name}`);
    s.owed = 0;
  }
}
const overworked = (w: World, s: Staff) => { const t = weekOf(w, s); return t.care + t.tasks > hoursOf(w, s); };
export function teamMonth(w: World): { quits?: Staff; causes: Cause[] } {
  payday(w);
  const hr = inOffice(w, 'hr'), care = hr && hr.mood > 40 ? clamp((hr.warm - 35) * 0.06, 0, 4) : 0;
  for (const s of w.staff) {
    if (s.going) continue;
    const pay = (s.wage / worth(w, s) - 1) * 22, groups = openGroups(w).filter((g) => g.teacher === s.id).length;
    const load = s.role === 'teacher' ? (groups > 4 ? -(groups - 4) * 3 : groups ? 0 : -8) : s.role === 'assistant' ? -Math.min(7, Math.max(overworked(w, s) ? 4 : 0, (strain(w, s) - 1) * 14)) : 0;
    s.mood = clamp(s.mood + clamp(pay, -5, 4) + load + (s.loyal - 55) * 0.05 + (60 - s.mood) * 0.12 + (s === hr ? 0 : care));
    if (s.mood < 42 && rand(w) < (42 - s.mood) / 40 + 0.1)
      return { quits: s, causes: [...(pay < -1 ? [{ label: w.real && s.skill > 60 ? 'Good teachers are paid more elsewhere' : 'Others pay more for this work' }] : []), ...(load < 0 ? [{ label: s.role === 'teacher' && !groups ? 'No groups to teach' : 'Too much work' }] : []), { label: 'How they feel about the job' }] };
  }
  return { causes: [] };
}
