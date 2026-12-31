import type { EventDef, Fx, Outcome } from './events';
import type { Knob } from '../engine/types';
const share = (percent: number, note: string): Fx => ({ op: 'share', percent, note });
const twist = (knob: Knob, times: number, days: number, label: string): Fx => ({ op: 'twist', knob, times, days, label });
const crew = (mood: number): Fx => ({ op: 'crew', mood });
const me = (key: 'energy' | 'family', by: number): Fx => ({ op: 'me', key, by });
const biz = (key: 'reputation' | 'audience' | 'curriculum', by: number): Fx => ({ op: 'business', key, by });
const later = (event: string, min: number, max: number): Fx => ({ op: 'later', event, min, max });
const out = (text: string, ...fx: Fx[]): Outcome => ({ text, fx });
const win = (text: string, ...fx: Fx[]): Outcome => ({ text, fx, tone: 'good' });
const bad = (text: string, ...fx: Fx[]): Outcome => ({ text, fx, tone: 'bad' });
const rep = [{ metric: 'reputation' as const, per: 0.004, from: 60, label: 'Your name' }];

/** Serious problems and chances for a strong business. Sizes follow your income, so they matter at any size. All of it is invented, and every number is a GUESS. */
export const BIG_EVENTS: EventDef[] = [
  { id: 'big_pay', dept: 'money', big: true, title: 'Your teachers wrote one letter', weight: 12, cooldown: 700, when: [['teachers', '>=', 4]], why: 'You have a big team, and they talk.',
    body: 'All of them signed it, and all of them want more.', choices: [
      { id: 'yes', label: 'Raise everybody’s pay', ok: out('The mood changes in a day. So does the pay list.', twist('wages', 1.12, 365, 'Higher pay'), crew(14)) },
      { id: 'bonus', label: 'Pay one bonus and talk again', ok: out('It buys you a winter.', share(-22, 'Bonus for the whole team'), crew(6), later('big_pay_again', 200, 320)) },
      { id: 'no', label: 'Explain why you cannot', chance: { base: 0.4, mods: rep }, ok: win('They listen. Some even nod.', crew(-3)), fail: bad('Nobody shouts. They only look at job adverts.', crew(-18), twist('leave', 1.15, 120, 'Tired teachers')) }] },
  { id: 'big_pay_again', dept: 'money', big: true, followUp: true, title: 'The letter is back', weight: 0, why: 'You promised to talk again.',
    body: 'The same paper, with three new names.', choices: [
      { id: 'yes', label: 'Raise the pay now', ok: out('You kept your word, late.', twist('wages', 1.1, 365, 'Higher pay'), crew(10)) },
      { id: 'no', label: 'Not this year', ok: bad('They remember the word “promise”.', crew(-20)) }] },
  { id: 'big_price', dept: 'market', big: true, title: 'Half your price, across the road', weight: 14, cooldown: 600, when: [['stage', '>=', 4]], why: 'A full school attracts company.',
    body: 'A chain sells the same hours for half the money.', choices: [
      { id: 'match', label: 'Give everyone two cheap months', ok: out('Nobody leaves. Nobody pays much either.', share(-55, 'Two cheap months'), twist('leave', 0.85, 150, 'People stay')) },
      { id: 'better', label: 'Spend on better lessons', chance: { base: 0.55, mods: rep }, ok: win('Parents compare, and choose you.', share(-25, 'Better lessons'), biz('curriculum', 8), biz('reputation', 3)), fail: bad('Parents compare prices, not lessons.', share(-25, 'Better lessons'), biz('curriculum', 8), twist('leave', 1.3, 120, 'A cheap chain nearby')) },
      { id: 'wait', label: 'Do nothing', ok: bad('It is a long spring.', twist('leave', 1.35, 150, 'A cheap chain nearby'), twist('demand', 0.8, 150, 'A cheap chain nearby')) }] },
  { id: 'big_investor', dept: 'money', big: true, title: 'A man with a bank behind him', weight: 11, cooldown: 1200, when: [['stage', '>=', 4]], why: 'Your numbers are worth reading now.',
    body: 'He offers a lot of money for a say in everything.', choices: [
      { id: 'take', label: 'Take the money', ok: out('The money is real. So are his weekly calls.', share(140, 'Money from an investor'), later('big_investor_wants', 150, 300)) },
      { id: 'small', label: 'Offer him a small part', chance: { base: 0.4, mods: rep }, ok: win('He laughs, then signs.', share(60, 'Money from an investor')), fail: out('He does not do small.') },
      { id: 'no', label: 'Thank him and keep control', ok: out('You sleep well that night.', me('energy', 4)) }] },
  { id: 'big_investor_wants', dept: 'money', big: true, followUp: true, title: 'The investor wants results', weight: 0, why: 'You took his money.',
    body: 'He wants cheaper teachers and bigger groups.', choices: [
      { id: 'do', label: 'Do it his way', ok: out('The month looks better. The rooms sound worse.', share(30, 'Lower costs'), crew(-14), { op: 'everyone', satisfaction: -5, factor: 'Crowded lessons' }) },
      { id: 'buy', label: 'Buy him out', ok: out('It costs more than he gave. It is yours again.', share(-170, 'Buying out the investor'), me('energy', 6)) },
      { id: 'talk', label: 'Show him your results', chance: { base: 0.5, mods: rep }, ok: win('He reads every page and goes quiet.'), fail: bad('He sends his own accountant to sit with you.', me('energy', -10), crew(-6)) }] },
  { id: 'big_building', dept: 'space', big: true, title: 'Your building has a new owner', weight: 13, cooldown: 800, when: [['ownRoom', '>=', 1], ['stage', '>=', 3]], why: 'Good buildings get sold.',
    body: 'He is polite, and he wants much more rent.', choices: [
      { id: 'pay', label: 'Pay the new rent', ok: out('Everything stays the same, only dearer.', twist('rent', 1.35, 540, 'A new owner')) },
      { id: 'year', label: 'Pay a year ahead for a discount', ok: out('He likes cash more than arguments.', share(-45, 'Rent paid ahead'), twist('rent', 1.08, 540, 'A new owner')) },
      { id: 'fight', label: 'Hold him to the old contract', chance: { base: 0.45, mods: [] }, ok: win('The contract was better than you remembered.', biz('reputation', 1)), fail: bad('The heating starts to have “problems”.', twist('rent', 1.35, 540, 'A new owner'), { op: 'everyone', satisfaction: -4, factor: 'Cold rooms' }) }] },
  { id: 'big_exam', dept: 'teaching', big: true, title: 'The exam changes in spring', weight: 13, cooldown: 900, when: [['stage', '>=', 3]], why: 'Exams change, and schools must follow.',
    body: 'New tasks, new timing, and your books are old.', choices: [
      { id: 'all', label: 'Retrain every teacher now', ok: out('You are ready before anybody else.', share(-32, 'Training for the new exam'), biz('curriculum', 9), twist('demand', 1.12, 150, 'Ready for the new exam')) },
      { id: 'few', label: 'Train a few, and share notes', chance: { base: 0.5, mods: [] }, ok: win('The notes are better than the course.', share(-10, 'Training for the new exam'), biz('curriculum', 4)), fail: bad('Two teachers, two versions of the exam.', share(-10, 'Training for the new exam'), { op: 'everyone', satisfaction: -4, factor: 'Unclear about the exam' }) },
      { id: 'wait', label: 'Wait for the final rules', ok: bad('The rules come in May. The exam comes in June.', twist('demand', 0.8, 180, 'Not ready for the new exam'), biz('curriculum', -5)) }] },
  { id: 'big_free', dept: 'market', big: true, title: 'Free English in every school', weight: 10, cooldown: 1100, when: [['stage', '>=', 4]], why: 'English is a popular promise.',
    body: 'Schools open free evening classes this autumn.', choices: [
      { id: 'top', label: 'Move up: serious exam groups only', ok: out('Fewer people ask. They ask better questions.', share(-20, 'New exam courses'), twist('demand', 0.88, 270, 'Free classes in schools'), biz('reputation', 3)) },
      { id: 'join', label: 'Offer to train the school teachers', chance: { base: 0.5, mods: rep }, ok: win('They come to you first, and tell the parents.', twist('demand', 1.1, 270, 'Schools know you'), me('energy', -6)), fail: bad('They thank you and use your notes.', twist('demand', 0.75, 200, 'Free classes in schools')) },
      { id: 'wait', label: 'Wait until they get tired', ok: out('They do get tired, by March.', twist('demand', 0.68, 180, 'Free classes in schools')) }] },
  { id: 'big_water', dept: 'space', big: true, title: 'One night of rain', weight: 11, cooldown: 900, when: [['ownRoom', '>=', 1], ['stage', '>=', 3]], why: 'Old roofs and spring storms.',
    body: 'The roof gave up over your main classroom.', choices: [
      { id: 'fast', label: 'Repair it this week, at any price', ok: out('Lessons start again on Monday.', share(-42, 'Emergency repair')) },
      { id: 'slow', label: 'Teach online until it is dry', ok: out('It dries slowly. So do the parents.', share(-15, 'A slow repair'), twist('leave', 1.3, 90, 'Weeks without a room')) },
      { id: 'team', label: 'Ask everyone to help', chance: { base: 0.5, mods: [] }, ok: win('Thirty people, two pumps and a cake.', share(-12, 'Pumps and paint'), crew(8), biz('reputation', 2)), fail: bad('Thirty tired people and a wet room.', share(-35, 'The repair after all'), crew(-8)) }] },
  { id: 'big_frozen', dept: 'money', big: true, title: 'The bank froze your account', weight: 10, cooldown: 1000, when: [['stage', '>=', 4], ['registered', '>=', 1]], why: 'Large sums make machines nervous.',
    body: 'A computer did not like your last hundred payments.', choices: [
      { id: 'wait', label: 'Send every paper and wait', ok: out('They will look at it. Soon, they say.', share(-60, 'Money held by the bank'), later('big_frozen_back', 30, 75)) },
      { id: 'lawyer', label: 'Send a good lawyer today', ok: out('Three days, and a serious bill.', share(-18, 'A good lawyer')) },
      { id: 'go', label: 'Go there and sit until it opens', chance: { base: 0.4, mods: [] }, ok: win('A woman named Dilbar fixes it before lunch.', me('energy', -6)), fail: bad('You learn the names of all the guards.', me('energy', -8), share(-60, 'Money held by the bank'), later('big_frozen_back', 40, 90)) }] },
  { id: 'big_frozen_back', dept: 'money', big: true, followUp: true, title: 'The bank says sorry', weight: 0, why: 'They have read your papers.',
    body: 'Your money is back, and they want to talk.', choices: [
      { id: 'stay', label: 'Stay with this bank', ok: win('They give you your own number to call.', share(60, 'Money back from the bank')) },
      { id: 'move', label: 'Take it and move to another bank', ok: out('A morning of forms. A quiet afternoon.', share(58, 'Money back from the bank'), me('energy', -2)) }] },
  { id: 'big_factory', dept: 'market', big: true, title: 'Four hundred engineers', weight: 11, cooldown: 800, when: [['stage', '>=', 4], ['teachers', '>=', 3]], why: 'You are big enough to be asked.',
    body: 'A factory wants all of them taught before summer.', choices: [
      { id: 'all', label: 'Take all of them', ok: out('The money is huge. Your own groups feel it.', share(85, 'The factory course'), crew(-15), twist('leave', 1.3, 150, 'Teachers are at the factory')) },
      { id: 'part', label: 'Take one hundred', ok: out('A fair deal, and tired Fridays.', share(28, 'The factory course'), crew(-4)) },
      { id: 'no', label: 'Say your students come first', ok: out('The story reaches the parents.', biz('reputation', 2)) }] },
  { id: 'big_robot', dept: 'market', big: true, title: 'A phone that teaches everyone', weight: 11, cooldown: 900, when: [['stage', '>=', 4]], why: 'New apps come every year.',
    body: 'It costs less than one lesson, and it never gets tired.', choices: [
      { id: 'own', label: 'Build your own app', chance: { base: 0.4, mods: [] }, ok: win('Students use it between lessons, and stay longer.', share(-65, 'Your own app'), twist('leave', 0.75, 500, 'Your own app'), biz('audience', 60)), fail: bad('It works on one phone, the programmer’s.', share(-65, 'An app nobody uses')) },
      { id: 'use', label: 'Use theirs in your lessons', ok: out('Cheaper than fighting it.', share(-12, 'App licences'), biz('curriculum', 4), twist('demand', 0.94, 200, 'Learning apps')) },
      { id: 'no', label: 'Teach what a phone cannot', ok: out('Some leave. The ones who stay talk more.', twist('demand', 0.82, 270, 'Learning apps'), biz('reputation', 2)) }] },
  { id: 'big_name', dept: 'market', big: true, title: 'Samarkand wants your name', weight: 10, cooldown: 1200, when: [['stage', '>=', 5]], why: 'People in other cities have heard of you.',
    body: 'A stranger wants to open a school under your name.', choices: [
      { id: 'sell', label: 'Sell him the name', ok: out('Easy money. You will never see his lessons.', share(65, 'Money for your name'), later('big_name_after', 180, 400)) },
      { id: 'train', label: 'Agree, but train his teachers', ok: out('Four trips, and a school you can stand behind.', share(20, 'Money for your name'), me('energy', -8), me('family', -6), biz('reputation', 4)) },
      { id: 'no', label: 'Keep your name at home', ok: out('He opens anyway, under his own.') }] },
  { id: 'big_name_after', dept: 'market', big: true, followUp: true, title: 'News from Samarkand', weight: 0, why: 'You sold your name to a stranger.',
    body: 'Parents there are angry, and the sign has your name.', choices: [
      { id: 'fix', label: 'Pay them back yourself', ok: win('It costs a lot, and people remember it.', share(-45, 'Paying back families in Samarkand'), biz('reputation', 4)) },
      { id: 'say', label: 'Say it is not your school', ok: bad('The sign says something else.', biz('reputation', -8), twist('demand', 0.85, 150, 'A bad story')) }] },
  { id: 'big_thief', dept: 'money', big: true, title: 'The numbers do not add up', weight: 11, cooldown: 1100, when: [['staff', '>=', 8]], why: 'More hands touch the money now.',
    body: 'Somebody on your team has been taking a little every week.', choices: [
      { id: 'quiet', label: 'Find out quietly', chance: { base: 0.55, mods: [] }, ok: win('One talk, one apology, most of the money.', share(-8, 'Missing money'), crew(-2)), fail: bad('Now everybody knows, and it is still going on.', share(-30, 'Missing money'), crew(-10)) },
      { id: 'check', label: 'Pay for a full check', ok: out('Expensive, and very clear.', share(-24, 'A full check of the books'), crew(-4)) },
      { id: 'forget', label: 'Ask everyone to be honest', ok: bad('Everyone agrees. The money keeps leaving.', share(-38, 'Missing money')) }] },
];
