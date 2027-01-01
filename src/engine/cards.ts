import peopleJson from '../data/people.json';
import type { Card, CardView, Cause, ChoiceView, Result, Student, World } from './types';
import {
  canTakeGroup, groupName, clone,  activeStudents, addToFactor, canAdvertise, canTeach, cash, clamp, factorCauses, isRegistered, log, membersOf, money, newId, num, openGroups,
  SPACES, isSelf, districtName, type SpaceId, owe, partBusy, post, randInt, roomCostAt, roomCostPerMonth, siteOf, totals, waiting, working, monthlyPicture, chance, livingNow, fullPrice,
} from './core';
import { addDays, daysBetween, showDate, showMonth } from './dates';
import { CONTACTS, GUARDED, LEARNED } from '../data/talk';
import { memoryOf, payerOf, remember } from './people';
import { adResult, campaignBlock, channel, liftDistrict, placeBlock, setPlace, startCampaign } from './market';
import { RESULT_CARDS, aimText, askShare, gotText, makeAim, nextGoal, publish, sit, storyReach } from './results';
import { meetingBlock, openTalk, playTalk, viewTalk } from './talk';
import { gather, noNewGroup, openPlace, placeOdds, placesFor, recommended, setGroupPlace } from './places';
import { OFFICE_CARDS, aheadBlock, bankBlock, bankSum, findMoney } from './office';
import { goodbye, hire, trait, worth } from './staff';
import { SITE_CARDS } from './sites';
import { CHAIN_CARDS } from './chain';
import { LEADER_CARDS, films } from './leaders';
import { ROLES, per, roomBusy } from './core';
import { queuePlans } from './auto';
import { choiceHint, choiceLock, fill, findEvent, resolveEvent, roll, staffOf, subjectOf } from './effects';
import { DECK } from './deck';
import { delegate, helper } from './team';
import { STUDY_CARDS } from './study';
import { SUPPORT_CARDS } from './support';
import { PRO_CARDS } from './pros';
import { JOB_CARDS, noticeEnd } from './job';
import { SOLO_CARDS, settle } from './solo';
import { EARLY_CARDS } from './early';
import { GROW_CARDS, handCost, handOver, mayFollow } from './grow';
import { MEETING_CARDS, isMeeting, meet, meetingView } from './meeting';
import { QUEST_CARDS } from './quest';
import { books } from './finance';
import { doFinding } from './finance-do';
import { addCard, chargeFee, closeEmpty, joinGroup, later, lessonQuality, studentLeaves, roomToGrow } from './sim';

const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);
const NOTHING: Result = { title: '', text: '', causes: [] };
const LEVEL = { 1: 'A2', 2: 'B1', 3: 'B2' } as const;
export const levelName = (n: 1 | 2 | 3) => LEVEL[n];
interface Handler { view(w: World, c: Card): CardView; resolve(w: World, c: Card, choice: string): Result }

/** When the player will be allowed to teach, if a date is known. */
const freeOn = (w: World) => (canTeach(w) ? w.date : w.job.endsOn ? addDays(w.job.endsOn, 1) : undefined);

