import { arrange } from './arrange';
import { CONTACTS } from '../data/talk';
import type { Campaign, Card, Cause, ISODate, Part, Scheduled, Setup, Student, World } from './types';
import {
  clone,  PARTS, PERIODS, period, payIn, activeStudents, addToFactor, canAdvertise, canTeach, cash, chance, clamp, daysIn, factorCauses, holiday, isOff, isRegistered,
  dist, districtName, lessonDays, log, membersOf, money, newId, num, openGroups, owe, pick, post, prepNeeded, rand, randInt, roomCostPerLesson,
  ROLES, branches, knob, crewOf, inOffice, managerOf, outreachNow, farFrom, siteOf, sitesOf, spaceNow, totals, waiting, week, working, on, everyday, fullPrice, setRate } from './core';
import { earlyDay } from './early';
import { standIn, supportWeek } from './support';
import { lift, lifeDay } from './life';
import { once } from './core';
import { addDays, addMonths, dayOf, daysBetween, daysInMonth, monthOf, prevMonthStart, showDate, showMonth, weekday, yearOf } from './dates';
import { drawEvent, stageOf } from './effects';
import { adultShare, channel, drawDistrict, newRivals, pull, rivalsMove, running, spread, standing, summer, viaOf } from './market';
import { branchDay, branchMonth, handedOver, methodParts, methodWeek } from './grow';
import { delegate, missed, monthlyReports, teacherParts } from './team';
import { crisisCard, DEBT_DAY, inspect, kitParts, leavingFee, officeDay, signed, taxDay } from './office';
import { goalsFor, learn, study, makeAim, record, resultsDay, testName } from './results';
import { applicants, teamMonth } from './staff';
import { handled } from './auto';
import { choose, crewDay, keep, leadersWeek } from './leaders';
import { clashCards } from './sites';
import { studyDay, studyWeek } from './study';
import { prosWeek } from './pros';
import { questDay } from './quest';
import { salesWeek } from './sales';
import { tidy } from './tidy';
import { answerArrives, courseGain, jobDay, jobMonth, jobWeek } from './job';
import { projectDay } from './meeting';
import { autumn, centerPull, holdPlace, isAhead, settle, soloDay, summerIs, wantsBack } from './solo';
import { centerAge, growth, hardTimes } from './economy';
import { solve } from './duty';
import { agencyDay, brandMonth } from './chain';
import { dealOn, drawFolk, drawName, meet, newMind, newParent, payerOf } from './people';

// ---------------- a new career ----------------
export function newWorld(setup: Setup, seed: number): World {
  const w: World = {
    schema: 6, fullTime: true, real: true, seed, rng: seed >>> 0, nextId: 1, date: setup.startDate, setup: { ...setup }, overrides: {}, feed: { updatedOn: setup.startDate, values: {}, events: [] },
    me: { energy: 74, health: 75, family: 62, skill: 50 + Math.min(setup.yearsTeaching, 10) * 2 },
    plan: { prep: 2, outreach: 2, family: 10 },
    job: { status: setup.hasJob ? 'employed' : 'left', salary: setup.hasJob ? setup.salary : 0, goodwill: 55, ...(setup.hasJob && { byGroup: true }) },
    business: { price: setup.price, reputation: 50, audience: 0, curriculum: 10, base: 'mirzo', space: 'home', home: 'mirzo', thanks: 0 },
    campaigns: [], rivals: [], standing: {},
    frugal: false, loan: 0, sold: 0, debts: [], paper: 1, law: { files: 'me', agreement: 'none' }, kit: [{ id: 0, kind: 'laptop', grade: 'used', on: setup.startDate, wear: 35 }],
    staff: [], candidates: [],
    students: [], groups: [], contacts: [], talks: [], commitments: [], ledger: [], inbox: [], scheduled: [], seen: {}, log: [],
  };
  w.rivals = newRivals(num(w, 'price.market'));
  post(w, 'opening', setup.savings, 'Savings on day one');
  if (setup.hasJob) { meet(w, 'employer', 0); w.log = []; later(w, 2, 'newTerm'); }
  log(w, 'life', 'You started planning your own practice', { detail: `You have ${money(setup.savings)} saved.`, major: true });
  return w;
}

export const newCard = (w: World, def: string, ctx: Card['ctx'] = {}, causes: Cause[] = []): Card => ({ id: newId(w), def, date: w.date, ctx, causes });
export function addCard(w: World, def: string, ctx: Card['ctx'] = {}, causes: Cause[] = []): Card {
  const c = newCard(w, def, ctx, causes);
  w.inbox.push(c);
  w.seen[def] = w.date;
  return c;
}
export function later(w: World, days: number, def: string, ctx: Card['ctx'] = {}, causes: Cause[] = []) {
  w.scheduled.push({ id: newId(w), on: addDays(w.date, days), def, ctx, causes });
}

