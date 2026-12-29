import peopleJson from '../data/people.json';
import type { Card, CardView, Cause, ChoiceView, Group, Part, Result, Student, World } from './types';
import {
  clone,  PARTS, activeStudents, addToFactor, canTeach, cash, clamp, factorCauses, freePattern, isRegistered, log, membersOf, money, newId, num, openGroups,
  owe, partBusy, patternName, post, randInt, roomCostPerMonth, totals, waiting, working, monthlyPicture, chance,
} from './core';
import { addDays, addMonths, daysBetween, showDate, showMonth } from './dates';
import { choiceHint, choiceLock, fill, findEvent, resolveEvent, roll, subjectOf } from './effects';
import { addCard, chargeFee, closeEmpty, joinGroup, later, lessonQuality, studentLeaves } from './sim';

const LEVEL = { 1: 'A2', 2: 'B1', 3: 'B2' } as const;
export const levelName = (n: 1 | 2 | 3) => LEVEL[n];
interface Handler { view(w: World, c: Card): CardView; resolve(w: World, c: Card, choice: string): Result }

/** When the player will be allowed to teach, if a date is known. */
const freeOn = (w: World) => (canTeach(w) ? w.date : w.job.endsOn ? addDays(w.job.endsOn, 1) : undefined);

function joinMods(w: World, s: Student, price: number) {
  const gap = clamp(((s.budget - price) / num(w, 'price.market')) * 0.9, -0.5, 0.35);
  return [
    { label: gap < 0 ? 'More than they hoped to pay' : 'Within what they can pay', add: gap },
    { label: 'How much they trust you', add: (s.trust - 50) * 0.006 },
    { label: 'Your reputation', add: (w.business.reputation - 50) * 0.004 },
  ];
}
function toWaiting(w: World, s: Student) { s.status = 'waiting'; s.waitingSince ??= w.date; }
function lost(w: World, s: Student, causes: Cause[], detail: string) {
  s.status = 'left';
  log(w, 'students', `${s.name} did not join`, { detail, causes });
}
function askJoin(w: World, s: Student, price: number, base: number, causes: Cause[]): Result {
  const r = roll(w, base, joinMods(w, s, price));
  const all = [...causes, ...r.causes];
  if (!r.ok) {
    const text = s.budget < price ? '“Thank you, we will think about it.” They do not write again.' : '“Let us decide next week.” Next week never comes.';
    lost(w, s, all, text);
    return { title: `${s.name} said no`, text, causes: all };
  }
  s.price = price; toWaiting(w, s);
  addCard(w, 'place', { sid: s.id });
  return { title: `${s.name} said yes`, text: `They agree to ${money(price)} a month. Now find them a place.`, causes: all, tone: 'good' };
}

function describe(s: Student) {
  return `${s.name} is ${s.adult ? 'an adult' : 'a school pupil'} at about ${LEVEL[s.level]} level and wants help with ${s.goal}. ${s.part[0]!.toUpperCase() + s.part.slice(1)}s suit them best.`;
}
function quoteOf(w: World, s: Student) {
  const r = s.budget / num(w, 'price.market');
  const pool = r < 0.92 ? peopleJson.tight : r < 1.22 ? peopleJson.normal : peopleJson.easy;
  return pool[s.id % pool.length];
}
const groupHint = (w: World, g: Group) => {
  const m = membersOf(w, g.id);
  return `${patternName(g.pattern, w.setup.lessonsPerWeek)}, ${g.part}, ${g.place} · ${m.length} student${m.length === 1 ? '' : 's'} (${m.map((s) => LEVEL[s.level]).join(', ')})`;
};

function placeOdds(s: Student, part: Part, place: 'room' | 'online') {
  if (part === s.part && place === 'room') return undefined; // exactly what they asked for
  const mods = [];
  if (part !== s.part) mods.push({ label: 'Not the time they asked for', add: -0.3 });
  if (place === 'online') mods.push(s.onlineOk ? { label: 'Online suits them', add: 0.1 } : { label: 'They want lessons in person', add: -0.45 });
  mods.push({ label: 'How much they trust you', add: (s.trust - 50) * 0.006 });
  return mods;
}

