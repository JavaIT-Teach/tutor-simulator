/** "Is this a good idea?" answered before the money is spent. Sums only, from numbers the player can see. No random draws, no hidden traits. */
import type { Group, Role, Staff, Student, World } from './types';
import { repNeed } from './sales';
import { once, still, startHours, allSites, freeSpot, teachers, branches, canAdvertise, inOffice, managerOf, siteOf, activeStudents, adminHours, cash, enquiriesLately, groupMax, groupName, isRegistered, canTeach, districtName, lessonsAMonth, membersOf, money, monthlyPicture, myGroups, num, openGroups, ownRent, prepNeeded, roomCostAt, roomCostPerMonth, sitesOf, waiting, week, ownSetup, livingNow, earlyAt, earlyPrice, fullPrice } from './core';
import { adResults, studentWorth } from './market';
import { hireBlock, hiring, offers, usual } from './staff';
import { roomAdvice, roomBlock, siteMoney } from './sites';
import { idleManager } from './leaders';
import { sender, supportFree, supportPlaces, unhelped } from './support';
import { record } from './results';
import { couldFind } from './finance';
import { daysBetween, showDate, addDays } from './dates';

export interface Advice { tone: 'good' | 'mid' | 'bad'; word: string; /** The figures that decide it. */ nums: [string, string][]; /** What to do about it, in a few words. */ key?: string; /** The full sums, for whoever wants them. */ lines: string[] }
const people = (n: number) => `${n} ${n === 1 ? 'student' : 'students'}`, h1 = (n: number) => `${Math.round(n * 10) / 10} ${Math.abs(Math.round(n * 10) / 10) === 1 ? 'hour' : 'hours'}`;
/** How long the cash lasts if a month ends with this result. */
const lasts = (w: World, net: number) => (net >= 0 ? undefined : Math.max(0, cash(w)) / -net);
const cashLine = (w: World, net: number) => { const m = lasts(w, net); return m === undefined ? `Your month would end ${money(net)} up.` : `Your month would end ${money(-net)} down. Cash would last until about ${showDate(addDays(w.date, Math.round(Math.min(m, 60) * 30.4)), true)}.`; };

// ---------------- groups ----------------
/** What one group brings and costs in a month, before tax. */
export function groupMoney(w: World, g: Pick<Group, 'place' | 'teacher' | 'at'> & { id?: number }, extra: Student[] = []) {
  const m = [...(g.id === undefined ? [] : membersOf(w, g.id).filter((s) => s.status === 'active')), ...extra], was = g.id === undefined ? undefined : w.groups.find((x) => x.id === g.id);
  // online, a small group pays less until it moves to class
  const early = g.place === 'online' && (was?.place === 'online' ? !!was.start : !!w.real && m.length < earlyAt(w)), fees = m.reduce((t, s) => t + (early ? earlyPrice(w, s) : fullPrice(s)), 0);
  const room = g.place === 'room' ? roomCostAt(w, g.at) : 0, t = w.staff.find((s) => s.id === g.teacher), pay = t ? t.wage * lessonsAMonth(w) : 0, each = m.length ? fees / m.length : w.business.price;
  return { fees, room, pay, left: Math.round(fees - room - pay), count: m.length, need: Math.max(1, Math.ceil((room + pay) / Math.max(1, each))) };
}
export function groupAdvice(w: World, place: 'room' | 'online', teacher: number | undefined, who: Student[], at?: number): Advice {
  const m = groupMoney(w, { place, teacher, at }, who), hours = teacher ? 0 : w.setup.lessonsPerWeek * (w.setup.lessonMinutes + (place === 'room' ? num(w, 'time.lessonOverhead') : 0)) / 60 + num(w, 'time.prepPerGroup');
  const tired = hours > 0 && week(w).rest - hours < num(w, 'time.restNeed') - 5, full = m.need > groupMax(w, place, at), moved = who.filter((s) => s.status === 'active').length;
  const lines = [m.room + m.pay ? `It costs ${money(m.room + m.pay)} a month and needs ${people(m.need)} to break even. You chose ${who.length}.` : 'It costs nothing to run.', ...(who.length ? [m.left >= 0 ? `It would leave ${money(m.left)} a month.` : `It would lose ${money(-m.left)} a month.`] : []), ...(moved ? [`${moved} of them pay you already, so they bring nothing new.`] : []), ...(tired ? ['You would have too little rest.'] : [])];
  const nums: Advice['nums'] = [['Costs', money(m.room + m.pay)], ['Needs', people(m.need)], ['Left for you', money(m.left)]];
  if (full) return { tone: 'bad', word: 'Bad idea', nums, key: 'Even a full group loses money.', lines: [`Even a full group of ${groupMax(w, place, at)} would lose money here.`, ...lines] };
  if (m.left < 0) return { tone: m.need - who.length <= 1 ? 'mid' : 'bad', word: m.need - who.length <= 1 ? 'Nearly there' : 'Not yet', nums, key: place === 'room' ? 'Wait for more people, or go online.' : 'Wait for more people.', lines: [...lines, place === 'room' ? 'Wait for more people, or start online.' : 'Wait for more people.'] };
  return tired ? { tone: 'mid', word: 'Pays, but tires you', nums, lines } : { tone: 'good', word: 'Good idea', nums, lines };
}

