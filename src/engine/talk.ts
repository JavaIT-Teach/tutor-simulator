import { CONTACTS, CONTACT_MOVES, GUARDED, LEARNED, OPENERS, PERSON_MOVES, type Move } from '../data/talk';
import type { Card, CardView, Cause, ChoiceView, Contact, Result, Talk, Topic, World } from './types';
import { activeStudents, addToFactor, canTeach, clamp, log, money, newId, num, post, rand, randInt, fullPrice } from './core';
import { addDays, monthOf, showMonth } from './dates';
import { memoryOf, payerLong, payerOf, remember } from './people';
import { seat } from './auto';
import { growth } from './economy';
import { centerPull } from './solo';
import { addCard, chargeFee, later, studentLeaves } from './sim';

const round = (n: number) => Math.round(n / 10_000) * 10_000;
const who = (w: World, t: Talk) => {
  const s = w.students.find((x) => x.id === t.sid), c = w.contacts.find((x) => x.id === t.cid);
  return { s, c, mind: (s ?? c)!.mind, name: s ? payerOf(s) : c!.name };
};
const moves = (t: Talk): Record<string, Move> => (t.topic === 'contact' ? CONTACT_MOVES : PERSON_MOVES);

// ---------------- willingness ----------------
/** Everything that decides the answer, in points out of 100. The same list explains the result afterwards. */
export function willingness(w: World, t: Talk): Cause[] {
  const { s, c, mind } = who(w, t);
  const out: Cause[] = [];
  const add = (label: string, points: number) => { if (Math.round(points)) out.push({ label, points: Math.round(points) }); };
  if (s) {
    const gap = ((s.budget - t.price) / num(w, 'price.market')) * 90;
    if (t.topic === 'price') { add('Where people usually start', num(w, 'talk.start')); add(gap < 0 ? 'More than they hoped to pay' : 'Within what they can pay', clamp(gap, -50, 32)); }
    if (t.topic === 'raise') { add('Where price talks usually start', 34); add(gap < 0 ? 'More than they can easily pay' : 'They can afford it', clamp(gap, -45, 25)); add('How they feel about the lessons', (s.satisfaction - 62) * 1.1); if (t.delay) add('You gave them two months’ notice', 12); }
    if (t.topic === 'stay') { add({ own: 'Their life has changed', summer: 'Summer plans', unhappy: 'They are not happy', price: 'The price rise', center: 'The half-price center' }[t.why ?? 'own'] ?? 'Their reasons', { own: 14, summer: 24, unhappy: 28, price: 34, center: 20 }[t.why ?? 'own'] ?? 20); add('A lower price', clamp(((t.oldPrice! - t.price) / t.oldPrice!) * (mind.priority === 'price' || t.why === 'price' ? 130 : 60), 0, 30)); if (t.delay) add('A month off, with their place kept', t.why === 'summer' ? 30 : 14); }
    add('How much they trust you', (s.trust - 50) * 0.6);
  }
  if (s && !s.adult && t.topic !== 'stay' && centerPull(w, s.district)) add('A half-price center near them', -12 * centerPull(w, s.district));
  if (s && t.topic === 'price') { const soft = (growth(w).demand - 1) * 60; add(soft < 0 ? 'Families are careful with money this year' : 'People are spending more this year', clamp(soft, -10, 6)); }
  if (c) add('How well you know each other', c.stance);
  add('Your reputation', (w.business.reputation - 50) * (c ? 0.6 : 0.4));
  add('What they remember about you', memoryOf(w, mind));
  add('Your own setting for talks', num(w, 'talk.ease'));
  if (t.prepay) add('Paying three months at once', mind.priority === 'price' ? 3 : -4);
  return [...out, ...t.points];
}
const total = (w: World, t: Talk) => willingness(w, t).reduce((s, p) => s + p.points!, 0);