// ---------------- people ----------------
export function newLead(w: World, source: string, trust = 0, o: { via?: string; district?: string; campaign?: number; say?: Campaign['say'] } = {}): Student {
  const market = num(w, 'price.market'), district = o.district ?? drawDistrict(w);
  const adult = chance(w, adultShare(w, district)), budget = Math.round(market * dist(w, district, 'income') * (0.7 + rand(w) * 0.8));
  const careful = budget < market * 0.9 || chance(w, clamp((dist(w, district, 'sens') - 1) * 0.8, 0, 1));
  const folk = drawFolk(w);
  const s: Student = {
    id: newId(w), name: drawName(w, folk, new Set(w.students.filter((x) => x.status !== 'left').map((x) => x.name))), adult, goal: pick(w, goalsFor(adult)),
    // pupils come after school, adults after work
    level: pick(w, [1, 2, 2, 3] as const), part: pick(w, (adult ? ['morning', 'afternoon', 'evening', 'evening', 'evening'] : ['morning', 'afternoon', 'afternoon', 'afternoon', 'evening']) as Part[]),
    status: 'lead', askedOn: w.date, budget, onlineOk: chance(w, w.real ? num(w, adult ? 'online.adults' : 'online.pupils') / 100 : 0.5),
    reliability: clamp(1 - num(w, 'pay.lateShare') / 100 + (rand(w) - 0.5) * 0.3, 0.05, 1),
    trust: clamp(45 + trust + (standing(w, district) - 50) * 0.2 + (standing(w, adult ? 'adults' : 'pupils') - 50) * 0.1 + randInt(w, -8, 8)), satisfaction: 65,
    price: w.business.price, feeCount: 0, progress: randInt(w, 0, 25), mind: newMind(w, careful), district, via: o.via ?? viaOf(source), ...(o.campaign && { campaign: o.campaign }), source, factors: {}, attended: 0, missed: 0,
  };
  if (o.say === 'price') { s.budget = Math.round(s.budget * 0.85); if (chance(w, 0.5)) s.mind.priority = 'price'; } else if (o.say && chance(w, 0.4)) s.mind.priority = 'results';
  if (!adult) s.parent = newParent(w, folk);
  w.students.push(s);
  return s;
}

export function joinGroup(w: World, s: Student, groupId: number, causes: Cause[] = []) {
  s.status = 'active'; s.groupId = groupId; s.joinedOn = w.date; setRate(w, s, !!w.groups.find((g) => g.id === groupId)?.start);
  makeAim(w, s);
  if (w.law.agreement !== 'none') s.trust = clamp(s.trust + (w.law.agreement === 'short' ? 2 : -5)); s.feeCount = 0; delete s.waitingSince;
  log(w, 'students', `${s.name} joined`, { detail: `${money(s.price)} a month. Came from: ${s.source}.`, causes, major: true, tone: 'good' });
  if (s.via === 'friends' && w.business.thanks && w.business.thanks <= cash(w)) post(w, 'marketing', -w.business.thanks, `Thank-you for bringing ${s.name}`);
  chargeFee(w, s);
}

export function chargeFee(w: World, s: Student) {
  const late = rand(w) > Math.min(0.99, s.reliability + signed(w) - hardTimes(w).late);
  const months = s.prepaid ?? 1; delete s.prepaid;
  const from = w.date, to = addMonths(s.joinedOn!, s.feeCount + months), e = owe(w, 'fees', s.price + fullPrice(s) * (months - 1), `${s.name}, ${months > 1 ? `months ${s.feeCount + 1} to ${s.feeCount + months}` : `month ${s.feeCount + 1}`}`, { studentId: s.id, span: [from, to] });
  s.feeCount += months;
  s.nextFeeOn = addMonths(s.joinedOn!, s.feeCount);
  if (!late || months > 1) { e.paidOn = w.date; return; }
  later(w, randInt(w, 3, 24), 'sys:pay', { eid: e.id });
  later(w, 7, 'late', { eid: e.id, sid: s.id }, [{ label: `Payment was due on ${showDate(w.date)}` }]);
}

export function studentLeaves(w: World, s: Student, causes: Cause[], detail: string) {
  if (s.status === 'active' && !isAhead(w, s) && s.nextFeeOn) leavingFee(w, s);
  settle(w, s);
  s.status = 'left';
  const good = s.satisfaction >= 65;
  w.business.reputation = clamp(w.business.reputation + (s.satisfaction - 60) / 12);
  spread(w, s, (s.satisfaction - 60) / 6);
  for (const e of w.ledger) if (e.studentId === s.id && !e.paidOn) e.void = true;
  log(w, 'students', `${s.name} left`, { detail, causes, major: true, tone: good ? undefined : 'bad' });
  setRate(w, s, false); closeEmpty(w);
}
export function closeEmpty(w: World) {
  for (const g of openGroups(w)) {
    if (membersOf(w, g.id).length) continue;
    g.closedOn = w.date;
    if (g.roomOwed) { post(w, 'room', -g.roomOwed, 'Room hire'); g.roomOwed = 0; }
    log(w, 'space', 'A group closed', { detail: 'Nobody was left in it.' });
  }
}

/** What makes a lesson good or bad right now, in points around 60. */
export function lessonParts(w: World, groupId: number, sub = false): Cause[] {
  const members = membersOf(w, groupId).filter((s) => s.status === 'active');
  const need = prepNeeded(w);
  const ratio = need > 0 ? w.plan.prep / need : 1;
  const levels = members.map((s) => s.level);
  const spread = levels.length ? Math.max(...levels) - Math.min(...levels) : 0;
  const group = w.groups.find((g) => g.id === groupId);
  const parts: Cause[] = group?.teacher || sub ? [] : [
    { label: ratio >= 0.7 ? 'Good preparation' : 'Too little preparation', points: (Math.min(ratio, 1.2) - 0.7) * 25 },
    { label: w.me.energy >= 60 ? 'A rested teacher' : 'A tired teacher', points: (w.me.energy - 60) * 0.3 },
    { label: 'Your teaching skill', points: (w.me.skill - 50) * 0.4 },
    { label: 'Your own materials', points: w.business.curriculum * 0.08 },
  ];
  if (spread) parts.push({ label: 'Mixed levels in one group', points: -6 * spread });
  if (members.length > 6) parts.push({ label: 'A crowded group', points: -3 * (members.length - 6) });
  if (group?.place === 'room' && spaceNow(w, group.at).points) parts.push({ label: spaceNow(w, group.at).why, points: spaceNow(w, group.at).points });
  if (group?.place === 'room') { const boss = managerOf(w, group.at); if (boss) parts.push({ label: 'How the branch is run', points: (boss.skill - 40) * 0.06 }); if (crewOf(w, group.at).cleaner) parts.push({ label: 'A clean room', points: 2 }); }
  if (group) parts.push(...kitParts(w, group.place));
  if (group?.place === 'online') parts.push({ label: 'Lessons are online', points: -4 });
  if (group) parts.push(...methodParts(w, group));
  return parts;
}
export const lessonQuality = (w: World, gid: number) => clamp(60 + lessonParts(w, gid).reduce((s, p) => s + p.points!, 0));