// ---------------- the team ----------------
/** Hours a week an account rep would really take off you, after the time it takes to look after them. */
export function assistantGain(w: World, hours: number): number {
  const has = w.staff.some((s) => s.role === 'assistant' && s.minutes < (s.hours ?? num(w, 'staff.assistantHours')) * 50);
  const now = has ? 0 : activeStudents(w).length * num(w, 'time.adminPerStudent') + enquiriesLately(w) / 4 * num(w, 'time.perEnquiry');
  return Math.min(hours, now) - num(w, 'time.perStaff');
}
/** Directors and managers cost the same every month, so the business has to carry them first. */
function leaderAdvice(w: World, role: Exclude<Role, 'assistant' | 'teacher'>, wage: number, at?: number): Advice {
  const net = monthlyPicture(w).net, after = net - wage, pay = people(Math.ceil(wage / Math.max(1, w.business.price))), nums: Advice['nums'] = [['Costs', money(wage)], ['Paid for by', pay], ['Your month', money(after)]];
  const does = { marketing: 'They ask people to be filmed, post the videos and run your adverts. It takes months to show.', hr: 'They see who is missing, choose new people, sign the papers and talk to anyone who wants to leave.', manager: 'They look after the cleaner, the security, the teachers and what breaks, and find a substitute when a teacher is away.' , finance: 'They do the tax papers and show where money is lost. They bring no students.', sales: 'They lead your account reps: how many students each one takes, who works in which branch, and when to hire. Good training wins more people.', head: 'They find out why students fail, train the teachers and offer you fixes. Better results bring more people.', support: 'They help students who fall behind, outside the usual lessons, and stand in when a teacher is away.' }[role], lines = [does, `They cost what ${pay} pay you.`, cashLine(w, after)];
  const no = (word: string, key: string): Advice => ({ tone: 'bad', word, nums, key, lines });
  if (role === 'marketing' && !canAdvertise(w)) return no('Not yet', 'Your contract does not allow adverts yet.');
  if (role === 'hr' && w.staff.length < 3) return no('Not yet', `Helps from about 3 people. You have ${w.staff.length}.`);
  if (role === 'finance') {
    const found = couldFind(w), sums: Advice['nums'] = [['Costs', money(wage)], ['Could find', `about ${money(found)}`], ['Your month', money(after)]];
    if (net < wage * 1.5) return no('Not yet', `Worth it when you keep about ${money(wage * 1.5)} a month.`);
    return found >= wage && cash(w) >= wage * 3 ? { tone: 'good', word: 'Good idea', nums: sums, key: 'It pays when you follow the advice.', lines } : { tone: 'mid', word: 'Can wait', nums: sums, key: found >= wage ? 'Keep three months of their pay in cash.' : 'They could not find enough to pay for themselves.', lines };
  }
  if (role === 'support') {
    const n = unhelped(w).length, free = supportPlaces(w);
    if (free) return no('Not yet', `Your support teacher has ${free} free places.`);
    if (n < 3) return no('Not yet', `Helps from about 3 students who are behind. You have ${n}.`);
  }
  if (role === 'head') { const r = record(w); if (r.all < 5) return no('Not yet', 'First you need some test results.'); if (r.met / r.all > 0.8) return { tone: 'mid', word: 'Can wait', nums, key: `${r.met} of ${r.all} reach their goal already.`, lines }; }
  if (role === 'sales') { const n = w.staff.filter((s) => s.role === 'assistant').length; if (n < 2) return no('Not yet', 'Helps from two account representatives.'); }
  const thin = cash(w) < wage * 3, save: Advice = { tone: 'mid', word: 'Save first', nums, key: 'Keep three months of their pay in cash.', lines };
  if (role === 'manager') {
    if (siteOf(w, at).space !== 'own') return no('Not yet', 'You need your own room first.');
    const left = siteMoney(w, at).left; if (left < wage) return no('Not yet', `This branch leaves ${money(left)} a month.`);
    if (left >= wage * 2 && after > 0 && thin) return save;
    return left >= wage * 2 && after > 0 ? { tone: 'good', word: 'You can afford it', nums, key: 'This buys you time and calm, not more money.', lines } : { tone: 'mid', word: 'Can wait', nums, key: 'Fill the branch a little more first.', lines };
  }
  if (net < wage * 1.5) return no(net < wage ? 'Too risky' : 'Not yet', `Worth it when you keep about ${money(wage * 2.5)} a month.`);
  if (role === 'marketing' && waiting(w).length > 10) return { tone: 'mid', word: 'Make room first', nums, key: `${waiting(w).length} people wait already.`, lines };
  if (net >= wage * 2.5 && thin) return save;
  if (role === 'support' && net >= wage * 2.5) return { tone: 'good', word: 'Good idea', nums, key: `${unhelped(w).length} students are behind.`, lines };
  if (role === 'head' && net >= wage * 2.5) return { tone: 'good', word: 'You can afford it', nums, key: 'Better results, not quick money.', lines };
  return net >= wage * 2.5 ? { tone: 'good', word: 'Good idea', nums, lines } : { tone: 'mid', word: 'Can wait', nums, key: 'It would take a big part of what you keep.', lines };
}
/** People who wait for the same time of day, and could pay for a new teacher in a place that is free then. */
function crowd(w: World, wage: number): Student[] | undefined {
  const free = (part: Student['part'], id: number) => [...allSites(w).map((at) => ({ place: 'room' as const, at })), { place: 'online' as const, at: undefined }].filter((x) => freeSpot(w, part, id, x.place, x.at));
  return (['evening', 'afternoon', 'morning'] as const).map((part) => {
    const all = waiting(w).filter((s) => s.part === part), fits = [[1, 2], [2, 3]].map((l) => all.filter((s) => l.includes(s.level))).sort((a, b) => b.length - a.length)[0]!;
    if (teachers(w).some((t) => openGroups(w).filter((g) => g.teacher === t.id).length < 5 && free(part, t.id).length)) return [];
    return free(part, -2).map((x) => { const who = fits.filter((s) => x.place === 'room' || s.onlineOk).slice(0, groupMax(w, x.place, x.at)); return who.length > 1 && who.reduce((n, s) => n + s.price, 0) > wage * lessonsAMonth(w) + (x.place === 'room' ? roomCostAt(w, x.at) : 0) ? who : []; }).sort((a, b) => b.length - a.length)[0] ?? [];
  }).filter((x) => x.length).sort((a, b) => b.length - a.length)[0];
}
/** Hours one more group of your own would take. */
const oneMore = (w: World) => w.setup.lessonsPerWeek * w.setup.lessonMinutes / 60 + num(w, 'time.prepPerGroup');
/** Why one more teacher would help now, if they would. */
export function teacherNeed(w: World): string | undefined {
  const wait = waiting(w).length; if (wait > 2 && week(w).rest - oneMore(w) < num(w, 'time.restNeed') - 5 && crowd(w, usual(w, 'teacher'))) return `${wait} people wait, and nobody has time to teach them`;
  const big = openGroups(w).find((g) => !g.teacher && membersOf(w, g.id).length >= num(w, 'rule.teacher')), alone = openGroups(w).find((g) => g.teacher === -1), hired = w.staff.some((s) => s.role === 'teacher' && openGroups(w).filter((g) => g.teacher === s.id).length < 5);
  if (hired) return undefined;
  if (alone) return 'A group has no teacher';
  return big && hireAdvice(w, 'teacher', usual(w, 'teacher')).tone !== 'bad' ? `A group has ${membersOf(w, big.id).length} students. A teacher could take it` : undefined;
}
export function hireAdvice(w: World, role: Role, wage: number, hours = num(w, 'staff.assistantHours'), at?: number): Advice {
  if (role !== 'assistant' && role !== 'teacher') return leaderAdvice(w, role, wage, at);
  const net = monthlyPicture(w).net, tight = week(w).rest < num(w, 'time.restNeed');
  const more = role === 'assistant' ? repNeed(w) : undefined;
  if (more && net > wage) return { tone: 'good', word: 'Good idea', nums: [['Costs', money(wage)], ['Your month', money(net - wage)]], key: `${more.why}.`, lines: ['Every branch needs an account representative. With too many students they work badly, get tired and leave.'] };
  if (role === 'assistant' && w.seen.overtime && w.staff.some((s) => s.role === 'assistant') && daysBetween(w.seen.overtime, w.date) < 14 && net > wage) return { tone: 'good', word: 'Good idea', nums: [['Costs', money(wage)], ['Your month', money(net - wage)]], key: 'Your account rep works overtime and may leave.', lines: ['Everything still gets done, but every extra hour makes them less happy.'] };
  if (role === 'assistant') {
    const gain = assistantGain(w, hours), after = net - wage, safe = lasts(w, after) ?? 99, enough = Math.ceil((4 + num(w, 'time.perStaff')) / num(w, 'time.adminPerStudent'));
    const lines = [`They cost what ${people(Math.ceil(wage / Math.max(1, w.business.price)))} pay you.`, gain > 0 ? `You get back about ${h1(gain)} a week, after the time you spend on them.` : 'You would spend more time on them than they save you.', cashLine(w, after)];
    const nums: Advice['nums'] = [['Costs', money(wage)], ['Saves a week', `${Math.max(0, Math.round(gain * 10) / 10)} h`], ['Your month', money(after)]];
    if (gain < 2) return { tone: 'bad', word: 'Not yet', nums, key: `Helps from about ${people(enough)}.`, lines: [...lines, `It starts to help at about ${people(enough)}. You have ${activeStudents(w).length}.`] };
    if (safe < 6) return { tone: 'bad', word: 'Too risky', nums, key: 'Fix your monthly loss first.', lines: [...lines, 'Fix the monthly loss first. An account rep saves time, not money.'] };
    return after >= 0 && (tight || gain >= 4) ? { tone: 'good', word: 'Good idea', nums, lines } : { tone: 'mid', word: 'Only if you use the time', nums, key: 'Use the free hours to find students.', lines: [...lines, 'It pays off when the free hours bring in new students.'] };
  }
  const pay = wage * lessonsAMonth(w), mine = myGroups(w), still = mine.filter((g) => groupMoney(w, g).left - pay > 0), room = roomCostPerMonth(w), need = (cost: number) => Math.ceil(cost / Math.max(1, w.business.price));
  const back = w.setup.lessonsPerWeek * (w.setup.lessonMinutes + num(w, 'time.lessonOverhead')) / 60 + (mine.length ? prepNeeded(w) / mine.length : num(w, 'time.prepPerGroup'));
  const lines = [`Each group they teach costs you ${money(pay)} a month and gives you back about ${h1(back)} a week.`, `To break even, a group needs ${people(need(pay + room))} in a room, or ${need(pay)} online.`, mine.length ? `${still.length} of your ${mine.length} ${mine.length === 1 ? 'group' : 'groups'} would still earn money with them.` : 'You have no group to give them.'];
  const nums: Advice['nums'] = [['Each group', money(pay)], ['Saves a week', `${Math.round(back)} h`], ['Needs', people(need(pay + room))]];
  const line = crowd(w, wage); if (line && (lasts(w, net) ?? 99) >= 4) return { tone: 'good', word: 'Good idea', nums, key: `${line.length} people who wait can start with them.`, lines };
  if (!still.length) return { tone: 'bad', word: 'Not yet', nums, key: 'Fill your groups first.', lines: [...lines, 'Fill your groups first.'] };
  if ((lasts(w, net - pay) ?? 99) < 4) return { tone: 'bad', word: 'Too risky', nums, key: 'Cash would run out soon.', lines: [...lines, cashLine(w, net - pay)] };
  return tight || still.length > 2 ? { tone: 'good', word: 'Good idea', nums, lines } : { tone: 'mid', word: 'Only if you use the time', nums, key: 'Open more groups with the free hours.', lines: [...lines, 'You still have free hours yourself. It pays off when you open more groups.'] };
}

