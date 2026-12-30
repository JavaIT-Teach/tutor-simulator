/** "Is this a good idea?" answered before the money is spent. Sums only, from numbers the player can see. No random draws, no hidden traits. */
import type { Role } from '../data/sops';
import type { Group, Staff, Student, World } from './types';
import { activeStudents, adminHours, cash, enquiriesLately, groupMax, groupName, isRegistered, canTeach, lessonsAMonth, membersOf, money, monthlyPicture, myGroups, num, onTask, openGroups, prepNeeded, roomCostPerMonth, waiting, week } from './core';
import { adResults, studentWorth } from './market';
import { hiring, usual } from './staff';
import { showDate, addDays } from './dates';

export interface Advice { tone: 'good' | 'mid' | 'bad'; word: string; lines: string[] }
const people = (n: number) => `${n} ${n === 1 ? 'student' : 'students'}`, h1 = (n: number) => `${Math.round(n * 10) / 10} ${Math.abs(Math.round(n * 10) / 10) === 1 ? 'hour' : 'hours'}`;
/** How long the cash lasts if a month ends with this result. */
const lasts = (w: World, net: number) => (net >= 0 ? undefined : Math.max(0, cash(w)) / -net);
const cashLine = (w: World, net: number) => { const m = lasts(w, net); return m === undefined ? `Your month would end ${money(net)} up.` : `Your month would end ${money(-net)} down. Cash would last until about ${showDate(addDays(w.date, Math.round(Math.min(m, 60) * 30.4)), true)}.`; };

// ---------------- groups ----------------
/** What one group brings and costs in a month, before tax. */
export function groupMoney(w: World, g: Pick<Group, 'place' | 'teacher'> & { id?: number }, extra: Student[] = []) {
  const m = [...(g.id === undefined ? [] : membersOf(w, g.id).filter((s) => s.status === 'active')), ...extra], fees = m.reduce((t, s) => t + s.price, 0);
  const room = g.place === 'room' ? roomCostPerMonth(w) : 0, t = w.staff.find((s) => s.id === g.teacher), pay = t ? t.wage * lessonsAMonth(w) : 0, each = m.length ? fees / m.length : w.business.price;
  return { fees, room, pay, left: Math.round(fees - room - pay), count: m.length, need: Math.max(1, Math.ceil((room + pay) / Math.max(1, each))) };
}
export function groupAdvice(w: World, place: 'room' | 'online', teacher: number | undefined, who: Student[]): Advice {
  const m = groupMoney(w, { place, teacher }, who), hours = teacher ? 0 : w.setup.lessonsPerWeek * (w.setup.lessonMinutes + (place === 'room' ? num(w, 'time.lessonOverhead') : 0)) / 60 + num(w, 'time.prepPerGroup');
  const tired = hours > 0 && week(w).rest - hours < num(w, 'time.restNeed') - 5, full = m.need > groupMax(w, place), moved = who.filter((s) => s.status === 'active').length;
  const lines = [m.room + m.pay ? `It costs ${money(m.room + m.pay)} a month and needs ${people(m.need)} to break even. You chose ${who.length}.` : 'It costs nothing to run.', ...(who.length ? [m.left >= 0 ? `It would leave ${money(m.left)} a month.` : `It would lose ${money(-m.left)} a month.`] : []), ...(moved ? [`${moved} of them pay you already, so they bring nothing new.`] : []), ...(tired ? ['You would have too little rest.'] : [])];
  if (full) return { tone: 'bad', word: 'Bad idea', lines: [`Even a full group of ${groupMax(w, place)} would lose money here.`, ...lines] };
  if (m.left < 0) return { tone: m.need - who.length <= 1 ? 'mid' : 'bad', word: m.need - who.length <= 1 ? 'Nearly there' : 'Not yet', lines: [...lines, place === 'room' ? 'Wait for more people, or start online.' : 'Wait for more people.'] };
  return tired ? { tone: 'mid', word: 'Pays, but tires you', lines } : { tone: 'good', word: 'Good idea', lines };
}