/** Attendance points lost to the season: school exams, then summer. */
const busy = (w: World, s: Student) => (summer(w) ? num(w, 'attend.summer') : !s.adult && [5, 12].includes(monthOf(w.date)) ? num(w, 'attend.exams') : 0) + (s.part === 'evening' ? period(w.date)?.evening ?? 0 : 0);

function teach(w: World) {
  const wd = weekday(w.date);
  if (holiday(w.date)) return;
  const market = num(w, 'price.market'), taken = new Set<string>();
  for (const g of openGroups(w)) {
    if (!lessonDays(g.pattern, w.setup.lessonsPerWeek).includes(wd)) continue;
    const members = membersOf(w, g.id).filter((s) => s.status === 'active');
    if (!members.length) continue;
    const who = g.teacher ? w.staff.find((x) => x.id === g.teacher) : undefined;
    const away = g.teacher ? !who || (!!who.offUntil && who.offUntil >= w.date) : isOff(w), helper = away ? standIn(w, g, taken) : undefined, boss = away && !helper && g.place === 'room' && w.leave?.cover !== false ? managerOf(w, g.at) : undefined, sub = !!boss && !(boss.offUntil && boss.offUntil >= w.date);
    if (sub) { post(w, 'wages', -num(w, 'staff.teacherLesson'), 'Substitute teacher'); handled(w, 'cover'); }
    else if (helper) { /* paid by the month */ }
    else if (g.teacher && away) { for (const s of members) addToFactor(s, who ? 'Cancelled lessons' : 'Nobody to teach them', who ? -1.5 : -3); continue; }
    else if (away) { for (const s of members) addToFactor(s, 'Cancelled lessons', -1.5); continue; }
    if (g.place === 'room') { const x = siteOf(w, g.at); g.roomOwed += roomCostPerLesson(w, x.space, x.base); }
    const common = lessonParts(w, g.id, sub || !!helper), theirs = helper ? [...teacherParts(helper), { label: 'Another teacher for the day', points: -3 }] : sub ? [{ label: 'A substitute teacher', points: 1 }] : who && teacherParts(who);
    const noise = (rand(w) - 0.5) * 12;
    g.lessons++;
    g.lastQuality = clamp(60 + noise + [...common, ...(theirs ?? [])].reduce((s, p) => s + p.points!, 0));
    if (sub || helper) { /* paid above */ } else if (who) { who.owed += who.wage; who.minutes += w.setup.lessonMinutes; who.skill = clamp(who.skill + 0.03, 0, 90); } else w.me.skill = clamp(w.me.skill + 0.01, 0, 92);
    for (const s of members) {
      const far = g.place === 'room' ? farFrom(w, s, g.at) : 0;
      const came = chance(w, clamp((num(w, 'attend.base') + (on(w, 'calls') ? num(w, 'teach.calls') : 0) - busy(w, s)) / 100 - far * 0.015 + (s.satisfaction - 65) * 0.002, 0.3, 0.99));
      if (!came) { s.missed++; s.streak = (s.streak ?? 0) + 1; if (s.streak === 2) missed(w, s); continue; }
      s.attended++; s.streak = 0;
      const parts = theirs ? [...common, ...theirs] : common;
      for (const p of parts) addToFactor(s, p.label, p.points! * 0.04);
      addToFactor(s, 'How the lessons went on the day', noise * 0.04);
      const fair = g.place === 'online' ? market * num(w, 'price.online') / 100 : market;
      addToFactor(s, s.price > fair ? g.place === 'online' ? 'A high price for online lessons' : 'A price above the usual' : 'A price below the usual', clamp(((fair - s.price) / fair) * 20, -15, 8) * 0.04);
      if (!s.adult && g.place === 'room' && crewOf(w, g.at).guard) addToFactor(s, 'Security at the door', 0.06);
      if (far) addToFactor(s, 'A long trip to your lessons', -0.05 * far);
      addToFactor(s, 'What people expect from any tutor', -0.12);
      s.trust = clamp(s.trust + (g.lastQuality - 58) * 0.01);
      learn(w, s, g.lastQuality);
    }
  }
}