const H: Record<string, Handler> = {
  enquiry: {
    view(w, c) {
      const s = subjectOf(w, c)!;
      const p = w.business.price;
      const choices: ChoiceView[] = canTeach(w)
        ? [
          { id: 'trial', label: 'Offer a free trial lesson', hint: 'Takes time and energy' },
          { id: 'quote', label: `Tell them your price, ${money(p)} a month` },
          { id: 'lower', label: `Offer ${money(lowPrice(p))} a month to win them`, hint: 'They keep this price' },
          { id: 'no', label: 'Say it is not a good fit' },
        ]
        : [
          { id: 'tell', label: freeOn(w) ? `Say you can start on ${showDate(freeOn(w)!)}` : 'Say you will be free later, with no date yet', hint: 'Asks them to join your waiting list' },
          { id: 'recommend', label: 'Recommend another tutor' },
          { id: 'no', label: 'Say you cannot help' },
        ];
      const back = s.source === 'Came back to you';
      return {
        dept: 'students', title: back ? `${s.name} is back` : `${s.name} is asking about lessons`,
        body: describe(s) + (canTeach(w) ? '' : ' Your contract does not let you teach them yet.'), quote: quoteOf(w, s), choices,
      };
    },
    resolve(w, c, id) {
      const s = subjectOf(w, c)!;
      const src: Cause[] = c.causes;
      if (id === 'trial') {
        w.me.energy = clamp(w.me.energy - 3);
        later(w, randInt(w, 2, 4), 'trial', { sid: s.id }, src);
        return { title: 'Trial booked', text: `${s.name} will come later this week.`, causes: [] };
      }
      if (id === 'quote') return askJoin(w, s, w.business.price, 0.3, src);
      if (id === 'lower') return askJoin(w, s, lowPrice(w.business.price), 0.3, src);
      if (id === 'tell') {
        const f = freeOn(w);
        const days = f ? daysBetween(w.date, f) : 150;
        const r = roll(w, 0.75, [{ label: f ? `A wait of ${days} days` : 'You could not give a date', add: -days * 0.004 }, { label: 'How much they trust you', add: (s.trust - 50) * 0.006 }]);
        const causes = [...src, ...r.causes];
        if (r.ok) { toWaiting(w, s); log(w, 'students', `${s.name} joined your waiting list`, { causes, tone: 'good' }); return { title: 'They will wait', text: `${s.name} is on your waiting list. People do not wait forever.`, causes, tone: 'good' }; }
        lost(w, s, causes, 'They needed lessons sooner.');
        return { title: 'They cannot wait', text: '“We need to start now.” Fair enough.', causes };
      }
      lost(w, s, src, id === 'recommend' ? 'You sent them to another tutor.' : 'You turned them down.');
      if (id === 'recommend') {
        w.business.reputation = clamp(w.business.reputation + 1);
        if (chance(w, 0.35)) later(w, randInt(w, 60, 180), 'enquiry', { trust: 16, source: 'Someone you once helped for nothing' }, [{ label: `You found a tutor for ${s.name}` }]);
        return { title: 'You helped anyway', text: 'They thank you twice. The other tutor thanks you too.', causes: [] };
      }
      return { title: 'You said no', text: 'Short and polite. You move on.', causes: [] };
    },
  },

  trial: {
    view(w, c) {
      const s = subjectOf(w, c)!;
      return {
        dept: 'teaching', title: `${s.name} came for the trial`, body: `You taught for forty minutes and found two things worth fixing. ${s.adult ? 'They pack' : 'The parent packs'} up slowly, waiting for you to speak.`,
        choices: [
          { id: 'ask', label: `Ask them to join at ${money(w.business.price)}` },
          { id: 'half', label: 'Offer the first month at half price', hint: `Full price after that. You give up ${money(w.business.price / 2)}` },
          { id: 'think', label: 'Send a short written plan and let them think' },
        ],
      };
    },
    resolve(w, c, id) {
      const s = subjectOf(w, c)!;
      const good = (lessonQuality(w, -1) - 60) * 0.6;
      s.trust = clamp(s.trust + 6 + good);
      if (id === 'half') {
        const r = askJoin(w, s, w.business.price, 0.56, [...c.causes, { label: 'They saw you teach, and month one is half price' }]);
        if (s.status === 'waiting') post(w, 'event', -Math.round(w.business.price / 2), `Half-price first month for ${s.name}`);
        return r;
      }
      if (id === 'think') { w.me.energy = clamp(w.me.energy - 2); s.trust = clamp(s.trust + 12); return askJoin(w, s, w.business.price, 0.38, [...c.causes, { label: 'They saw you teach and read your plan' }]); }
      return askJoin(w, s, w.business.price, 0.42, [...c.causes, { label: 'They saw you teach' }]);
    },
  },

  place: {
    view(w, c) {
      const s = subjectOf(w, c)!;
      const lock = !canTeach(w) ? 'Your contract does not allow private work yet' : !isRegistered(w) ? 'Register as a sole trader first (Business tab)' : undefined;
      const choices: ChoiceView[] = [];
      const max = num(w, 'group.max');
      const sure = (part: Part, place: 'room' | 'online') => (placeOdds(s, part, place) ? ' · They may refuse' : '');
      for (const g of openGroups(w).filter((g) => membersOf(w, g.id).length < max).sort((a, b) => Number(b.part === s.part) - Number(a.part === s.part))) {
        choices.push({ id: `g:${g.id}`, label: 'Add to an existing group', hint: groupHint(w, g) + sure(g.part, g.place), locked: lock });
      }
      const parts = freePattern(w, s.part) ? [s.part] : PARTS.filter((p) => freePattern(w, p));
      for (const p of parts) {
        const days = patternName(freePattern(w, p)!, w.setup.lessonsPerWeek);
        choices.push({ id: `room:${p}`, label: `Open a room group, ${p}s`, hint: `${days} · Room about ${money(roomCostPerMonth(w))} a month${sure(p, 'room')}`, locked: lock });
        choices.push({ id: `online:${p}`, label: `Open an online group, ${p}s`, hint: `${days} · No room cost${sure(p, 'online')}`, locked: lock });
      }
      choices.push({ id: 'wait', label: 'Keep them on the waiting list', hint: 'You can place them later from People' });
      const busy = partBusy(w, s.part) ? ` Your job fills your ${s.part}s.` : '';
      return { dept: 'space', title: `Where will ${s.name} study?`, body: `${LEVEL[s.level]} level, prefers ${s.part}s, pays ${money(s.price)} a month.${busy}`, choices };
    },
    resolve(w, c, id) {
      const s = subjectOf(w, c)!;
      if (id === 'wait') return { title: 'On the waiting list', text: `${s.name} will wait for now. Each week some people give up.`, causes: [] };
      const [kind, arg] = id.split(':') as [string, string];
      const g = kind === 'g' ? w.groups.find((x) => x.id === Number(arg))! : undefined;
      const part = g?.part ?? (arg as Part), place = g?.place ?? (kind as 'room' | 'online');
      const odds = placeOdds(s, part, place);
      let causes: Cause[] = [];
      if (odds) {
        const r = roll(w, 0.78, odds);
        causes = r.causes;
        if (!r.ok) {
          s.trust = clamp(s.trust - 5);
          log(w, 'students', `${s.name} refused the place you offered`, { causes });
          return { title: `${s.name} would rather wait`, text: 'That option does not work for them. They stay on your list for now.', causes };
        }
      }
      let gid = g?.id;
      if (!gid) {
        gid = newId(w);
        w.groups.push({ id: gid, pattern: freePattern(w, part)!, part, place, openedOn: w.date, roomOwed: 0, lessons: 0 });
      }
      joinGroup(w, s, gid, causes);
      const n = membersOf(w, gid).length;
      const income = membersOf(w, gid).reduce((t, x) => t + x.price, 0), room = roomCostPerMonth(w);
      const text = place === 'room'
        ? `${n} in the group now. It brings in ${money(income)} a month and the room costs about ${money(room)}.`
        : `${n} in the group now, with no room to pay for.`;
      return { title: `${s.name} starts`, text, causes, tone: 'good' };
    },
  },

  late: {
    view(w, c) {
      const s = subjectOf(w, c)!, e = w.ledger.find((x) => x.id === c.ctx.eid)!;
      return {
        dept: 'money', title: `${s.name} has not paid`, body: `${money(e.amount)} was due on ${showDate(e.dueOn)}. ${s.adult ? 'They have' : 'The family has'} been friendly, and quiet about it.`,
        choices: [
          { id: 'remind', label: 'Send a friendly reminder' },
          { id: 'half', label: 'Take half now and half in two weeks' },
          { id: 'pause', label: 'Pause their lessons until they pay' },
          { id: 'wait', label: 'Say nothing yet' },
        ],
      };
    },
    resolve(w, c, id) {
      const s = subjectOf(w, c)!, e = w.ledger.find((x) => x.id === c.ctx.eid)!;
      const sched = w.scheduled.find((x) => x.def === 'sys:pay' && x.ctx.eid === e.id);
      const payIn = (d: number) => { const on = addDays(w.date, d); if (sched) { if (sched.on > on) sched.on = on; } else later(w, d, 'sys:pay', { eid: e.id }); };
      log(w, 'money', `${s.name} paid late`, { detail: { remind: 'You sent a reminder.', half: 'You split the payment.', pause: 'You paused the lessons.', wait: 'You waited.' }[id], causes: c.causes });
      if (id === 'remind') { payIn(randInt(w, 1, 6)); addToFactor(s, 'A payment reminder', -1); return { title: 'Reminder sent', text: '“So sorry, it went out of my head. This week.”', causes: [] }; }
      if (id === 'half') {
        const half = Math.round(e.amount / 2);
        e.amount -= half; e.paidOn = w.date; e.date = w.date;
        const rest = owe(w, 'fees', half, `${s.name}, second half`, { studentId: s.id, dueOn: addDays(w.date, 14) });
        w.scheduled = w.scheduled.filter((x) => x !== sched);
        later(w, 14, 'sys:pay', { eid: rest.id });
        s.trust = clamp(s.trust + 6);
        return { title: 'Half now', text: `They send ${money(e.amount)} within the hour and thank you for being human about it.`, causes: [] };
      }
      if (id === 'pause') {
        const r = roll(w, 0.62, [{ label: 'How much they trust you', add: (s.trust - 50) * 0.008 }, { label: 'How happy they are with lessons', add: (s.satisfaction - 60) * 0.006 }]);
        if (!r.ok) { studentLeaves(w, s, [{ label: 'You paused lessons over a late payment' }, ...r.causes], 'They took it as an insult and did not pay.'); return { title: `${s.name} is gone`, text: 'They took it as an insult. The money is gone too.', causes: r.causes, tone: 'bad' }; }
        s.status = 'paused'; s.trust = clamp(s.trust - 6); payIn(randInt(w, 1, 4));
        return { title: 'Lessons paused', text: 'A cool reply, then a promise to pay in a few days.', causes: r.causes };
      }
      if (sched) sched.on = addDays(sched.on, randInt(w, 0, 6)); else later(w, 10, 'sys:pay', { eid: e.id });
      return { title: 'You wait', text: 'It may simply arrive. You check your phone more than you would like.', causes: [] };
    },
  },

  leaving: {
    view(w, c) {
      const s = subjectOf(w, c)!;
      const body = {
        own: `${s.adult ? 'They explain' : 'The parent explains'} that something has changed at home and lessons no longer fit.`,
        summer: 'School is out and nobody wants to sit in a classroom. They may stop until autumn.',
        unhappy: 'They are choosing their words carefully. It is clear they have been thinking about this for a while.',
      }[String(c.ctx.why) as 'own'];
      return {
        dept: 'students', title: `${s.name} may stop`, body,
        choices: [
          { id: 'talk', label: 'Ask what would make them stay', hint: 'Not certain' },
          { id: 'offer', label: `Offer ${money(lowPrice(s.price))} a month from now on`, hint: `${money(s.price)} today · Not certain` },
          { id: 'hurry', label: 'Say their place will go to someone else', hint: 'Not certain' },
          { id: 'bye', label: 'Let them go, and leave the door open' },
        ],
      };
    },
    resolve(w, c, id) {
      const s = subjectOf(w, c)!, why = String(c.ctx.why) as 'own' | 'summer' | 'unhappy';
      const trust = { label: 'How much they trust you', add: (s.trust - 50) * 0.008 };
      if (id === 'bye') {
        s.trust = clamp(s.trust + 5);
        if (chance(w, why === 'unhappy' ? 0.08 : 0.45)) later(w, randInt(w, 50, 160), 'sys:return', { sid: s.id }, [{ label: 'You parted on good terms' }]);
        studentLeaves(w, s, c.causes, 'You wished them well.');
        return { title: 'A good goodbye', text: `You send ${s.name} a short list of what to practise next. The door is open.`, causes: c.causes };
      }
      const base = { talk: { own: 0.22, summer: 0.32, unhappy: 0.5 }, offer: { own: 0.18, summer: 0.4, unhappy: 0.42 }, hurry: { own: 0.12, summer: 0.3, unhappy: 0.22 } }[id as 'talk'][why];
      const r = roll(w, base, [trust]);
      const causes = [...c.causes, ...r.causes];
      if (r.ok) {
        if (id === 'offer') s.price = lowPrice(s.price);
        if (id === 'talk') { addToFactor(s, 'You asked and listened', 10); s.trust = clamp(s.trust + 6); }
        if (id === 'hurry') s.trust = clamp(s.trust - 12);
        chargeFee(w, s);
        log(w, 'students', `${s.name} decided to stay`, { causes, tone: 'good' });
        return { title: `${s.name} stays`, text: { talk: 'You learn more in ten minutes than in the last two months. They stay.', offer: 'The lower price settles it.', hurry: 'They stay, but the warmth is gone.' }[id]!, causes, tone: 'good' };
      }
      if (id === 'hurry') w.business.reputation = clamp(w.business.reputation - 2);
      studentLeaves(w, s, causes, id === 'hurry' ? 'Your pressure did not help.' : 'You tried to keep them.');
      return { title: `${s.name} leaves`, text: id === 'hurry' ? '“Then please give it to them.” They will tell this story to others.' : 'They thank you, and they have already decided.', causes, tone: 'bad' };
    },
  },

  crisis: {
    view(w) {
      const need = loanSize(w);
      return {
        dept: 'money', title: 'You cannot cover your bills', body: `You are ${money(-Math.min(0, cash(w)))} short. Nothing ends here, but something has to give.`,
        choices: [
          { id: 'borrow', label: `Ask family for ${money(need)}`, hint: 'Weighs on home life until you pay it back' },
          { id: 'job', label: 'Take part-time work for three months', hint: `14 h a week, pays ${money(num(w, 'job.partTimePay'))} a week`, locked: w.commitments.some((c) => c.label === 'Part-time work') ? 'You are already doing this' : !canTeach(w) ? 'Your contract does not allow other work' : undefined },
          { id: 'cut', label: 'Cut living costs by a fifth', hint: 'Until you change it back in Money', locked: w.frugal ? 'Already cut' : undefined },
          { id: 'sell', label: 'Sell things you own', hint: `Brings in about ${money(1_500_000)}` },
          { id: 'delay', label: 'Ask everyone for a little more time', hint: 'Buys you about ten days' },
        ],
      };
    },
    resolve(w, c, id) {
      const done = (title: string, text: string, causes: Cause[] = c.causes): Result => { log(w, 'money', 'You ran out of cash', { detail: `${title}. ${text}`, causes, major: true, tone: 'bad' }); return { title, text, causes }; };
      if (id === 'borrow') {
        let n = loanSize(w);
        const r = roll(w, 0.8, [{ label: 'How things are at home', add: (w.me.family - 50) * 0.008 }, { label: 'What you already owe them', add: -(w.loan / 1_000_000) * 0.02 }]);
        if (!r.ok) n = Math.round(n / 2 / 100_000) * 100_000;
        w.loan += n; post(w, 'loan', n, 'Borrowed from family');
        w.me.family = clamp(w.me.family - (r.ok ? 8 : 13));
        return done(r.ok ? 'They lend it to you' : 'They can only give half', r.ok ? 'No papers, no date. Somehow that feels heavier.' : 'They give what they have. You can see it was not easy.', [...c.causes, ...r.causes]);
      }
      if (id === 'job') { w.commitments.push({ id: newId(w), label: 'Part-time work', hours: 14, until: addDays(w.date, 90), weeklyPay: Math.round(num(w, 'job.partTimePay')) }); return done('You take part-time work', 'It pays on Sundays and it takes your freshest hours.'); }
      if (id === 'cut') { w.frugal = true; return done('You cut back', 'Cheaper food, fewer taxis, no weekends out. Home feels it.'); }
      if (id === 'sell') { post(w, 'event', 1_500_000, 'Sold belongings'); w.me.family = clamp(w.me.family - 3); return done('You sell a few things', 'The buyer bargains hard and leaves happy.'); }
      w.me.energy = clamp(w.me.energy - 8); w.me.family = clamp(w.me.family - 3);
      return done('You ask for time', 'Most people say yes once. You sleep badly.');
    },
  },

  month: {
    view(w, c) {
      const from = String(c.ctx.from), to = String(c.ctx.to), t = totals(w, from, to);
      const joined = w.students.filter((s) => s.joinedOn && s.joinedOn >= from && s.joinedOn <= to).length;
      const left = w.log.filter((l) => l.date >= from && l.date <= to && l.title.endsWith(' left')).length;
      return {
        dept: 'money', title: `${showMonth(from)} in review`,
        body: t.net >= 0 ? 'You ended the month with more than you started.' : 'You spent more than you earned this month.',
        stats: [['Money in', money(t.income)], ['Money out', money(t.spent)], ['Difference', money(t.net)], ['Room hire', money(-(t.by.room ?? 0))], ['Students now', String(activeStudents(w).length)], ['Joined / left', `${joined} / ${left}`]],
        choices: [{ id: 'ok', label: 'Carry on' }],
      };
    },
    resolve: () => ({ title: '', text: '', causes: [] }),
  },

  jobEnded: {
    view(w) {
      const n = waiting(w).length, m = monthlyPicture(w);
      return {
        dept: 'job', title: 'Your last day is behind you',
        body: `No more salary after the final payment. Your time is your own. ${n ? `${n} ${n === 1 ? 'person is' : 'people are'} on your waiting list.` : 'Nobody is on your waiting list yet.'} Living costs are ${money(m.living)} a month.`,
        choices: [{ id: 'ok', label: isRegistered(w) ? 'Start teaching' : 'Next: get registered' }],
      };
    },
    resolve: () => ({ title: '', text: '', causes: [] }),
  },
  registered: {
    view(w) {
      const n = waiting(w).length;
      return { dept: 'legal', title: 'You are registered', body: `You can now take paying students${canTeach(w) ? '' : ' once your contract allows it'}. Social tax is due every month from now on, with or without students.${n ? ` ${n} on your waiting list: place them from People.` : ''}`, choices: [{ id: 'ok', label: 'Good' }] };
    },
    resolve: () => ({ title: '', text: '', causes: [] }),
  },
};