// ---------------- the team ----------------
/** Hours a week an assistant would really take off you, after the time it takes to look after them. */
export function assistantGain(w: World, hours: number): number {
  const has = w.staff.some((s) => s.role === 'assistant' && s.minutes < (s.hours ?? num(w, 'staff.assistantHours')) * 50);
  const now = has ? 0 : activeStudents(w).length * num(w, 'time.adminPerStudent') + enquiriesLately(w) / 4 * num(w, 'time.perEnquiry');
  return Math.min(hours, now) - num(w, 'time.perStaff');
}
export function hireAdvice(w: World, role: Role, wage: number, hours = num(w, 'staff.assistantHours')): Advice {
  const net = monthlyPicture(w).net, tight = week(w).rest < num(w, 'time.restNeed');
  if (role === 'assistant') {
    const gain = assistantGain(w, hours), after = net - wage, safe = lasts(w, after) ?? 99, enough = Math.ceil((4 + num(w, 'time.perStaff')) / num(w, 'time.adminPerStudent'));
    const lines = [`They cost what ${people(Math.ceil(wage / Math.max(1, w.business.price)))} pay you.`, gain > 0 ? `You get back about ${h1(gain)} a week, after the time you spend on them.` : 'You would spend more time on them than they save you.', cashLine(w, after)];
    if (gain < 2) return { tone: 'bad', word: 'Not yet', lines: [...lines, `It starts to help at about ${people(enough)}. You have ${activeStudents(w).length}.`] };
    if (safe < 6) return { tone: 'bad', word: 'Too risky', lines: [...lines, 'Fix the monthly loss first. An assistant saves time, not money.'] };
    return after >= 0 && (tight || gain >= 4) ? { tone: 'good', word: 'Good idea', lines } : { tone: 'mid', word: 'Only if you use the time', lines: [...lines, 'It pays off when the free hours bring in new students.'] };
  }
  const pay = wage * lessonsAMonth(w), mine = myGroups(w), still = mine.filter((g) => groupMoney(w, g).left - pay > 0), room = roomCostPerMonth(w), need = (cost: number) => Math.ceil(cost / Math.max(1, w.business.price));
  const back = w.setup.lessonsPerWeek * (w.setup.lessonMinutes + num(w, 'time.lessonOverhead')) / 60 + (mine.length ? prepNeeded(w) / mine.length : num(w, 'time.prepPerGroup'));
  const lines = [`Each group they teach costs you ${money(pay)} a month and gives you back about ${h1(back)} a week.`, `To break even, a group needs ${people(need(pay + room))} in a room, or ${need(pay)} online.`, mine.length ? `${still.length} of your ${mine.length} ${mine.length === 1 ? 'group' : 'groups'} would still earn money with them.` : 'You have no group to give them.'];
  if (!still.length) return { tone: 'bad', word: 'Not yet', lines: [...lines, 'Fill your groups first.'] };
  if ((lasts(w, net - pay) ?? 99) < 4) return { tone: 'bad', word: 'Too risky', lines: [...lines, cashLine(w, net - pay)] };
  return tight || still.length > 2 ? { tone: 'good', word: 'Good idea', lines } : { tone: 'mid', word: 'Only if you use the time', lines: [...lines, 'You still have free hours yourself. It pays off when you open more groups.'] };
}

// ---------------- adverts ----------------
/** Chairs that cost nothing extra to fill. */
export const freeSeats = (w: World) => openGroups(w).filter((g) => g.teacher !== -1).reduce((t, g) => t + Math.max(0, groupMax(w, g.place) - membersOf(w, g.id).length), 0);
export function adAdvice(w: World, leads: number, budget: number): Advice {
  const all = adResults(w).total, known = all.asked >= 8, share = known ? all.joined / all.asked : 0.4, worth = studentWorth(w)?.paid ?? w.business.price * 3, join = leads * share, back = join * worth, seats = freeSeats(w);
  const lines = [known ? `So far ${all.joined} of ${all.asked} who asked have joined.` : 'You have too few results yet, so this assumes 4 in 10 join.', `Expect about ${join < 1 ? '1 new student, or none' : people(Math.round(join))}, worth ${money(back)} over time for ${money(budget)}.`];
  if (known && share < 0.25) return { tone: 'bad', word: 'Fix something first', lines: [...lines, 'Most people who ask do not join. Look at your trials, your price and the steps for new enquiries.'] };
  if (cash(w) - budget < Math.max(0, -monthlyPicture(w).net)) return { tone: 'bad', word: 'Too risky', lines: [...lines, 'It would leave you with less than one month of costs.'] };
  if (seats < join) return { tone: 'mid', word: 'Make room first', lines: [...lines, `Your groups have ${seats} free ${seats === 1 ? 'place' : 'places'}. New people would need a new group.`] };
  if (back < budget) return { tone: 'bad', word: 'Would lose money', lines };
  return back > budget * 1.5 ? { tone: 'good', word: 'Good idea', lines: [...lines, `Your groups have ${seats} free places, and filling them costs nothing extra.`] } : { tone: 'mid', word: 'Could go either way', lines };
}