// ---------------- daily steps ----------------
function runScheduled(w: World) {
  const due = w.scheduled.filter((s) => s.on <= w.date);
  if (!due.length) return;
  w.scheduled = w.scheduled.filter((s) => s.on > w.date);
  for (const d of due) fire(w, d);
}
function fire(w: World, d: Scheduled) {
  const s = w.students.find((x) => x.id === d.ctx.sid);
  const entry = w.ledger.find((e) => e.id === d.ctx.eid);
  if (d.def === 'sys:pay') {
    if (entry && !entry.paidOn && !entry.void) {
      entry.paidOn = w.date; entry.date = w.date;
      const p = w.students.find((x) => x.id === entry.studentId);
      if (p?.status === 'paused') p.status = 'active';
      log(w, 'money', `Late payment arrived: ${entry.note}`, { detail: `${money(entry.amount)}, ${daysBetween(entry.dueOn, w.date)} days late.` });
    }
    return;
  }
  if (d.def === 'late' && (!entry || entry.paidOn || entry.void)) return;
  if (d.def === 'trial' && s?.status !== 'lead') return;
  if (d.def === 'trial' && !d.ctx.again && chance(w, num(w, 'trial.noShow') / 100)) {
    if (chance(w, 0.4)) { later(w, randInt(w, 3, 7), 'trial', { ...d.ctx, again: 1 }, d.causes); log(w, 'students', `${s!.name} missed the trial lesson`, { detail: 'They wrote later and asked for another day.' }); return; }
    s!.status = 'left'; log(w, 'students', `${s!.name} did not come to the trial`, { detail: 'You waited for half an hour. They did not answer.', causes: d.causes, tone: 'bad' }); return;
  }
  if (d.def === 'trial') s!.tried = w.date;
  if (d.def === 'newTerm' && w.job.status !== 'employed') return;
  if (d.def === 'jobAnswer') { if (w.job.status !== 'notice') addCard(w, 'jobAnswer', answerArrives(w, d.ctx), d.causes); return; }
  if (d.def === 'courseDone') courseGain(w);
  if (d.def === 'enquiry') { enquiry(w, String(d.ctx.source ?? 'Word of mouth'), Number(d.ctx.trust ?? 0), d.causes); return; }
  if (d.def === 'sys:handover') { handedOver(w, Number(d.ctx.wid)); return; }
  if (d.def === 'sys:return') {
    if (s?.status !== 'left') return;
    s.status = 'lead'; s.progress = Math.min(s.progress, 60); s.source = 'Came back to you'; s.price = w.business.price; s.satisfaction = Math.max(60, s.satisfaction); s.factors = {}; delete s.groupId;
    ask(w, 'enquiry', { sid: s.id }, d.causes); return;
  }
  if (d.def === 'applicants') {
    const at = d.ctx.at ? Number(d.ctx.at) : undefined; const old = d.ctx.old ? w.staff.find((s) => s.id === d.ctx.old) : undefined; if (d.ctx.old && (!old || !inOffice(w, 'hr'))) return; if (d.ctx.role === 'manager' && !old && (siteOf(w, at).space !== 'own' || managerOf(w, at) || (at && !sitesOf(w).some((x) => x.id === at)))) return;
    const hr = d.ctx.hr ? inOffice(w, 'hr') ?? (d.ctx.role === 'assistant' ? inOffice(w, 'sales') : undefined) : undefined; applicants(w, d.ctx.role as 'assistant', Number(d.ctx.wage), d.ctx.hours ? Number(d.ctx.hours) : undefined, { at, better: hr ? (hr.skill - 40) * 0.2 : 0 });
    if (hr) { choose(w, hr, d.causes, old); return; } addCard(w, 'applicants', d.ctx, d.causes); return; }
  if (d.def === 'sys:project') { projectDay(w, Number(d.ctx.pid)); return; }
  if (d.def === 'sys:inspect') { inspect(w, d.causes); return; }
  if (d.def === 'collector' && !w.debts.some((x) => x.id === d.ctx.did && x.missed)) return;
  if (d.def === 'sys:price') {
    if (s && (s.status === 'active' || s.status === 'paused')) { s.price = Math.round(Number(d.ctx.price) * (1 - (s.off ?? 0) / 100)); log(w, 'money', `${payerOf(s)}’s new price has started`, { detail: `${money(s.price)} a month.` }); }
    return;
  }
  if (d.def === 'sys:autumn') { autumn(w, s); return; }
  if (d.def === 'refund' && !s) return;
  if (d.def === 'sys:back') { if (s?.status === 'paused') { s.status = 'active'; log(w, 'students', `${s.name} is back after a month off`, { tone: 'good' }); } return; }
  // someone who left in the meantime cannot have a problem with you
  if (s && s.status !== 'active' && d.def !== 'trial' && d.def !== 'late') return;
  ask(w, d.def, d.ctx, d.causes);
}
/** Your team takes it if it is their work. Otherwise it comes to you. */
function ask(w: World, def: string, ctx: Card['ctx'], causes: Cause[]) { if (!delegate(w, def, ctx, causes)) addCard(w, def, ctx, causes); }
export function enquiry(w: World, source: string, trust: number, causes: Cause[], o: Parameters<typeof newLead>[3] = {}) {
  const s = newLead(w, source, trust, o);
  ask(w, 'enquiry', { sid: s.id }, causes);
}