// ---------------- adverts ----------------
/** Chairs that cost nothing extra to fill. */
export const freeSeats = (w: World) => still(w, () => once(w, 'seats', () => openGroups(w).filter((g) => g.teacher !== -1).reduce((t, g) => t + Math.max(0, groupMax(w, g.place, g.at) - membersOf(w, g.id).length), 0)));
/** What one enquiry is worth: how many join, and what they pay over time. */
export function adValue(w: World) { const all = adResults(w).total, known = all.asked >= 8; return { all, known, share: known ? all.joined / all.asked : 0.4, worth: studentWorth(w)?.paid ?? w.business.price * 3 }; }
export function adAdvice(w: World, leads: number, budget: number): Advice {
  const { all, known, share, worth } = adValue(w), join = leads * share, back = join * worth, seats = freeSeats(w);
  const lines = [known ? `So far ${all.joined} of ${all.asked} who asked have joined.` : 'You have too few results yet, so this assumes 4 in 10 join.', `Expect about ${join < 1 ? '1 new student, or none' : people(Math.round(join))}, worth ${money(back)} over time for ${money(budget)}.`];
  const about = (n: number) => (n < 1 ? '0 or 1' : `about ${Math.round(n)}`), nums: Advice['nums'] = [['Ask', about(leads)], ['Join', about(join)], ['Worth', money(back)]];
  if (known && share < 0.25) return { tone: 'bad', word: 'Fix something first', nums, key: 'Few who ask you join.', lines: [...lines, 'Most people who ask do not join. Look at your trials and your price.'] };
  if (cash(w) - budget < Math.max(0, -monthlyPicture(w).net)) return { tone: 'bad', word: 'Too risky', nums, key: 'Too little cash would be left.', lines: [...lines, 'It would leave you with less than one month of costs.'] };
  if (seats < join) return { tone: 'mid', word: 'Make room first', nums, key: `You have ${seats} free ${seats === 1 ? 'place' : 'places'}.`, lines: [...lines, `Your groups have ${seats} free ${seats === 1 ? 'place' : 'places'}. New people would need a new group.`] };
  if (back < budget) return { tone: 'bad', word: 'Would lose money', nums, lines };
  return back > budget * 1.5 ? { tone: 'good', word: 'Good idea', nums, lines: [...lines, `Your groups have ${seats} free places, and filling them costs nothing extra.`] } : { tone: 'mid', word: 'Could go either way', nums, lines };
}