export const lowPrice = (p: number) => Math.round((p * 0.85) / 10_000) * 10_000;
const loanSize = (w: World) => Math.ceil((Math.max(0, -cash(w)) + w.setup.monthlyExpenses) / 500_000) * 500_000 || 500_000;

export function viewCard(w: World, c: Card): CardView {
  const def = findEvent(w, c.def);
  if (def) {
    const s = subjectOf(w, c);
    return {
      dept: def.dept, title: fill(w, def.title, s), body: fill(w, def.body, s), quote: def.quote,
      choices: def.choices.map((x) => ({ id: x.id, label: fill(w, x.label, s), hint: choiceHint(w, x), locked: choiceLock(w, x) })),
    };
  }
  const h = H[c.def];
  if (!h) throw new Error(`Unknown card: ${c.def}`);
  return h.view(w, c);
}

/** Apply one decision. Returns a new world; the old one is untouched. */
export function decide(w0: World, cardId: number, choiceId: string): { world: World; result: Result } {
  const w = clone(w0);
  const card = w.inbox.find((c) => c.id === cardId);
  if (!card) throw new Error('That card is gone');
  const choice = viewCard(w, card).choices.find((c) => c.id === choiceId);
  if (!choice || choice.locked) throw new Error('That choice is not available');
  w.inbox = w.inbox.filter((c) => c !== card);
  const def = findEvent(w, card.def);
  const result = def ? resolveEvent(w, card, def, choiceId) : H[card.def]!.resolve(w, card, choiceId);
  return { world: w, result };
}