function toWaiting(w: World, s: Student) { s.status = 'waiting'; s.waitingSince ??= w.date; }
function lost(w: World, s: Student, causes: Cause[], detail: string) {
  s.status = 'left';
  log(w, 'students', `${s.name} did not join`, { detail, causes });
}
const facts = (w: World, s: Student): [string, string][] => [
  ['level', LEVEL[s.level]], ['goal', s.goal], ['clock', `${s.part}s`], ['pin', districtName(s.district)], ['people', s.parent ? `${s.parent.relation}: ${s.parent.name}` : 'adult'],
  ['home', s.onlineOk ? 'online is fine' : w.real ? 'prefers a class' : 'in person only'],
];
function quoteOf(w: World, s: Student) {
  const r = s.budget / num(w, 'price.market');
  const pool = r < 0.92 ? peopleJson.tight : r < 1.22 ? peopleJson.normal : peopleJson.easy;
  return pool[s.id % pool.length];
}
const CARDS: Record<string, Handler> = {
  ...OFFICE_CARDS,
  ...JOB_CARDS,
  ...SOLO_CARDS,
  ...GROW_CARDS, ...EARLY_CARDS,
  enquiry: {
    view(w, c) {
      const s = subjectOf(w, c)!;
      const p = w.business.price;
      const choices: ChoiceView[] = canTeach(w)
        ? [
          { id: 'trial', label: 'Offer a free trial lesson', hint: 'Takes time and energy' },
          { id: 'quote', label: `Talk now about joining at ${money(p)}` },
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
        body: canTeach(w) ? '' : 'Your contract does not let you teach them yet.', facts: facts(w, s), quote: quoteOf(w, s), choices,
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
      if (id === 'quote') { openTalk(w, 'price', { sid: s.id, price: w.business.price }, src); return NOTHING; }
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
        dept: 'teaching', title: `${s.name} came for the trial`, body: `${payerOf(s)} waits for you to speak.`,
        choices: [
          { id: 'ask', label: `Talk about joining at ${money(w.business.price)}` },
          { id: 'quick', label: 'Just ask if they want to join', hint: 'Quick · Not certain' },
          { id: 'half', label: 'Offer a half-price first month', hint: `You give up ${money(w.business.price / 2)}` },
          { id: 'think', label: 'Send a short plan, then talk' },
        ],
      };
    },
    resolve(w, c, id) {
      const s = subjectOf(w, c)!;
      const good = (lessonQuality(w, -1) - 60) * 0.5;
      s.trust = clamp(s.trust + 6 + good);
      const bonus = id === 'half' ? 24 : id === 'think' ? 18 : 12;
      if (id === 'think') w.me.energy = clamp(w.me.energy - 2);
      openTalk(w, 'price', { sid: s.id, price: w.business.price, bonus, halfFirst: id === 'half' }, c.causes);
      if (id === 'quick') { const k = w.inbox[0]!; w.inbox = w.inbox.filter((x) => x !== k); return playTalk(w, k, 'decide'); }
      return NOTHING;
    },
  },

  place: {
    view(w, c) {
      const s = subjectOf(w, c)!;
      const lock = !canTeach(w) ? 'Your contract does not allow private work yet' : !isRegistered(w) ? 'Register first (Money tab)' : undefined;
      const list = placesFor(w, s), top = recommended(list);
      const choices: ChoiceView[] = list.map((p) => ({ id: p.id, label: p.label, hint: p.hint + (p.sure ? '' : ' · They may refuse'), locked: lock, ...(p === top && !lock && { best: p.why }) }));
      const none = noNewGroup(w, s.part), others = w.students.filter((x) => x.id !== s.id && x.status === 'waiting' && x.part === s.part).length;
      if (none) choices.push({ id: 'full', label: `Open a new group, ${s.part}s`, locked: none });
      choices.push({ id: 'wait', label: 'Keep them on the waiting list', hint: `${others > 0 ? `${others} ${others === 1 ? 'other waits' : 'others wait'} for ${s.part}s too` : 'You can place them later from People'}` });
      const busy = partBusy(w, s.part) ? ` Your job fills your ${s.part}s.` : '';
      return { dept: 'space', title: `Where will ${s.name} study?`, body: busy.trim(), facts: [...facts(w, s).filter(([k]) => ['level', 'clock', 'home'].includes(k)), ['coin', `${money(s.price)} a month`]], choices };
    },
    resolve(w, c, id) {
      const s = subjectOf(w, c)!;
      if (id === 'wait') return { title: 'On the waiting list', text: `${s.name} will wait for now. Each week some people give up.`, causes: [] };
      const p = placesFor(w, s).find((x) => x.id === id)!, part = p.part, place = p.place;
      const odds = placeOdds(w, s, part, place, p.at, w.groups.find((g) => g.id === p.gid));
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
      const gid = openPlace(w, id)!;
      joinGroup(w, s, gid, causes);
      const n = membersOf(w, gid).length;
      const income = membersOf(w, gid).reduce((t, x) => t + x.price, 0), at = w.groups.find((g) => g.id === gid)!.at, room = roomCostAt(w, at);
      const text = place === 'room' && siteOf(w, at).space !== 'own'
        ? `${n} in the group now. It brings in ${money(income)} a month and the room costs about ${money(room)}.`
        : w.groups.find((g) => g.id === gid)!.start ? `They pay ${money(s.price)} now, and ${money(fullPrice(s))} in class.`
        : `${n} in the group now, with no extra cost for the room.`;
      return { title: `${s.name} starts`, text, causes, tone: 'good' };
    },
  },

  late: {
    view(w, c) {
      const s = subjectOf(w, c)!, e = w.ledger.find((x) => x.id === c.ctx.eid)!;
      return {
        dept: 'money', title: `${s.name} has not paid`, body: `${money(e.amount)} was due on ${showDate(e.dueOn)}. ${payerOf(s)} has been friendly, and quiet about it.`,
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
        const rest = owe(w, 'fees', half, `${s.name}, second half`, { studentId: s.id, dueOn: addDays(w.date, 14), ...(e.span && { span: e.span }) });
        w.scheduled = w.scheduled.filter((x) => x !== sched);
        later(w, 14, 'sys:pay', { eid: rest.id });
        s.trust = clamp(s.trust + 6); remember(w, s.mind, 'You let them pay in two parts', 6);
        return { title: 'Half now', text: `They send ${money(e.amount)} within the hour and thank you for being human about it.`, causes: [] };
      }
      if (id === 'pause') {
        const r = roll(w, 0.62, [{ label: 'How much they trust you', add: (s.trust - 50) * 0.008 }, { label: 'How happy they are with lessons', add: (s.satisfaction - 60) * 0.006 }]);
        if (!r.ok) { studentLeaves(w, s, [{ label: 'You paused lessons over a late payment' }, ...r.causes], 'They took it as an insult and did not pay.'); return { title: `${s.name} is gone`, text: 'They took it as an insult. The money is gone too.', causes: r.causes, tone: 'bad' }; }
        s.status = 'paused'; s.trust = clamp(s.trust - 6); remember(w, s.mind, 'You stopped lessons over a late payment', -6); payIn(randInt(w, 1, 4));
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
        price: `“We talked about it at home,” says ${payerOf(s)}. The new price did not go down well.`,
        own: `${payerOf(s)} explains that something has changed at home and lessons no longer fit.`,
        summer: 'School is out and nobody wants to sit in a classroom. They may stop until autumn.',
        center: `${payerOf(s)} has seen the new center in the school. It costs half of what you ask.`,
        unhappy: 'They are choosing their words carefully. It is clear they have been thinking about this for a while.',
      }[String(c.ctx.why) as 'own'];
      return {
        dept: 'students', title: `${s.name} may stop`, body,
        choices: [
          { id: 'talk', label: 'Sit down and talk about it', hint: 'A real conversation' },
          { id: 'offer', label: `Offer ${money(lowPrice(s.price))} a month from now on`, hint: `${money(s.price)} today · Not certain` },
          { id: 'hurry', label: 'Say their place will go to someone else', hint: 'Not certain' },
          { id: 'bye', label: 'Let them go, and leave the door open' },
        ],
      };
    },
    resolve(w, c, id) {
      const s = subjectOf(w, c)!, why = String(c.ctx.why) as 'own' | 'summer' | 'unhappy' | 'price' | 'center';
      if (id === 'talk') { openTalk(w, 'stay', { sid: s.id, price: s.price, oldPrice: s.price, why }, c.causes); return NOTHING; }
      const trust = { label: 'How much they trust you', add: (s.trust - 50) * 0.008 };
      if (id === 'bye') {
        s.trust = clamp(s.trust + 5);
        const fall = w.real && why === 'summer'; if (chance(w, why === 'unhappy' ? 0.08 : 0.45)) later(w, fall ? Math.max(5, daysBetween(w.date, `${w.date.slice(0, 4)}-09-01`) + randInt(w, 0, 20)) : randInt(w, 50, 160), 'sys:return', { sid: s.id }, [{ label: 'You parted on good terms' }]);
        studentLeaves(w, s, c.causes, 'You wished them well.');
        return { title: 'A good goodbye', text: `You send ${s.name} a short list of what to practise next. The door is open.`, causes: c.causes };
      }
      const base = { offer: { own: 0.18, summer: 0.4, unhappy: 0.42, price: 0.6, center: 0.5 }, hurry: { own: 0.12, summer: 0.3, unhappy: 0.22, price: 0.25, center: 0.1 } }[id as 'offer'][why];
      const r = roll(w, base, [trust, { label: 'What they remember about you', add: memoryOf(w, s.mind) * 0.01 }]);
      const causes = [...c.causes, ...r.causes];
      if (r.ok) {
        if (id === 'offer') s.price = lowPrice(s.price);
        if (id === 'hurry') { s.trust = clamp(s.trust - 12); remember(w, s.mind, 'You threatened to give their place away', -9); }
        chargeFee(w, s);
        log(w, 'students', `${s.name} decided to stay`, { causes, tone: 'good' });
        return { title: `${s.name} stays`, text: { offer: 'The lower price settles it.', hurry: 'They stay, but the warmth is gone.' }[id]!, causes, tone: 'good' };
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
          { id: 'ahead', label: 'Offer 10% off to whoever pays three months now', hint: 'Not certain', locked: aheadBlock(w) },
          { id: 'bank', label: `Ask a bank for ${money(bankSum(w))}`, hint: 'Not certain', locked: bankBlock(w) },
          { id: 'sell', label: 'Sell things you own', hint: `Brings in about ${money(SELL[Math.min(w.sold, 3)]!)}` },
          { id: 'delay', label: 'Ask everyone for a little more time', hint: 'Buys you about ten days' },
        ].filter((x) => !('locked' in x) || !x.locked),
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
      if (id === 'ahead' || id === 'bank') { const r = findMoney(w, id); Object.assign(w, r.world); done(r.result.title, r.result.text, r.result.causes); return r.result; }
      if (id === 'sell') { post(w, 'event', SELL[Math.min(w.sold, 3)]!, 'Sold belongings'); w.sold++; w.me.family = clamp(w.me.family - 3); return done('You sell a few things', 'The buyer bargains hard and leaves happy.'); }
      w.me.energy = clamp(w.me.energy - 8); w.me.family = clamp(w.me.family - 3);
      return done('You ask for time', 'Most people say yes once. You sleep badly.');
    },
  },

  talk: { view: viewTalk, resolve: playTalk },

  goal: {
    view(w, c) {
      const s = subjectOf(w, c)!, o = w.results?.find((x) => x.id === c.ctx.rid), ads = canAdvertise(w);
      return {
        dept: 'students', title: `${s.name} did it`, body: `${o ? `The result: ${gotText(o)}.` : `${s.name} has done what they came for: ${s.goal}.`} How do you use this success?`,
        choices: [
          ...(films(w) ? [] : [{ id: 'story', label: ads ? 'Post their result as an advert' : 'Ask to use their result in adverts later', hint: `${ads ? `${o ? storyReach(o) : 40} new followers, free` : 'Free'} · Stronger paid adverts · They may refuse`, ...(o?.share && { locked: o.share === 'yes' ? 'They already said yes. See City, Marketing' : 'They already said no' }) }]),
          { id: 'friends', label: 'Ask for friends who need lessons', hint: 'Up to 2 new people · Not certain' },
          { id: 'next', label: 'Persuade them to take a new goal', hint: `${money(s.price)} a month if they stay · Best chance` },
          { id: 'bye', label: 'Celebrate with cake', hint: `Costs ${money(120_000)} · One new person later` },
        ],
      };
    },
    /** Whatever you use the moment for, they are also asked to stay. Only the odds differ. */
    resolve(w, c, id) {
      const s = subjectOf(w, c)!;
      // a card from an older version had no test behind it
      if (!s.aim) makeAim(w, s);
      const o = w.results?.find((x) => x.id === c.ctx.rid) ?? sit(w, s);
      const e = w.log.filter((l) => l.title === `${s.name} reached their goal`).pop(), done = [{ label: 'They got what they came for', ...(e && { logId: e.id }) }];
      const trust = { label: 'How much they trust you', add: (s.trust - 50) * 0.008 }, mem = { label: 'What they remember about you', add: memoryOf(w, s.mind) * 0.01 };
      const cause = [{ label: `${s.name} reached their goal with you`, ...(e && { logId: e.id }) }];
      let out: Result | undefined;
      if (id === 'story') { out = askShare(w, o); if (o.share === 'yes' && canAdvertise(w)) { const p = publish(w, o); out = { ...p, text: `${p.text} You can use it in paid adverts too.`, causes: out.causes }; } }
      else if (id === 'friends') {
        const r = roll(w, 0.6, [trust, mem, ...helper(w, c)]);
        if (r.ok) for (let i = 0; i < 2; i++) if (!w.real || chance(w, roomToGrow(w) * num(w, 'demand.names') / 100)) later(w, randInt(w, 3, 40), 'enquiry', { trust: 20, source: `${s.name}, who reached their goal` }, cause);
        out = { title: r.ok ? 'Two names' : 'They will think', text: r.ok ? `“My sister. And her neighbour.”${w.real ? ' Not everybody calls.' : ''}` : '“I will ask around.” Perhaps they will.', causes: r.causes, tone: r.ok ? 'good' : undefined };
      } else if (id === 'bye') {
        post(w, 'event', -120_000, 'Cake');
        remember(w, s.mind, 'You celebrated with them', 9);
        later(w, randInt(w, 60, 220), 'enquiry', { trust: 24, source: `${s.name}, who never forgot the cake` }, cause);
        out = { title: 'Candles and photos', text: 'Everyone is a little emotional.', causes: [], tone: 'good' };
      }
      const r = roll(w, { next: 0.5, bye: 0.3 }[id] ?? 0.22, [trust, mem, { label: 'How happy they are', add: (s.satisfaction - 65) * 0.01 }, ...helper(w, c)]);
      let end: string;
      if (r.ok) { nextGoal(w, s); end = `${s.name} stays on. Next: ${s.goal}.`; } else { studentLeaves(w, s, done, 'They finished happy.'); end = `${s.name} finishes here, happy.`; }
      if (!out) return { title: r.ok ? `${s.name} stays on` : 'A happy ending', text: r.ok ? `Next: ${s.goal}. ${cap(aimText(s.aim!))} by ${showDate(s.aim!.by, true)}.` : '“Maybe one day. For now, we did it.”', causes: r.causes, ...(r.ok && { tone: 'good' as const }) };
      return { ...out, text: `${out.text} ${end}`, causes: [...out.causes, ...r.causes.map((x, i) => (i ? x : { label: x.label.replace('it would work', 'they would stay') }))] };
    },
  },
  ...RESULT_CARDS,
  ...LEADER_CARDS,
  ...CHAIN_CARDS,
  ...SITE_CARDS,
  ...STUDY_CARDS, ...SUPPORT_CARDS,
  ...PRO_CARDS,
  ...QUEST_CARDS,
  ...MEETING_CARDS,

  adReport: {
    view(w, c) {
      const a = w.campaigns.find((x) => x.id === c.ctx.ad)!, ch = channel(a.channel), r = adResult(w, a), k = campaignBlock(w, ch, a.district, a.budget), big = ch.tiers.find((x) => x > a.budget), k2 = big && campaignBlock(w, ch, a.district, big);
      return {
        dept: 'market', title: `${ch.name} is over. Did it work?`, body: `${districtName(a.district)}, ${ch.days} days.`,
        stats: [['Spent', money(r.spent)], ['Asked', String(r.asked)], ['Joined', String(r.joined)], ['Came back', money(r.earned)]],
        choices: [
          { id: 'same', label: 'Run it again', hint: `Costs ${money(a.budget)} · Fewer people will ask`, ...(k && { locked: k }) },
          ...(big ? [{ id: 'more', label: 'Run it again, bigger', hint: `Costs ${money(big)} · Fewer people will ask`, ...(k2 && { locked: k2 }) }] : []),
          { id: 'stop', label: 'Leave it there' },
        ],
      };
    },
    resolve(w, c, id) {
      const a = w.campaigns.find((x) => x.id === c.ctx.ad)!, ch = channel(a.channel);
      if (id === 'stop') return NOTHING;
      startCampaign(w, a.channel, a.district, id === 'more' ? ch.tiers.find((x) => x > a.budget)! : a.budget, a.say);
      return { title: 'Running again', text: `${ch.name} in ${districtName(a.district)}, for ${ch.days} days.`, causes: [] };
    },
  },

  contactCalls: {
    view(w, c) {
      const x = w.contacts.find((k) => k.id === c.ctx.cid)!;
      return {
        dept: 'market', title: `${x.name} calls you`, body: `${CONTACTS[x.kind].role}. “We spoke a while ago. Do you still want to talk?”`,
        choices: [{ id: 'now', label: 'Meet them this week', hint: 'Takes time and energy' }, { id: 'later', label: 'Say you are busy but interested' }, { id: 'no', label: 'Say you have moved on' }],
      };
    },
    resolve(w, c, id) {
      const x = w.contacts.find((k) => k.id === c.ctx.cid)!;
      if (id === 'now') { w.me.energy = clamp(w.me.energy - 3); openTalk(w, 'contact', { cid: x.id, bonus: 12 }, c.causes); return NOTHING; }
      x.lastMet = w.date; x.stance = clamp(x.stance - (id === 'later' ? 4 : 22));
      return id === 'later' ? { title: 'Another time', text: 'They understand. People this busy usually do.', causes: [] } : { title: 'You close the door', text: '“I see. Good luck, then.”', causes: [] };
    },
  },

  classroomClosed: {
    view: (w) => ({
      dept: 'space', title: 'The school closes for summer', body: 'You have to be out by tonight. The classroom is free again in September.',
      choices: [
        { id: 'cowork', label: 'Book coworking rooms', hint: `Costs ${money(roomCostPerMonth(w, 'cowork'))} a month for each group` },
        { id: 'online', label: 'Teach online until September', hint: 'Not everyone likes it' },
        { id: 'cafe', label: 'Meet at a café', hint: `Costs ${money(roomCostPerMonth(w, 'cafe'))} a month for each group`, locked: openGroups(w).some((g) => g.place === 'room' && !g.at && membersOf(w, g.id).length > 3) ? 'A group is too big for a café table' : undefined },
      ],
    }),
    resolve(w, _c, id) {
      w.business.space = id === 'cafe' ? 'cafe' : 'cowork';
      if (id === 'online') for (const g of openGroups(w)) if (g.place === 'room' && !g.at) { g.place = 'online'; for (const s of membersOf(w, g.id)) addToFactor(s, 'Lessons moved online', s.onlineOk ? 0 : -6); }
      return { title: 'Sorted', text: id === 'online' ? 'You send the link. Two people cannot find the button.' : 'New address, same lessons. You send everyone a pin on the map.', causes: [] };
    },
  },

  rivalMove: {
    view(w, c) {
      const r = w.rivals.find((x) => x.id === c.ctx.rival)!, mine = activeStudents(w).filter((s) => s.district === r.district).length;
      return {
        dept: 'market', title: `${r.name} cuts its price`, body: `${money(r.price)} a month now, in ${districtName(r.district)}. ${mine ? `You teach ${mine} ${mine === 1 ? 'person' : 'people'} from there.` : 'You have nobody there yet.'}`,
        choices: [
          { id: 'visit', label: 'Go and meet the owner', hint: 'Takes time and energy · Not certain' },
          { id: 'match', label: `Give your ${districtName(r.district)} students 10% off`, hint: 'They keep this price', locked: mine ? undefined : 'You have no students there' },
          { id: 'proof', label: 'Show what your students achieved', hint: 'Takes time and energy', locked: canAdvertise(w) ? undefined : 'Your contract does not allow advertising' },
          { id: 'ignore', label: 'Do nothing' },
        ],
      };
    },
    resolve(w, c, id) {
      const r = w.rivals.find((x) => x.id === c.ctx.rival)!, mine = activeStudents(w).filter((s) => s.district === r.district), where = districtName(r.district);
      if (id === 'visit') {
        w.me.energy = clamp(w.me.energy - 5);
        const k = roll(w, 0.35, [{ label: 'Your reputation', add: (w.business.reputation - 50) * 0.008 }, { label: 'How much you got in their way', add: -r.heat * 0.004 }]);
        if (k.ok) { r.heat = 0; r.price = Math.round(r.price / 0.88 / 10_000) * 10_000; later(w, randInt(w, 30, 120), 'enquiry', { trust: 10, source: `${r.name}, when they were full` }, [{ label: `You made peace with ${r.name}` }]); return { title: 'Tea, then business', text: 'You agree there are enough students for two. The old price comes back.', causes: k.causes, tone: 'good' }; }
        r.heat = clamp(r.heat + 15);
        return { title: 'A short meeting', text: '“It is a free market.” They do not offer tea.', causes: k.causes };
      }
      if (id === 'match') { for (const s of mine) { s.price = Math.round(s.price * 0.9 / 10_000) * 10_000; addToFactor(s, 'You lowered their price', 4); } r.heat = clamp(r.heat + 8); return { title: 'You match them', text: `${mine.length} ${mine.length === 1 ? 'family pays' : 'families pay'} less from next month. ${r.name} will hear about it.`, causes: [] }; }
      if (id === 'proof') { w.me.energy = clamp(w.me.energy - 4); const good = mine.filter((s) => s.progress > 40).length; liftDistrict(w, r.district, 2 + good * 1.5); return { title: 'You show your work', text: good ? 'Before and after recordings. People listen to the whole thing.' : 'You have little to show from this district yet. It helps a little.', causes: [{ label: `${good} students from ${where} with clear progress` }] }; }
      for (const s of mine) if (s.mind.priority === 'price') addToFactor(s, 'A cheaper center nearby', -6);
      return { title: 'You keep going', text: 'Some people notice the new poster. Most are busy with their lives.', causes: [] };
    },
  },

  applicants: {
    view(w, c) {
      const role = c.ctx.role as 'assistant', known = !!c.ctx.tested, test = num(w, 'staff.testDay') * w.candidates.length;
      return {
        dept: 'team', title: `${w.candidates.length} people want the job`, body: known ? 'You watched each of them work for a day.' : `You are choosing ${ROLES[role].a}. You have seen a short letter from each.`,
        choices: [
          ...w.candidates.map((x) => ({ id: `hire:${x.id}`, who: x.id, label: x.name, hint: `${x.about} · ${money(x.wage)} ${per(x.role)}${known ? ` · ${x.role === 'assistant' ? 'With people' : x.role === 'teacher' || x.role === 'support' ? 'Teaching' : 'At the job'}: ${trait(x.role === 'assistant' ? x.warm : x.skill)}` : ''}` })),
          ...(known ? [] : [{ id: 'test', label: 'Pay each of them for a test day first', hint: `Costs ${money(test)}`, locked: cash(w) < test ? `You need ${money(test)}` : undefined }]),
          { id: 'none', label: 'Say no to everyone' },
        ],
      };
    },
    resolve(w, c, id) {
      if (id === 'none') { w.candidates = []; return { title: 'Not this time', text: 'Three polite messages. You can look again whenever you like.', causes: [] }; }
      if (id === 'test') {
        post(w, 'wages', -num(w, 'staff.testDay') * w.candidates.length, 'Test days');
        for (const x of w.candidates) x.seen = true;
        addCard(w, 'applicants', { ...c.ctx, tested: 1 }, c.causes); return NOTHING;
      }
      const x = w.candidates.find((k) => k.id === Number(id.slice(5)))!;
      hire(w, x, c.causes);
      return { title: `${x.name} joins you`, text: x.role !== 'teacher' ? 'They work for you from today. Next: the contract.' : 'They work for you from today. Next: the contract, then their first group.', causes: [], tone: 'good' };
    },
  },
  /** The account rep brings the whole waiting list at once. */
  queue: {
    view(w) {
      const n = w.students.filter((s) => s.status === 'waiting').length, plans = queuePlans(w);
      return { dept: 'space', title: `${n} ${n === 1 ? 'person waits' : 'people wait'} for a group`, body: 'A new group would pay, but your week is full. Do you take it?', choices: [
        ...plans.map((p) => ({ id: `q:${p.g.place}:${p.g.spot.part}`, label: `Open ${p.g.place === 'room' ? 'a room' : 'an online'} group for ${p.ids.length}, ${p.g.spot.part}s${p.g.teacher ? ` with ${w.staff.find((x) => x.id === p.g.teacher)!.name.split(' ')[0]}` : ''}`, hint: `${p.a.word} · ${p.a.lines.find((l) => l.startsWith('It would')) ?? p.a.lines[0]!}`, ...(p === plans[0] && p.a.tone === 'good' && { best: 'it pays for itself' }) })),
        { id: 'wait', label: 'Let them wait', hint: 'Some will give up. You get asked again later' }] };
    },
    resolve(w, _c, id) {
      const p = queuePlans(w).find((x) => id === `q:${x.g.place}:${x.g.spot.part}`);
      return (p && gather(w, p.g, p.ids)) || { title: 'They wait', text: 'Your account rep keeps in touch with them.', causes: [] };
    },
  },
  /** Nobody should be paid to wait: the first day decides which group a new teacher takes. */
  firstDay: {
    view(w, c) {
      const x = w.staff.find((k) => k.id === c.ctx.wid);
      if (!x) return { dept: 'team', title: 'An empty desk', body: 'They have already gone.', choices: [{ id: 'later', label: 'Carry on' }] };
      const free = openGroups(w).filter((g) => (!g.teacher || g.teacher === -1) && canTakeGroup(w, g.id, x.id));
      return { dept: 'team', title: `Which group should ${x.name.split(' ')[0]} teach?`, body: free.length ? 'They give your trial lessons too.' : 'You have no group to hand over yet. Open one in People and choose them as the teacher.', choices: [
        ...free.slice(0, 6).map((g) => ({ id: `g:${g.id}`, label: groupName(w, g), hint: `${membersOf(w, g.id).length} students` })), { id: 'later', label: 'None for now', hint: 'You choose later in People' }] };
    },
    resolve(w, c, id) {
      const x = w.staff.find((k) => k.id === c.ctx.wid); if (!x) return NOTHING;
      if (id.startsWith('g:')) { const g = w.groups.find((k) => k.id === Number(id.slice(2)))!; g.teacher = x.id; for (const s of membersOf(w, g.id)) addToFactor(s, 'A new teacher', -2); log(w, 'team', `${x.name.split(' ')[0]} took over a group`); return { title: `${x.name.split(' ')[0]} takes the group`, text: `${groupName(w, g)}.`, causes: [], tone: 'good' }; }
      return NOTHING;
    },
  },
  staffQuits: {
    view(w, c) {
      const x = w.staff.find((k) => k.id === c.ctx.wid);
      if (!x) return { dept: 'team', title: 'A quiet morning', body: 'The person who wanted to talk has already gone.', choices: [{ id: 'ok', label: 'Carry on' }] };
      const groups = openGroups(w).filter((g) => g.teacher === x.id).length, lose = mayFollow(w, x);
      return {
        ...(w.real && groups > 0 && { stats: [['Their groups', String(groups)], ['Students who may follow', lose ? `about ${lose}` : 'nobody']] as [string, string][] }),
        dept: 'team', title: `${x.name} wants to leave`, body: `“I have learned a lot here. I think it is time.”${groups && !w.real ? ` They teach ${groups} of your groups.` : ''}`,
        choices: [
          { id: 'pay', label: `Offer ${money(Math.round(x.wage * 1.15 / 5000) * 5000)} ${per(x.role)}`, hint: `${money(x.wage)} today · Not certain` },
          { id: 'talk', label: 'Ask what would make them stay', hint: 'Takes time and energy · Not certain' },
          ...(w.real && groups ? [{ id: 'hand', label: 'Ask for one month to hand over', hint: `Costs ${money(handCost(w, x))} · Fewer students follow · Not certain` }] : []),
          { id: 'bye', label: 'Thank them and say goodbye' },
        ],
      };
    },
    resolve(w, c, id) {
      const x = w.staff.find((k) => k.id === c.ctx.wid);
      if (!x) return NOTHING;
      if (id === 'hand') return handOver(w, x);
      if (id !== 'bye') {
        if (id === 'talk') w.me.energy = clamp(w.me.energy - 4);
        const under = 1 - x.wage / worth(w, x);
        const r = roll(w, id === 'pay' ? 0.6 : 0.42, [{ label: 'How loyal they are', add: (x.loyal - 55) * 0.006 }, { label: under > 0.03 ? 'Others pay more' : 'Your pay is fair', add: id === 'pay' ? 0.05 : clamp(-under, -0.25, 0.12) }]);
        if (r.ok) {
          if (id === 'pay') x.wage = Math.round(x.wage * 1.15 / 5000) * 5000;
          x.mood = clamp(x.mood + 26); log(w, 'team', `${x.name} decided to stay`, { causes: [...c.causes, ...r.causes], tone: 'good' });
          return { title: `${x.name} stays`, text: id === 'pay' ? 'A handshake, and the calendar goes back on the wall.' : 'They wanted to be asked. Nobody had.', causes: r.causes, tone: 'good' };
        }
        goodbye(w, x, `${x.name} left your team`, [...c.causes, ...r.causes]);
        return { title: `${x.name} leaves`, text: 'They had already said yes to someone else.', causes: r.causes, tone: 'bad' };
      }
      x.mood = 60; goodbye(w, x, `${x.name} left your team`, c.causes);
      return { title: 'A good goodbye', text: 'They leave their notes in order, and a box of sweets on the desk.', causes: c.causes };
    },
  },

  month: {
    view(w, c) {
      const from = String(c.ctx.from), to = String(c.ctx.to), t = totals(w, from, to);
      const joined = w.students.filter((s) => s.joinedOn && s.joinedOn >= from && s.joinedOn <= to).length;
      const left = w.log.filter((l) => l.date >= from && l.date <= to && l.title.endsWith(' left')).length;
      return {
        dept: 'money', title: `${showMonth(from)} in review`,
        body: books(w)[0] ? `${books(w)[0]!.text}.` : '',
        stats: [['Money in', money(t.income)], ['Money out', money(t.spent)], ['Difference', money(t.net)], ['Rooms and ads', money(-(t.by.room ?? 0) - (t.by.marketing ?? 0))], ...(t.by.wages ? [['Your team', money(-t.by.wages)] as [string, string]] : []), ...((t.by.supplies ?? 0) + (t.by.office ?? 0) + (t.by.debt ?? 0) < 0 ? [['Things, papers, debts', money(-(t.by.supplies ?? 0) - (t.by.office ?? 0) - (t.by.debt ?? 0))] as [string, string]] : []), ['Students now', String(activeStudents(w).length)], ['Joined / left', `${joined} / ${left}`]],
        choices: [...books(w).filter((f) => f.act).slice(0, 2).map((f) => ({ id: `do:${f.id}`, label: f.act!.label, hint: f.act!.hint })), { id: 'ok', label: 'Carry on' }],
      };
    },
    resolve(w, _c, id) { if (id === 'ok') return { title: '', text: '', causes: [] }; const r = doFinding(w, id.slice(3)); Object.assign(w, r.world); return r.result; },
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
      return { dept: 'legal', title: 'You are registered', body: `You can now take paying students${canTeach(w) ? '' : ' once your contract allows it'}. ${isSelf(w) ? 'You pay 1% of your fees.' : 'Social tax is due every month from now on, with or without students.'}${n ? ` ${n} on your waiting list: place them from People.` : ''}`, choices: [{ id: 'ok', label: 'Good' }] };
    },
    resolve: () => ({ title: '', text: '', causes: [] }),
  },
};