// ---------------- what needs a look today ----------------
export interface Note { tone: 'good' | 'mid' | 'bad'; text: string; go: string }
/** The things a good friend would point at, most expensive first. */
export const advise = (w: World): Note[] => still(w, () => once(w, 'advise', () => notes(w)));
function notes(w: World): Note[] {
  const out: Note[] = [], net = monthlyPicture(w).net, groups = openGroups(w).map((g) => ({ g, m: groupMoney(w, g) })), losing = groups.filter((x) => x.m.left < 0).sort((a, b) => a.m.left - b.m.left);
  if (losing.length) { const loss = -losing.reduce((t, x) => t + x.m.left, 0), one = losing[0]!; out.push({ tone: 'bad', go: 'people', text: losing.length === 1 ? `${groupName(w, one.g)} loses ${money(loss)} a month` : `${losing.length} of ${groups.length} groups lose ${money(loss)} a month` }); }
  const idle = w.staff.find((s) => s.role === 'assistant' && !w.staff.some((x) => x !== s && x.role === 'assistant') && activeStudents(w).length * num(w, 'time.adminPerStudent') < num(w, 'time.perStaff'));
  if (idle) out.push({ tone: 'bad', go: 'team', text: `${idle.name.split(' ')[0]} has too little to do` });
  if (net < 0 && (lasts(w, net) ?? 99) < 4) { const m = monthlyPicture(w), top = ([['rooms', m.room], ['your team', m.wages], ['living costs', m.living]] as [string, number][]).sort((a, b) => b[1] - a[1])[0]!; out.push({ tone: 'bad', go: 'business', text: `You lose ${money(-net)} a month, mostly on ${top[0]}` }); }
  const late = unhelped(w).length, mine = supportFree(w) ? unhelped(w).filter((s) => !sender(w, s)).length : 0; if (mine) out.push({ tone: 'good', go: 'team', text: `${mine} ${mine === 1 ? 'student is' : 'students are'} behind. Your support teacher has room` });
  const helped = w.leave?.place !== false && w.staff.some((s) => s.role === 'assistant');
  if (canTeach(w) && isRegistered(w)) {
    const need = groupMoney(w, { place: 'room' }).need, part = (['morning', 'afternoon', 'evening'] as const).map((p) => ({ p, n: waiting(w).filter((s) => s.part === p).length })).sort((a, b) => b.n - a.n)[0]!;
    if (!helped && part.n >= Math.min(need, groupMax(w, 'room')) && part.n > 1) out.push({ tone: 'good', go: 'people', text: `${part.n} people want ${part.p}s. Open a group` });
    const more = helped && !hiring(w) && !inOffice(w, 'hr') ? teacherNeed(w) : undefined; if (more) out.push({ tone: 'good', go: 'team', text: more });
    const ads = adResults(w).total; if (ads.asked >= 8 && ads.joined / ads.asked < 0.25) out.push({ tone: 'mid', go: 'city', text: `Only ${ads.joined} of ${ads.asked} from adverts joined` });
    if (!w.staff.some((s) => s.role === 'assistant') && !hiring(w)) { const few = startHours(w), a = hireAdvice(w, 'assistant', usual(w, 'assistant', few), few); if (a.tone === 'good') out.push({ tone: 'good', go: 'team', text: `An account rep would save you ${h1(assistantGain(w, few))} a week` }); }
    const hall = openGroups(w).filter((g) => g.place === 'room' && !g.at).length * roomCostPerMonth(w), own = ownRent(w, w.business.base);
    if (w.business.space === 'cowork' && hall > own * 1.4 && cash(w) > own * 3 + ownSetup(w)) out.push({ tone: 'good', go: 'city', text: `Room hire costs ${money(hall)} a month. Your own room costs about ${money(own)}` });
    const empty = sitesOf(w).find((x) => x.lease && x.openedOn < addDays(w.date, -45) && !openGroups(w).some((g) => g.at === x.id));
    if (empty) out.push({ tone: 'bad', go: 'city', text: `Your place in ${districtName(empty.base)} is empty and costs ${money(empty.lease!.monthly)} a month` });
    const tight = branches(w).map((at) => ({ at, name: districtName(siteOf(w, at).base) })).filter((x) => !roomBlock(w, x.at)).find((x) => roomAdvice(w, x.at).tone === 'good'); if (tight && helped) out.push({ tone: 'good', go: 'city', text: `Your rooms in ${tight.name} are full. Rent one more` });
    const lost = idleManager(w); if (lost) out.push({ tone: 'bad', go: 'team', text: `${lost.name.split(' ')[0]} has no branch to run` });
    if (!hiring(w)) {
      const free = branches(w).find((at) => !managerOf(w, at)), good = (r: Role, at?: number) => !hireBlock(w, r, at) && hireAdvice(w, r, offers(w, r)[1]!, undefined, at).tone === 'good';
      if (branches(w).some((at) => !managerOf(w, at)) && !inOffice(w, 'hr') && good('manager', free)) out.push({ tone: 'good', go: 'team', text: `A manager could run ${districtName(siteOf(w, free).base)} for you` });
      if (good('hr')) out.push({ tone: 'good', go: 'team', text: 'An HR director could look after your team' });
      if (!inOffice(w, 'hr') && good('head')) out.push({ tone: 'good', go: 'team', text: `Only ${record(w).met} of ${record(w).all} reached their goal. A head of teaching could find out why` });
      if (!inOffice(w, 'hr') && good('support')) out.push({ tone: 'good', go: 'team', text: `${late} students are behind. A support teacher could help them` });
      if (!inOffice(w, 'hr') && good('finance')) out.push({ tone: 'good', go: 'team', text: 'A finance manager could check where your money goes' });
      if (!inOffice(w, 'hr') && good('marketing')) out.push({ tone: 'good', go: 'team', text: 'A marketing director could find students for you' });
    }
    const spare = week(w).rest - num(w, 'time.restNeed'); if (spare >= 8 && net < livingNow(w)) out.push({ tone: 'mid', go: 'you', text: `You have ${h1(Math.floor(spare))} free each week` });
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
  return { count: list.length, bad: list.filter((x) => x.bad).length, notes: list.filter((x) => x.note && x.bad).slice(-4).reverse(), changes: list.filter((x) => x.note && !x.bad).slice(-6).reverse(), by: [...by].sort((a, b) => b[1] - a[1]), hours: Math.round((adminHours(alone) - adminHours(w) + lessons) * 10) / 10, cost: monthlyPicture(w).wages };
}