// ---------------- opening ----------------
export function openTalk(w: World, topic: Topic, o: Partial<Talk> & { sid?: number; cid?: number }, causes: Cause[] = []): Talk {
  const s = w.students.find((x) => x.id === o.sid), c = w.contacts.find((x) => x.id === o.cid);
  const mind = (s ?? c)!.mind, name = s ? payerOf(s) : c!.name;
  const t: Talk = { id: newId(w), topic, price: s?.price ?? 0, bonus: 0, patience: mind.quick ? 3 : 4, used: [], lines: [], points: [], causes, ...o };
  if (t.bonus) t.points.push({ label: { price: 'They have seen you teach', raise: 'They were expecting it', stay: 'You asked early', contact: 'They asked for this meeting' }[topic], points: t.bonus });
  t.lines.push({ me: false, note: true, text: OPENERS[topic].replace('{payer}', name) });
  if (topic === 'raise') t.lines.push({ me: true, text: `It would be ${money(t.price)} a month instead of ${money(t.oldPrice!)}.` });
  if (topic === 'price') t.lines.push({ me: true, text: `It is ${money(t.price)} a month.` });
  w.talks.push(t);
  show(w, t);
  return t;
}
function show(w: World, t: Talk) {
  const card = addCard(w, 'talk', { tid: t.id });
  w.inbox = [card, ...w.inbox.filter((c) => c !== card)]; // a conversation comes before anything else
}
const levelNow = (w: World, t: Talk) => { const x = total(w, t); return x >= 65 ? 4 : x >= 45 ? 3 : x >= 28 ? 2 : 1; };

// ---------------- what the player sees ----------------
export function viewTalk(w: World, card: Card): CardView {
  const t = w.talks.find((x) => x.id === card.ctx.tid)!;
  const { s, c, mind, name } = who(w, t);
  const m = moves(t), choices: ChoiceView[] = [];
  const add = (id: string, label: string, hint?: string, locked?: string) => choices.push({ id, label, hint, locked });
  if (t.counter) {
    add('take', `Accept ${money(t.counter)}`, 'They keep this price');
    add('middle', `Meet in the middle at ${money(round((t.counter + t.price) / 2))}`, 'Not certain');
    add('hold', `Stay at ${money(t.price)}`, 'Not certain');
    add('leave', 'Thank them and end it here');
  } else {
    if (t.patience > 0) {
      for (const [id, x] of Object.entries(m)) if (!t.used.includes(id) && !(id === 'ask' && mind.known)) add(id, x.say, x.hint);
      if (s && t.topic !== 'raise' && !t.used.includes('cut')) add('cut', `Offer ${money(round(t.price * 0.9))} instead`, 'They keep this price');
      if (t.topic === 'raise' && !t.used.includes('cut')) add('cut', `Ask for ${money(round((t.price + t.oldPrice!) / 2))} instead`, 'Half the rise');
      if (t.topic === 'price' && !t.used.includes('prepay')) add('prepay', `Offer ${money(round(t.price * 0.92))} a month if they pay three months now`, 'Cash today, less in total');
      if (t.topic === 'raise' && !t.used.includes('delay')) add('delay', 'Start the new price in two months');
      if (t.topic === 'stay' && !t.used.includes('delay')) add('delay', 'Offer a month off and keep their place', 'You earn nothing from them that month');
    }
    add('decide', { price: 'Ask if they would like to start', raise: 'Ask if they can agree to it', stay: 'Ask if they will stay', contact: c ? CONTACTS[c.kind].ask : '' }[t.topic], 'Not certain');
    add('leave', { price: 'Tell them to take their time', raise: 'Drop the idea', stay: 'Let them go kindly', contact: 'Leave it there for today' }[t.topic]);
  }
  const bits = t.patience > 0 ? [] : [`${name} must go now.`];
  if (mind.known) bits.push(`${LEARNED[mind.priority].note}.`);
  return { dept: s ? 'students' : 'market', title: s ? payerLong(s) : `${c!.name}, ${CONTACTS[c!.kind].role.toLowerCase()}`, body: bits.join(' '), lines: t.lines.slice(-6), level: levelNow(w, t), choices };
}