export const lowPrice = (p: number) => Math.round((p * 0.85) / 10_000) * 10_000;
const SELL = [1_500_000, 1_000_000, 600_000, 200_000];
const loanSize = (w: World) => Math.ceil((Math.max(0, -cash(w)) + livingNow(w)) / 500_000) * 500_000 || 500_000;

Object.assign(DECK, CARDS);
export function viewCard(w: World, c: Card): CardView {
  const def = findEvent(w, c.def);
  if (def) {
    const s = subjectOf(w, c), who = staffOf(w, c);
    return {
      dept: def.dept, title: fill(w, def.title, s, who), body: fill(w, def.body, s, who), quote: def.quote, ...(def.views && { views: def.views.flatMap((v) => { const x = (who?.role === v.role ? who : undefined) ?? w.staff.find((k) => k.role === v.role); return x ? [{ id: x.id, name: x.name.split(' ')[0]!, role: ROLES[v.role].name, text: v.text }] : []; }) }),
      ...(isMeeting(def) ? meetingView(w, c, def) : { choices: def.choices.map((x) => ({ id: x.id, label: fill(w, x.label, s, who), hint: choiceHint(w, x), locked: choiceLock(w, x) })) }),
    };
  }
  const h = CARDS[c.def];
  if (!h) throw new Error(`Unknown card: ${c.def}`);
  return h.view(w, c);
}