/** Happy people talk, but many of them know the same people, so each one adds a little less. */
const talkers = (w: World) => { const n = activeStudents(w).filter((s) => s.satisfaction >= 70).length, k = num(w, 'demand.circle'); return k * (1 - Math.exp(-n / k)); };
/** Most followers live far away, or only watch. Past a point new ones bring almost nobody. */
const reached = (w: World) => { const a = w.business.audience, k = num(w, 'demand.channel'); return w.real ? k * (1 - Math.exp(-a / k)) : a; };
/** Other places people can see working: at least one group meets there. */
const livelySites = (w: World) => sitesOf(w).filter((x) => openGroups(w).some((g) => g.place === 'room' && g.at === x.id));
/** Every branch draws people from its own part of the city. Past that number, new ones are harder and harder to find: 1 is easy, 0.5 is half as many. */
export const roomToGrow = (w: World) => 1 / (1 + (activeStudents(w).length / (num(w, w.real ? 'demand.reachReal' : 'demand.reach') * (1 + Math.max(1, branches(w).length)))) ** 2.5);
export function enquiryRate(w: World): { rate: number; parts: { label: string; add: number }[] } {
  const parts = [
    { label: 'People asking around', add: num(w, 'demand.base') },
    { label: 'People near your other places', add: livelySites(w).reduce((s, x) => s + pull(w, x.base), 0) / pull(w, w.business.base) * num(w, 'demand.base') * num(w, 'demand.otherPlace') / 100 },
    { label: 'Your outreach hours', add: canAdvertise(w) ? outreachNow(w) * num(w, 'demand.perOutreachHour') : 0 },
    { label: 'Happy students talking', add: talkers(w) * num(w, 'demand.perHappyStudent') * (1 + Math.min(1, w.business.thanks / num(w, 'price.market') * 3)) },
    { label: 'Results people talk about', add: Math.min(0.06, Math.max(0, record(w).met - (record(w).all - record(w).met) * 0.7) * num(w, 'demand.perResult')) },
    { label: 'The school that recommends you', add: dealOn(w, 'school') ? num(w, 'deal.schoolRate') : 0 },
    { label: 'The tutor who sends you students', add: dealOn(w, 'tutor') ? num(w, 'deal.tutorRate') : 0 },
    { label: 'Your channel', add: canAdvertise(w) ? reached(w) * num(w, 'demand.perFollower') : 0 },
  ];
  const k = roomToGrow(w) * knob(w, 'demand') * growth(w).demand * num(w, `season.m${monthOf(w.date)}`) * (period(w.date)?.demand ?? 1) * (0.2 + w.business.reputation * 0.016) * pull(w, w.business.base) * (on(w, 'dates') ? 0.94 : 1);
  return { rate: parts.reduce((s, p) => s + p.add, 0) * k, parts };
}

function weekly(w: World) {
  jobWeek(w);
  salesWeek(w);
  leadersWeek(w);
  studyWeek(w);
  methodWeek(w);
  prosWeek(w);
  supportWeek(w, (s, quality, lessons) => study(w, s, quality, lessons));
  for (const s of w.staff) s.minutes = 0;
  const coach = w.plan.coach ?? 0; if (coach && w.staff.length) for (const s of w.staff) { const up = coach / w.staff.length * num(w, 'staff.coach') / 100; s.skill = clamp(s.skill + (100 - s.skill) * up, 0, 95); s.warm = clamp(s.warm + (100 - s.warm) * up, 0, 95); s.mood = clamp(s.mood + Math.min(1, coach / w.staff.length * 0.4)); }
  arrange(w);
  clashCards(w);
  for (const c of w.commitments) if (c.weeklyPay) post(w, 'work', c.weeklyPay, c.label);
  for (const g of openGroups(w)) if (g.roomOwed) { post(w, 'room', -g.roomOwed, 'Room hire for the week'); g.roomOwed = 0; }
  const spare = Math.max(0, w.plan.prep - prepNeeded(w));
  w.business.curriculum = clamp(w.business.curriculum + spare * 0.35 * (1 - w.business.curriculum / 100) - 0.1);
  if (canAdvertise(w)) w.business.audience += Math.round(outreachNow(w) * num(w, 'demand.followersPerHour') * (0.6 + rand(w) * 0.8));
  for (const s of waiting(w)) {
    if (daysBetween(s.waitingSince!, w.date) < 7 || !chance(w, num(w, 'demand.waitLoss') / 100)) continue;
    s.status = 'left';
    log(w, 'students', `${s.name} stopped waiting`, { detail: 'They found another option.', causes: [{ label: `Waited ${daysBetween(s.waitingSince!, w.date)} days` }], tone: 'bad' });
  }
}

/** Living costs go out in four parts a month, and the parts add up exactly. */
export function livingCharge(monthly: number, day: number): number {
  const i = [1, 8, 15, 22].indexOf(day);
  if (i < 0) return 0;
  const q = Math.floor(monthly / 4);
  return i === 3 ? monthly - q * 3 : q;
}
/** Salary for the calendar month before `date`, cut short if the job ended during it. */
export function salaryFor(w: World, monthStart: ISODate): number {
  if (!w.setup.hasJob) return 0;
  const dim = daysInMonth(yearOf(monthStart), monthOf(monthStart));
  const monthEnd = addDays(monthStart, dim - 1), end = w.job.endsOn && w.job.endsOn < monthEnd ? w.job.endsOn : monthEnd, from = w.job.from && w.job.from > monthStart ? w.job.from : monthStart;
  const days = daysBetween(from, end) + 1, pay = payIn(w, monthOf(monthStart));
  return days <= 0 ? 0 : days >= dim ? pay : Math.round(pay * days / dim);
}
const onDay = (w: World, day: number) => dayOf(w.date) === Math.min(day, daysInMonth(yearOf(w.date), monthOf(w.date)));

function monthlyMoney(w: World) {
  const living = livingCharge(everyday(w), dayOf(w.date));
  lifeDay(w);
  if (living) post(w, 'living', -living, 'Living costs');
  if (dayOf(w.date) === 1) { crewDay(w); if (w.agency) post(w, 'office', -num(w, 'office.agency'), 'Consulting agency'); }
  if (w.business.lease && dayOf(w.date) === 1) post(w, 'room', -Math.round(w.business.lease.monthly * knob(w, 'rent')), 'Rent for your room');
  if (dayOf(w.date) === 1) for (const x of sitesOf(w)) if (x.lease) post(w, 'room', -Math.round(x.lease.monthly * knob(w, 'rent')), `Rent, ${districtName(x.base)}`);
  const prev = prevMonthStart(w.date), prevEnd = addDays(w.date.slice(0, 8) + '01', -1);
  if (living && w.business.form === 'company') post(w, 'tax', -Math.round(living * num(w, 'tax.dividend') / 100), 'Tax on money you took out');
  if (onDay(w, num(w, 'job.payDay'))) {
    const pay = salaryFor(w, prev);
    if (pay) post(w, 'salary', pay, `Salary for ${showMonth(prev)}`);
  }
  if (w.business.registeredOn && w.business.registeredOn <= prevEnd && onDay(w, num(w, 'tax.dueDay'))) taxDay(w, prev, prevEnd, showMonth(prev));
}