// ---------------- playing a turn ----------------
const NOTHING: Result = { title: '', text: '', causes: [] };
export function playTalk(w: World, card: Card, id: string): Result {
  const t = w.talks.find((x) => x.id === card.ctx.tid)!;
  const { s, mind, name } = who(w, t);
  const say = (me: boolean, text: string) => t.lines.push({ me, text });
  const next = (): Result => { show(w, t); return NOTHING; };
  const move = moves(t)[id];

  if (move) {
    t.used.push(id); t.patience--;
    say(true, `You ${lower(move.say)}.`);
    if (id === 'ask') {
      const opens = !mind.guarded || (s ? s.trust : 40) >= 58 || rand(w) < 0.3;
      if (opens) mind.known = true;
      say(false, opens ? LEARNED[mind.priority].line : GUARDED);
      t.points.push({ label: 'You asked and listened', points: opens ? move.points[mind.priority] : 1 });
    } else {
      let p = move.points[mind.priority] + ((mind.quick ? move.quick : move.patient) ?? 0);
      if (id === 'numbers') {
        const good = activeStudents(w).filter((x) => x.progress >= 45 && x.satisfaction >= 62).length + Math.max((w.results ?? []).filter((o) => o.met).length, w.log.filter((l) => l.title.endsWith(' reached their goal')).length) * 2;
        if (good < 3) { p = -5; say(false, 'You have little to show yet, and they notice.'); } else say(false, move.reply[mind.priority]);
      } else say(false, move.reply[mind.priority]);
      if (id === 'free') w.me.energy = clamp(w.me.energy - 6);
      if (p) t.points.push({ label: p < 0 ? `It landed badly: ${lower(move.say)}` : move.say, points: p });
    }
    if (move.trust && s) s.trust = clamp(s.trust + move.trust);
    if (move.memory) remember(w, mind, move.memory.text, move.memory.weight);
    return next();
  }
  switch (id) {
    case 'cut':
      t.used.push('cut'); t.patience--;
      t.price = t.topic === 'raise' ? round((t.price + t.oldPrice!) / 2) : round(t.price * 0.9);
      say(true, `What about ${money(t.price)}?`);
      say(false, mind.priority === 'price' ? `${name} does the sum in their head and nods slowly.` : mind.priority === 'status' ? `“So the first price was not real?” ${name} raises an eyebrow.` : `“That helps a little.”`);
      if (mind.priority === 'status') t.points.push({ label: 'A quick discount made you look less serious', points: -8 });
      return next();
    case 'prepay':
      t.used.push('prepay'); t.patience--; t.prepay = 3; t.price = round(t.price * 0.92);
      say(true, `${money(t.price)} a month, if you pay for three months now.`);
      say(false, mind.priority === 'price' ? '“Three months at once... let me think. But it is cheaper.”' : '“And if we stop in the second month?”');
      return next();
    case 'delay':
      t.used.push('delay'); t.patience--; t.delay = true;
      say(true, t.topic === 'raise' ? 'It would start in two months, not now.' : 'Take a month off. I will keep the place.');
      say(false, t.topic === 'raise' ? '“That is fair. Thank you for the warning.”' : '“You would do that?”');
      return next();
    case 'middle': t.price = round((t.counter! + t.price) / 2); say(true, `Let us say ${money(t.price)}.`); t.counter = undefined; t.used.push('countered'); return settle(w, t, 14);
    case 'hold': say(true, `I have to stay at ${money(t.price)}.`); t.counter = undefined; t.used.push('countered'); return settle(w, t, mind.priority === 'status' ? 10 : -4);
    case 'take': t.price = t.counter!; return deal(w, t, []);
    case 'leave': return leave(w, t);
    default: return settle(w, t, 0);
  }
}
const lower = (x: string) => x[0]!.toLowerCase() + x.slice(1);
const end = (w: World, t: Talk) => { w.talks = w.talks.filter((x) => x !== t); };