// ---------------- things the player can do at any time ----------------
type Act = (w: World) => void;
const act = (w0: World, f: Act): World => { const w = clone(w0); f(w); return w; };

export function noticeEnd(w: World): string {
  const { noticeAmount: n, noticeUnit } = w.setup;
  return noticeUnit === 'months' ? addMonths(w.date, n) : addDays(w.date, n);
}
export const giveNotice = (w0: World) => act(w0, (w) => {
  if (w.job.status !== 'employed') return;
  w.job = { ...w.job, status: 'notice', noticeGivenOn: w.date, endsOn: noticeEnd(w) };
  log(w, 'job', 'You gave notice', { detail: `Last day: ${showDate(w.job.endsOn!, true)}.`, major: true });
});
export const register = (w0: World) => act(w0, (w) => {
  if (w.business.registeredOn || w.business.registerDoneOn) return;
  post(w, 'setup', -num(w, 'reg.fee'), 'Sole trader registration');
  w.business.registerDoneOn = addDays(w.date, Math.max(1, num(w, 'reg.days')));
  log(w, 'legal', 'You applied to register as a sole trader');
});
export const setPlan = (w0: World, plan: World['plan']) => act(w0, (w) => { w.plan = { ...plan }; });
export const setPrice = (w0: World, price: number) => act(w0, (w) => {
  if (price === w.business.price) return;
  log(w, 'market', `You changed your price to ${money(price)}`, { detail: `It was ${money(w.business.price)}. Current students keep their price.` });
  w.business.price = Math.max(0, Math.round(price));
});
export const setFrugal = (w0: World, on: boolean) => act(w0, (w) => { w.frugal = on; });
export const repay = (w0: World, amount: number) => act(w0, (w) => {
  const n = Math.min(Math.round(amount), w.loan, Math.max(0, cash(w)));
  if (n <= 0) return;
  w.loan -= n; post(w, 'loan', -n, 'Paid back to family'); w.me.family = clamp(w.me.family + 4);
});
export const placeNow = (w0: World, sid: number) => act(w0, (w) => {
  if (w.inbox.some((c) => c.def === 'place' && c.ctx.sid === sid)) return;
  addCard(w, 'place', { sid });
});
export const moveGroup = (w0: World, gid: number, place: 'room' | 'online') => act(w0, (w) => {
  const g = w.groups.find((x) => x.id === gid);
  if (!g || g.closedOn || g.place === place) return;
  g.place = place;
  for (const s of membersOf(w, gid)) if (place === 'online') addToFactor(s, 'Lessons moved online', s.onlineOk ? 0 : -9);
  log(w, 'space', place === 'online' ? 'You moved a group online' : 'You moved a group into a room');
});
export const closeGroup = (w0: World, gid: number) => act(w0, (w) => {
  for (const s of membersOf(w, gid)) { addToFactor(s, 'You closed their group', -15); studentLeaves(w, s, [{ label: 'You closed the group' }], 'Their group was closed.'); }
  closeEmpty(w);
});
export const setAssumption = (w0: World, id: string, value: number | undefined) => act(w0, (w) => {
  if (value === undefined) delete w.overrides[id]; else w.overrides[id] = value;
});
export const correctCash = (w0: World, actual: number) => act(w0, (w) => {
  const d = Math.round(actual) - cash(w);
  if (d) post(w, 'correction', d, 'You corrected your balance');
});
export const updateSetup = (w0: World, s: World['setup']) => act(w0, (w) => {
  const old = w.setup;
  // the start date, savings and whether there was a job are history once a career has begun
  w.setup = { ...s, startDate: old.startDate, savings: old.savings, hasJob: old.hasJob };
  if (old.hasJob && s.salary !== old.salary) w.job.salary = s.salary;
  if (s.price !== old.price) w.business.price = s.price;
});
export { factorCauses, working };