export function leaveRisk(w: World, s: Student) {
  // few people stop shortly before their test
  // the first month is a test for everybody
  const fresh = (s.feeCount <= 1 || isAhead(w, s)) && daysBetween(s.joinedOn!, w.date) < 45, own = knob(w, 'leave') * hardTimes(w).leave * (fresh ? num(w, 'stay.firstLeave') * clamp(1 - (s.satisfaction - 65) * 0.03, 0.4, 1.8) : num(w, 'stay.baseLeave')) / 100 * (!fresh && s.aim && daysBetween(w.date, s.aim.by) < 120 ? 0.5 : 1);
  const summer = [6, 7, 8].includes(monthOf(w.date)) ? num(w, 'stay.summerLeave') / 100 * (s.adult ? 0.5 : summerIs(w, 'course') ? 0.5 : 1) : 0;
  const center = s.adult ? 0 : centerPull(w, s.district) * num(w, 'center.leave') / 100 * (s.mind.priority === 'price' ? 2 : 1) * (centerAge(w, s.district) < 183 ? 1 : 0.4);
  const unhappy = Math.max(0, 58 - s.satisfaction) * 0.018;
  return { own, summer, unhappy, center };
}
function fees(w: World) {
  for (const s of w.students) {
    if (s.status !== 'active' || !s.nextFeeOn) continue;
    if (s.nextFeeOn > w.date) { wantsBack(w, s); continue; }
    const r = leaveRisk(w, s);
    const x = rand(w);
    if (x < r.own + r.summer + r.unhappy + r.center) {
      const why = x < r.own ? 'own' : x < r.own + r.summer ? 'summer' : x < r.own + r.summer + r.unhappy ? 'unhappy' : 'center';
      if (why === 'summer' && holdPlace(w, s)) continue;
      const label = { own: s.feeCount <= 1 ? pick(w, ['They only wanted to try it', 'They tried two teachers and chose the other', 'It did not fit their week']) : pick(w, ['A change in their schedule', 'A move to another part of the city', 'Money is short at home']), summer: 'Summer plans', unhappy: 'They are not happy with the lessons', center: 'A half-price center opened near them' }[why];
      ask(w, 'leaving', { sid: s.id, why }, [{ label }, ...factorCauses(s, -1)]);
    } else chargeFee(w, s);
  }
}

function wellbeing(w: World) {
  const rest = week(w).rest, me = w.me;
  const target = clamp(70 + (rest - num(w, 'time.restNeed')) * 1.8 + (me.health - 60) * 0.2 + lift(w, 'energy'), 5, 95);
  me.energy = clamp(me.energy + (target - me.energy) * 0.08 + (isOff(w) ? 2 : 0));
  me.health = clamp(me.health + (35 + me.energy * 0.6 + lift(w, 'health') * 2 - me.health) * 0.015);
  const guests = w.business.space === 'home' ? openGroups(w).filter((g) => g.place === 'room' && !g.at).length : 0;
  const home = clamp(60 - guests * 3 + (w.small ? 9 : 0) + lift(w, 'family') + (w.plan.family - num(w, 'time.familyNeed')) * 4 - (w.frugal ? 8 : 0), 5, 95);
  me.family = clamp(me.family + (home - me.family) * 0.03);
}

/** Contacts remember you. Some call back after months. */
function contacts(w: World) {
  for (const c of w.contacts) {
    if (c.dealUntil === w.date) log(w, 'market', `Your agreement with ${c.name} has ended`, { detail: 'You can ask for a new one.', major: true });
    if (c.dealUntil && c.dealUntil >= w.date) continue;
    if (c.kind === 'employer' ? !working(w) || canTeach(w) : c.kind === 'company' && !canTeach(w)) continue;
    const quiet = daysBetween(c.lastMet ?? c.metOn, w.date), m = CONTACTS[c.kind].months;
    if (c.meetings && quiet > 45 && c.stance >= 38 && (!m.length || m.includes(monthOf(w.date))) && chance(w, 0.012)) {
      addCard(w, 'contactCalls', { cid: c.id }, [{ label: `You last met ${quiet} days ago` }, { label: 'They liked what they heard' }]);
      return;
    }
  }
}

function monthReview(w: World) {
  jobMonth(w);
  const active = activeStudents(w);
  if (active.length) {
    const avg = active.reduce((s, x) => s + x.satisfaction, 0) / active.length;
    w.business.reputation = clamp(w.business.reputation + clamp((avg - 60) * 0.05, -2, 2) * Math.min(1, active.length / 5) * (avg > 60 ? Math.min(1, (100 - w.business.reputation) / 50) : 1));
  }
  for (const s of active) spread(w, s, (s.satisfaction - 62) * 0.03);
  // a bad name fades when nothing feeds it
  if (w.real && w.business.reputation < 38) w.business.reputation += (38 - w.business.reputation) * 0.08;
  // and a good one has to be earned again and again
  if (w.real && w.business.reputation > 55) w.business.reputation -= (w.business.reputation - 55) * num(w, 'name.fade') / 100;
  if (w.real) w.nameWas = w.business.reputation;
  const t = teamMonth(w);
  if (t.quits && !keep(w, t.quits, t.causes)) addCard(w, 'staffQuits', { wid: t.quits.id }, t.causes);
  brandMonth(w);
  branchMonth(w);
  const m = rivalsMove(w);
  if (m && (!w.seen.rivalMove || daysBetween(w.seen.rivalMove, w.date) > 75)) addCard(w, 'rivalMove', { rival: m.rival.id }, m.causes);
  // a big school gets its report four times a year
  if (daysIn(w) >= 10 && (stageOf(w) < 4 || monthOf(w.date) % 3 === 1)) addCard(w, 'month', { from: prevMonthStart(w.date), to: addDays(w.date, -1) });
}