// ---------------- what needs a look today ----------------
export interface Note { tone: 'good' | 'mid' | 'bad'; text: string; go: string; act: string }
/** The things a good friend would point at, most expensive first. */
export function advise(w: World): Note[] {
  const out: Note[] = [], net = monthlyPicture(w).net, groups = openGroups(w).map((g) => ({ g, m: groupMoney(w, g) })), losing = groups.filter((x) => x.m.left < 0).sort((a, b) => a.m.left - b.m.left);
  if (losing.length) { const loss = -losing.reduce((t, x) => t + x.m.left, 0), one = losing[0]!; out.push({ tone: 'bad', go: 'people', act: 'Fix your groups', text: losing.length === 1 ? `Your group on ${groupName(w, one.g)} loses ${money(loss)} a month. It has ${one.m.count} of the ${people(one.m.need)} it needs.` : `${losing.length} of your ${groups.length} groups lose money, together ${money(loss)} a month. They are too small for what they cost.` }); }
  const idle = w.staff.find((s) => s.role === 'assistant' && !w.staff.some((x) => x !== s && x.role === 'assistant') && activeStudents(w).length * num(w, 'time.adminPerStudent') < num(w, 'time.perStaff'));
  if (idle) out.push({ tone: 'bad', go: 'team', act: 'Look at your team', text: `${idle.name.split(' ')[0]} costs ${money(idle.wage)} a month and has too little to do. You have ${people(activeStudents(w).length)}.` });
  if (net < 0 && (lasts(w, net) ?? 99) < 4) { const m = monthlyPicture(w), top = ([['Rooms are', m.room], ['Your team is', m.wages], ['Your own living costs are', m.living]] as [string, number][]).sort((a, b) => b[1] - a[1])[0]!; out.push({ tone: 'bad', go: 'business', act: 'Look at the money', text: `You lose ${money(-net)} a month. ${top[0]} the biggest cost, at ${money(top[1])}.` }); }
  if (canTeach(w) && isRegistered(w)) {
    const need = groupMoney(w, { place: 'room' }).need, part = (['morning', 'afternoon', 'evening'] as const).map((p) => ({ p, n: waiting(w).filter((s) => s.part === p).length })).sort((a, b) => b.n - a.n)[0]!;
    if (part.n >= Math.min(need, groupMax(w, 'room')) && part.n > 1) out.push({ tone: 'good', go: 'people', act: 'Open a group', text: `${part.n} people wait for ${part.p}s. That is enough for a new group.` });
    const ads = adResults(w).total; if (ads.asked >= 8 && ads.joined / ads.asked < 0.25) out.push({ tone: 'mid', go: 'city', act: 'See your marketing', text: `Only ${ads.joined} of ${ads.asked} people from your adverts joined. More adverts will not fix that.` });
    if (!w.staff.some((s) => s.role === 'assistant') && !hiring(w)) { const half = num(w, 'staff.assistantHours') / 2, a = hireAdvice(w, 'assistant', usual(w, 'assistant', half), half); if (a.tone === 'good') out.push({ tone: 'good', go: 'team', act: 'Hire an assistant', text: `An assistant for ${half} hours a week would give you back about ${h1(assistantGain(w, half))}, and you can afford it.` }); }
    const t = w.staff.find((s) => s.role === 'teacher'); if (t && !onTask(w, 'trial')) out.push({ tone: 'mid', go: 'team', act: 'Open Team', text: `${t.name.split(' ')[0]} could give your trial lessons too. Switch it on in Team.` });
    const spare = week(w).rest - num(w, 'time.restNeed'); if (spare >= 8 && net < w.setup.monthlyExpenses) out.push({ tone: 'mid', go: 'you', act: 'Use your time', text: `You have about ${h1(Math.floor(spare))} to spare each week. They bring in nothing yet.` });
  }
  return out;
}
export const spareHours = (w: World) => Math.floor(week(w).rest - num(w, 'time.restNeed'));

/** What the team took off your hands in the last 30 days. */
export function teamMonthly(w: World) {
  const list = (w.handled ?? []).filter((x) => x.on > addDays(w.date, -30)), by = new Map<string, number>();
  for (const x of list) by.set(x.k, (by.get(x.k) ?? 0) + 1);
  const alone = { ...w, staff: [] as Staff[] };
  const lessons = openGroups(w).filter((g) => g.teacher && g.teacher !== -1).reduce((t, g) => t + w.setup.lessonsPerWeek * (w.setup.lessonMinutes + (g.place === 'room' ? num(w, 'time.lessonOverhead') : 0)) / 60 + num(w, 'time.prepPerGroup'), 0);
  return { count: list.length, bad: list.filter((x) => x.bad).length, by: [...by].sort((a, b) => b[1] - a[1]), hours: Math.round((adminHours(alone) - adminHours(w) + lessons) * 10) / 10, cost: monthlyPicture(w).wages };
}