/** They decide. Yes, no, a counter-offer, or not now. */
function settle(w: World, t: Talk, extra: number): Result {
  if (t.topic === 'contact') return settleContact(w, t);
  const { s, mind, name } = who(w, t);
  if (extra) t.points.push({ label: extra > 0 ? 'How you handled their offer' : 'You did not move on price', points: extra });
  const list = willingness(w, t), p = clamp(list.reduce((a, x) => a + x.points!, 0) / 100, 0.03, 0.97);
  const why: Cause[] = [...t.causes, { label: `Chance they would say yes: ${Math.round(p * 100)}%` }, ...list];
  if (rand(w) < p) return deal(w, t, why);
  // a counter-offer, once, if they are at least a little interested
  const floor = t.topic === 'raise' ? t.oldPrice! : 0;
  const number = round(Math.max(floor, Math.min(t.price * 0.93, Math.max(s!.budget * 0.95, t.price * 0.78))));
  if (t.topic !== 'stay' && !t.used.includes('countered') && p > 0.12 && number < t.price && number > floor) {
    t.counter = number;
    t.lines.push({ me: false, text: `${name} thinks for a moment. “Could you do ${money(number)}?”` });
    show(w, t);
    return NOTHING;
  }
  end(w, t);
  const e = log(w, 'students', { price: `${s!.name} did not join`, raise: `${name} refused the new price`, stay: `${s!.name} decided to stop` }[t.topic], { detail: 'You talked it through.', causes: why });
  if (t.topic === 'price') {
    s!.status = 'left';
    if (p > 0.18) {
      later(w, randInt(w, 25, 170), 'sys:return', { sid: s!.id }, [{ label: 'You talked before and they remembered you', logId: e.id }]);
      return { title: 'Not now', text: `“Let us think about it at home.” ${name} means it. They may come back.`, causes: why };
    }
    return { title: `${name} said no`, text: mind.priority === 'price' ? '“It is too much for us. Thank you for your time.”' : '“I do not think it is for us.”', causes: why };
  }
  if (t.topic === 'raise') {
    remember(w, mind, 'You asked for more money', -4);
    addToFactor(s!, 'You asked for more money', -5);
    if (rand(w) < 0.25) later(w, randInt(w, 4, 14), 'leaving', { sid: s!.id, why: 'price' }, [{ label: 'You asked for a higher price', logId: e.id }]);
    return { title: `${name} said no`, text: `“We agreed on ${money(t.oldPrice!)}.” The old price stays, and so does the memory of being asked.`, causes: why };
  }
  if (rand(w) < 0.3) later(w, randInt(w, 50, 200), 'sys:return', { sid: s!.id }, [{ label: 'You parted on good terms', logId: e.id }]);
  studentLeaves(w, s!, why, 'You tried to keep them.');
  return { title: `${s!.name} leaves`, text: 'They thank you, and they have already decided.', causes: why, tone: 'bad' };
}

function deal(w: World, t: Talk, why: Cause[]): Result {
  const { s, mind, name } = who(w, t);
  end(w, t);
  if (t.topic === 'price') {
    s!.price = t.price; s!.status = 'waiting'; s!.waitingSince ??= w.date;
    if (t.prepay) s!.prepaid = t.prepay;
    if (t.halfFirst) post(w, 'event', -Math.round(t.price / 2), `Half-price first month for ${s!.name}`);
    seat(w, s!.id);
    return { title: `${name} said yes`, text: `${money(t.price)} a month${t.prepay ? ', three months paid at the start' : ''}. ${s!.groupId ? `${s!.name} has a place in a group already.` : w.inbox.some((c) => c.def === 'place' && c.ctx.sid === s!.id) ? `Now find ${s!.name} a place.` : `${s!.name} is on your waiting list.`}`, causes: why, tone: 'good' };
  }
  if (t.topic === 'raise') {
    if (t.delay) later(w, 60, 'sys:price', { sid: s!.id, price: fullPrice({ ...s!, price: t.price }) }); else s!.price = t.price;
    addToFactor(s!, 'A higher price', -2);
    log(w, 'money', `${name} agreed to ${money(t.price)} a month`, { detail: `It was ${money(t.oldPrice!)}.${t.delay ? ' It starts in two months.' : ''}`, causes: why, tone: 'good' });
    return { title: 'Agreed', text: t.delay ? `The new price starts in two months. ${name} thanks you for the notice.` : `${name} will pay ${money(t.price)} from the next payment.`, causes: why, tone: 'good' };
  }
  s!.price = t.price;
  addToFactor(s!, 'You asked and listened', 9); s!.trust = clamp(s!.trust + 6);
  remember(w, mind, 'You fought to keep them', 5);
  if (t.delay) { s!.status = 'paused'; s!.nextFeeOn = addDays(w.date, 30); later(w, 30, 'sys:back', { sid: s!.id }); } else chargeFee(w, s!);
  log(w, 'students', `${s!.name} decided to stay`, { causes: why, tone: 'good' });
  return { title: `${s!.name} stays`, text: t.delay ? 'They take a month off and come back after it. Their place is safe.' : 'You learn more in ten minutes than in the last two months. They stay.', causes: why, tone: 'good' };
}