/** Adverts bring people a few at a time, more in busy months. */
function campaignDay(w: World) {
  for (const c of running(w)) {
    const ch = channel(c.channel);
    if (chance(w, clamp(roomToGrow(w) * c.expected / ch.days * num(w, `season.m${monthOf(w.date)}`) * (0.5 + w.business.reputation / 100), 0, 0.9)))
      enquiry(w, ch.name, ch.trust + (typeof c.say === 'number' ? 8 : c.say ? -3 : 0), [{ label: `${ch.name} in ${districtName(c.district)}` }], { via: ch.id, district: c.district, campaign: c.id, say: c.say });
  }
  // ten days later most answers are in
  for (const c of w.campaigns) if (addDays(c.until, 10) === w.date && !c.team) addCard(w, 'adReport', { ad: c.id });
  for (const c of w.campaigns) if (addDays(c.until, 1) === w.date) {
    const got = w.students.filter((s) => s.campaign === c.id);
    log(w, 'market', `${channel(c.channel).name} ended in ${districtName(c.district)}`, { detail: `${got.length} asked and ${got.filter((s) => s.joinedOn).length} joined so far. It cost ${money(c.budget)}.` });
  }
}

/** A name grows slowly, and the better it is, the slower. Losing it has no limit. */
export const nameLimit = (w: World, was: number) => was + num(w, 'name.month') * Math.min(1, (100 - was) / 50);
function nameDay(w: World) { if (!w.real) return; w.nameWas ??= w.business.reputation; w.business.reputation = Math.min(w.business.reputation, Math.max(nameLimit(w, w.nameWas), 0)); }

/** Move the world forward by exactly one day. Changes `w` in place. */
export function tick(w: World) {
  w.date = addDays(w.date, 1);
  if (!jobDay(w) && w.job.status === 'notice' && w.job.endsOn && w.date > w.job.endsOn) {
    w.job.status = 'left';
    w.commitments = w.commitments.filter((c) => !c.label.startsWith('Cover classes'));
    log(w, 'job', 'Your job ended', { detail: 'You worked your full notice.', major: true, causes: [{ label: `You gave notice on ${showDate(w.job.noticeGivenOn!, true)}` }] });
    addCard(w, 'jobEnded');
  }
  if (w.business.registerDoneOn && w.date >= w.business.registerDoneOn) {
    delete w.business.registerDoneOn; w.business.registeredOn = w.date;
    log(w, 'legal', w.business.form === 'self' ? 'You are self-employed now' : 'You are registered as a sole trader', { major: true, tone: 'good' });
    addCard(w, 'registered'); addCard(w, 'receipts');
  }
  if (w.business.upgradeOn && w.date >= w.business.upgradeOn) { delete w.business.upgradeOn; w.business.form = 'sole'; log(w, 'legal', 'You are a sole trader now', { detail: 'You can hire people and rent a place.', major: true, tone: 'good' }); }
  w.commitments = w.commitments.filter((c) => c.until >= w.date);
  runScheduled(w);
  if (dayOf(w.date) === 26) monthlyReports(w);
  teach(w);
  resultsDay(w);
  const now = period(w.date); if (now?.from === w.date) log(w, 'market', now.name, { detail: `Until ${showDate(now.to)}. Fewer people look for lessons.` });
  if (weekday(w.date) === 0) weekly(w);
  monthlyMoney(w);
  officeDay(w);
  agencyDay(w);
  studyDay(w);
  questDay(w);
  fees(w);
  wellbeing(w);
  if (!w.inbox.length) contacts(w);
  if (openGroups(w).some((g) => g.place === 'room' && g.lessons === 6) && !w.contacts.some((c) => c.kind === 'landlord')) meet(w, 'landlord', 0);
  if (dayOf(w.date) === 1) { monthReview(w); tidy(w); }
  if (w.business.space === 'classroom' && w.date.slice(5) === '06-01') { if (openGroups(w).some((g) => g.place === 'room' && !g.at)) addCard(w, 'classroomClosed', {}, [{ label: 'The school year is over' }]); else w.business.space = 'cowork'; }
  soloDay(w);
  earlyDay(w);
  branchDay(w);
  nameDay(w);
  campaignDay(w);
  if (chance(w, Math.min(0.6, enquiryRate(w).rate))) {
    const { parts } = enquiryRate(w);
    let r = rand(w) * parts.reduce((s, p) => s + p.add, 0);
    const from = parts.find((p) => (r -= p.add) < 0) ?? parts[0]!;
    const friend = from.label === 'Happy students talking' ? pick(w, activeStudents(w).filter((s) => s.satisfaction >= 70)) : undefined;
    enquiry(w, from.label, from.label === 'Happy students talking' ? 14 : from.label === 'Your channel' ? 7 : from.label.startsWith('The ') ? 12 : 0, [{ label: from.label }], friend ? { district: friend.district } : from.label === 'People near your other places' ? { district: drawDistrict(w, pick(w, livelySites(w)).base) } : {});
  }
  if (!w.inbox.length && (daysIn(w) === 2 || chance(w, num(w, 'events.perMonth') / 30))) {
    const c = drawEvent(w);
    if (c) { w.seen[c.def] = w.date; if (!solve(w, c)) w.inbox.push(c); }
  }
  if (cash(w) < 0 && !w.inbox.some((c) => c.def === 'crisis' || c.def === 'bottom') && (!w.seen.crisis || daysBetween(w.seen.crisis, w.date) >= 10)) {
    const k = crisisCard(w); w.seen.crisis = w.date;
    addCard(w, k, {}, crisisCauses(w));
  }
}