/** Apply one decision. Returns a new world; the old one is untouched. */
export function decide(w0: World, cardId: number, choiceId: string): { world: World; result: Result } {
  const w = clone(w0);
  const card = w.inbox.find((c) => c.id === cardId);
  if (!card) throw new Error('That card is gone');
  const view = viewCard(w, card), choice = [...view.choices, ...(view.asks ?? [])].find((c) => c.id === choiceId);
  if (!choice || choice.locked) throw new Error('That choice is not available');
  w.inbox = w.inbox.filter((c) => c !== card);
  const def = findEvent(w, card.def);
  const result = def && isMeeting(def) ? meet(w, card, def, choiceId) : def ? resolveEvent(w, card, def, choiceId) : CARDS[card.def]!.resolve(w, card, choiceId);
  return { world: w, result };
}

// ---------------- things the player can do at any time ----------------
type Act = (w: World) => void;
const act = (w0: World, f: Act): World => { const w = clone(w0); f(w); return w; };

export { noticeEnd };
export const giveNotice = (w0: World) => act(w0, (w) => {
  if (w.job.status !== 'employed') return;
  w.scheduled = w.scheduled.filter((x) => x.def !== 'newTerm');
  w.job = { ...w.job, status: 'notice', noticeGivenOn: w.date, endsOn: noticeEnd(w) };
  log(w, 'job', 'You gave notice', { detail: `Last day: ${showDate(w.job.endsOn!, true)}.`, major: true });
});
/** Self-employed is free. A sole trader pays, and may hire and rent. */
export const register = (w0: World, form: 'self' | 'sole' = 'sole') => act(w0, (w) => {
  if (w.business.registeredOn || w.business.registerDoneOn) return;
  w.business.form = form;
  if (form === 'self') { w.business.registerDoneOn = addDays(w.date, 1); log(w, 'legal', 'You signed up as self-employed', { detail: 'In the tax app. It is free.' }); return; }
  post(w, 'setup', -num(w, 'reg.fee'), 'Sole trader registration');
  w.business.registerDoneOn = addDays(w.date, Math.max(1, num(w, 'reg.days')));
  log(w, 'legal', 'You applied to register as a sole trader');
});
/** From self-employed to sole trader. Lessons go on meanwhile. */
export const upgrade = (w0: World) => act(w0, (w) => {
  if (!isSelf(w) || !w.business.registeredOn || w.business.upgradeOn || cash(w) < num(w, 'reg.fee')) return;
  post(w, 'setup', -num(w, 'reg.fee'), 'Sole trader registration');
  w.business.upgradeOn = addDays(w.date, Math.max(1, num(w, 'reg.days')));
  log(w, 'legal', 'You applied to become a sole trader');
});
export const setLeave = (w0: World, o: NonNullable<World['leave']>) => act(w0, (w) => { w.leave = { ...w.leave, ...o }; });
export const setPlan = (w0: World, plan: World['plan']) => act(w0, (w) => { w.plan = { ...plan }; });
export const setPrice = (w0: World, price: number) => act(w0, (w) => {
  if (price === w.business.price) return;
  log(w, 'market', `You changed your price to ${money(price)}`, { detail: `It was ${money(w.business.price)}. Current students keep their price.` });
  w.business.price = Math.max(0, Math.round(price));
});
export const launch = (w0: World, ch: string, district: string, budget: number, say?: 'price' | number) => act(w0, (w) => startCampaign(w, ch, district, budget, say));
export const movePlace = (w0: World, space: SpaceId, district: string) => act(w0, (w) => setPlace(w, space, district));
export const setThanks = (w0: World, n: number) => act(w0, (w) => { w.business.thanks = n; });
export { SPACES, placeBlock };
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
/** Ask one person for more money, face to face. */
export const askRaise = (w0: World, sid: number, percent: number) => act(w0, (w) => {
  const s = w.students.find((x) => x.id === sid);
  if (!s || s.status !== 'active' || w.talks.length) return;
  s.talkedOn = w.date;
  openTalk(w, 'raise', { sid, oldPrice: s.price, price: Math.round((s.price * (1 + percent / 100)) / 10_000) * 10_000 });
});
/** A friendly chat with no agenda. Costs a little energy, builds trust and may reveal what they care about. */
export function checkIn(w0: World, sid: number): { world: World; result: Result } {
  const w = clone(w0), s = w.students.find((x) => x.id === sid)!;
  s.talkedOn = w.date; w.me.energy = clamp(w.me.energy - 1.5); s.trust = clamp(s.trust + 4);
  addToFactor(s, 'You check in with them', 1.5);
  const opens = !s.mind.guarded || s.trust >= 60;
  if (opens) s.mind.known = true;
  const worry = factorCauses(s, -1, 1)[0];
  return { world: w, result: { title: `You catch up with ${payerOf(s)}`, text: `${opens ? LEARNED[s.mind.priority].line : GUARDED}${worry && s.trust >= 50 ? ` One thing bothers them: ${worry.label[0]!.toLowerCase() + worry.label.slice(1)}.` : ''}`, causes: [] } };
}
export const canCheckIn = (w: World, s: Student) => !s.talkedOn || daysBetween(s.talkedOn, w.date) >= 30;
/** Tell a whole group about a new price. Quick, and riskier than talking to each person. */
export const raiseGroup = (w0: World, gid: number, percent: number) => act(w0, (w) => {
  const list = membersOf(w, gid).filter((s) => s.status === 'active');
  const e = log(w, 'money', `You announced a ${percent}% price rise to a group`, { major: true });
  for (const s of list) {
    const price = Math.round((s.price * (1 + percent / 100)) / 10_000) * 10_000;
    s.talkedOn = w.date;
    const gap = clamp((s.budget - price) / num(w, 'price.market'), -0.5, 0.3);
    const r = roll(w, 0.55, [{ label: gap < 0 ? 'More than they can easily pay' : 'They can afford it', add: gap }, { label: 'How they feel about the lessons', add: (s.satisfaction - 62) * 0.012 }, { label: 'How much they trust you', add: (s.trust - 50) * 0.006 }]);
    s.price = price; addToFactor(s, 'A price rise by message', -4); remember(w, s.mind, 'You raised the price by message', -4);
    const why = [{ label: 'The price rise', logId: e.id }, ...r.causes]; if (!r.ok && !delegate(w, 'leaving', { sid: s.id, why: 'price' }, why)) addCard(w, 'leaving', { sid: s.id, why: 'price' }, why);
  }
});
export const meetContact = (w0: World, cid: number) => act(w0, (w) => {
  const c = w.contacts.find((x) => x.id === cid);
  if (!c || meetingBlock(w, c) || w.talks.length) return;
  w.me.energy = clamp(w.me.energy - 3);
  openTalk(w, 'contact', { cid });
});
export { meetingBlock };

export const moveGroup = (w0: World, gid: number, place: 'room' | 'online', at?: number) => act(w0, (w) => {
  const g = w.groups.find((x) => x.id === gid);
  if (!g || g.closedOn || (g.place === place && g.at === at) || (place === 'room' && roomBusy(w, { ...g, slot: g.slot ?? 0 }, at, g.id))) return;
  setGroupPlace(w, g, place, 'You', at);
});
export const closeGroup = (w0: World, gid: number) => act(w0, (w) => {
  for (const s of membersOf(w, gid)) {
    // what they paid for and did not get goes back
    const ahead = s.nextFeeOn ? Math.floor(daysBetween(w.date, s.nextFeeOn) / 30) : 0;
    const paid = w.ledger.filter((e) => e.studentId === s.id).at(-1)?.paidOn;
    if (!settle(w, s, 1, true) && ahead > 0 && (paid || s.earned)) post(w, 'fees', -ahead * s.price, `Refund to ${s.name}`);
    addToFactor(s, 'You closed their group', -15); studentLeaves(w, s, [{ label: 'You closed the group' }], 'Their group was closed.'); }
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