function leave(w: World, t: Talk): Result {
  const { s, c, name } = who(w, t);
  end(w, t);
  if (t.topic === 'price') {
    s!.status = 'left';
    const warm = total(w, t);
    if (rand(w) < clamp(warm / 110, 0.05, 0.75)) later(w, randInt(w, 4, 60), 'sys:return', { sid: s!.id }, [{ label: 'You gave them time to think' }]);
    log(w, 'students', `${name} is thinking about it`, { detail: 'You did not press them.' });
    return { title: 'No pressure', text: `“Thank you. We will call you.” Some people do.`, causes: [] };
  }
  if (t.topic === 'raise') return { title: 'You let it go', text: `${name} looks relieved. The price stays at ${money(t.oldPrice!)}.`, causes: [] };
  if (t.topic === 'stay') {
    remember(w, s!.mind, 'You let them go kindly', 5);
    if (rand(w) < (t.why === 'unhappy' ? 0.1 : 0.45)) later(w, randInt(w, 50, 200), 'sys:return', { sid: s!.id }, [{ label: 'You parted on good terms' }]);
    studentLeaves(w, s!, t.causes, 'You wished them well.');
    return { title: 'A good goodbye', text: `You send ${s!.name} a short list of what to practise next.`, causes: t.causes };
  }
  return finishMeeting(w, t, c!, 'A good first step', `You shake hands. ${name} walks you to the door, which is a good sign.`, []);
}

// ---------------- contacts: deals that take seasons ----------------
function finishMeeting(w: World, t: Talk, c: Contact, title: string, text: string, why: Cause[]): Result {
  const earned = t.points.reduce((s, p) => s + p.points!, 0);
  c.stance = clamp(c.stance + clamp(earned * 0.45, -15, 16), 0, 90);
  c.meetings++; c.lastMet = w.date;
  end(w, t);
  log(w, 'market', `You met ${c.name}`, { detail: text, causes: why });
  return { title, text, causes: why };
}
function settleContact(w: World, t: Talk): Result {
  const c = w.contacts.find((x) => x.id === t.cid)!, def = CONTACTS[c.kind];
  const list = willingness(w, t), sum = list.reduce((a, x) => a + x.points!, 0);
  const inSeason = !def.months.length || def.months.includes(monthOf(w.date));
  if (!inSeason) { c.hint = def.monthsNote; return finishMeeting(w, t, c, 'Wrong season', `“I like it. But not now.” ${def.monthsNote}`, list); }
  const p = clamp((sum - 30) / 100, 0.02, 0.9);
  const why: Cause[] = [{ label: `Chance they would say yes: ${Math.round(p * 100)}%` }, ...list, { label: 'A deal like this is a big step', points: -30 }];
  if (rand(w) >= p) {
    remember(w, c.mind, 'You asked and they were not ready', sum < 45 ? -4 : -1);
    c.hint = `They want: ${lower(def.wants)}.`;
    return finishMeeting(w, t, c, sum >= 65 ? 'Not yet' : 'Not now', `${def.no} They are ${sum >= 65 ? 'close' : 'some way from yes'}.`, why);
  }
  finishMeeting(w, t, c, '', 'You reached an agreement.', why);
  closeDeal(w, c);
  log(w, 'market', `${c.name} said yes`, { detail: def.deal, causes: [...why, { label: `It took ${c.meetings} ${c.meetings === 1 ? 'meeting' : 'meetings'}` }], major: true, tone: 'good' });
  return { title: `${c.name} says yes`, text: def.deal, causes: why, tone: 'good' };
}
function closeDeal(w: World, c: Contact) {
  c.stance = 60; delete c.hint;
  const until = (d: number) => { c.dealUntil = addDays(w.date, d); };
  if (c.kind === 'school' || c.kind === 'tutor') until(365);
  if (c.kind === 'landlord') { until(180); w.business.roomDiscount = { share: 0.3, until: c.dealUntil! }; }
  if (c.kind === 'company') { until(120); w.commitments.push({ id: newId(w), label: 'Company classes', hours: 6, until: c.dealUntil!, weeklyPay: Math.round(num(w, 'deal.companyPay')) }); }
  if (c.kind === 'employer') { until(3650); w.permitOn = w.date; }
}
/** Why a meeting cannot happen now, or undefined if it can. */
export function meetingBlock(w: World, c: Contact): string | undefined {
  if (c.dealUntil && c.dealUntil >= w.date) return 'You have a deal';
  if (c.kind === 'employer' && w.job.status === 'left') return 'You no longer work there';
  if (c.kind === 'employer' && canTeach(w)) return 'You do not need permission';
  if (c.kind === 'company' && !canTeach(w)) return 'Your contract does not allow it yet';
  const gap = num(w, 'talk.meetGap');
  if (c.lastMet && addDays(c.lastMet, gap) > w.date) return `Too soon. Try after ${showDay(addDays(c.lastMet, gap))}`;
  return undefined;
}
const showDay = (d: string) => `${Number(d.slice(8))} ${showMonth(d)}`;