function crisisCauses(w: World): Cause[] {
  const { by } = totals(w, addDays(w.date, -60), w.date);
  return Object.entries(by).filter(([, v]) => v! < 0).sort((a, b) => a[1]! - b[1]!).slice(0, 3)
    .map(([k, v]) => ({ label: `${{ living: 'Living costs', room: 'Room hire', marketing: 'Marketing', wages: 'Pay for your team', tax: 'Tax', event: 'One-off costs', setup: 'Set-up costs', loan: 'Paying back family', supplies: 'Supplies', office: 'Accountant', debt: 'Debts' }[k] ?? k} in the last 60 days: ${money(-v!)}` }));
}

/** Clone, move one day, return the new world. */
export function nextDay(w: World): World {
  const d = clone(w);
  if (!d.inbox.length) tick(d);
  return d;
}
/** The Continue button: run until something needs the player. */
export function runToNext(w: World, max = 62): World {
  const d = clone(w);
  for (let i = 0; i < max && !d.inbox.length; i++) tick(d);
  return d;
}

// ---------------- what is coming ----------------
export interface Upcoming { date: ISODate; label: string; kind: 'money' | 'cost' | 'life' | 'key' }
export const upcoming = (w: World, days = 45): Upcoming[] => { const last = addDays(w.date, days); return once(w, 'upcoming', () => plan(w, Math.max(45, days))).filter((u) => u.date <= last); };
function plan(w: World, days: number): Upcoming[] {
  const out: Upcoming[] = [], last = addDays(w.date, days);
  const add = (date: ISODate | undefined, label: string, kind: Upcoming['kind']) => {
    if (date && date > w.date && date <= last) out.push({ date, label, kind });
  };
  for (const s of activeStudents(w)) if (s.aim) add(s.aim.by, `${s.name}: ${testName(s.aim.goal)}`, 'key');
  for (const j of w.scheduled) if (j.def === 'applicants') add(j.on, `People answer your job post for ${ROLES[j.ctx.role as 'teacher'].a}`, 'key');
  if (w.job.status === 'notice') add(w.job.endsOn, 'Last day at your job', 'key');
  for (const j of w.scheduled) if (j.def === 'jobAnswer') add(j.on, 'Answer from a new workplace', 'key');
  for (const p of PERIODS) { add(p.from, `${p.name} begins`, 'life'); if (p.from <= w.date) add(addDays(p.to, 1), `${p.name} is over`, 'life'); }
  add(w.business.upgradeOn, 'You become a sole trader', 'key');
  add(w.business.registerDoneOn, 'Registration is ready', 'key');
  for (const c of w.commitments) add(c.until, `${c.label} ends`, 'life');
  if (w.me.offUntil) add(addDays(w.me.offUntil, 1), 'Back to work', 'life');
  if (w.business.lease) add(w.business.lease.until, 'You can leave your room freely', 'key');
  for (const x of sitesOf(w)) if (x.lease) add(x.lease.until, `You can leave ${districtName(x.base)} freely`, 'key');
  for (const g of openGroups(w)) if (g.start?.by) add(g.start.by, 'You promised a class', 'key');
  if (w.business.roomDiscount) add(w.business.roomDiscount.until, 'Room discount ends', 'cost');
  for (const s of w.students) if (s.status === 'active') add(s.nextFeeOn, `${s.name} pays ${money(s.price)}`, 'money');
  for (const s of w.scheduled) if (s.def === 'trial') add(s.on, `Trial lesson: ${w.students.find((x) => x.id === s.ctx.sid)?.name ?? ''}`, 'key');
  for (let i = 1; i <= days; i++) {
    const d = addDays(w.date, i);
    const h = holiday(d);
    if (h) add(d, h, 'life');
    const day = dayOf(d), last = daysInMonth(yearOf(d), monthOf(d));
    const living = livingCharge(everyday(w), day);
    for (const x of w.life ?? []) if (!x.inside && x.cost && x.day === day) add(d, `${x.name} ${money(x.cost)}`, 'cost');
    if (day === 1 && w.staff.length) add(d, 'Pay your team', 'cost');
    if (day === DEBT_DAY && w.debts.length) add(d, `Debts ${money(w.debts.reduce((n, x) => n + Math.min(x.left, x.monthly), 0))}`, 'cost');
    if (day === 1 && w.business.lease) add(d, `Rent for your room ${money(w.business.lease.monthly)}`, 'cost');
    if (day === 1) for (const x of sitesOf(w)) if (x.lease) add(d, `Rent, ${districtName(x.base)} ${money(x.lease.monthly)}`, 'cost');
    if (living) add(d, `Living costs ${money(living)}`, 'cost');
    if (day === Math.min(num(w, 'job.payDay'), last)) { const p = salaryFor(w, prevMonthStart(d)); if (p) add(d, `Salary ${money(p)}`, 'money'); }
    if (isRegistered(w) && day === Math.min(num(w, 'tax.dueDay'), last)) add(d, 'Taxes due', 'cost');
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
export { PARTS, canTeach, working };
