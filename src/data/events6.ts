import type { EventDef, Fx, Outcome } from './events';
const K = 1000;
const cash = (amount: number, note: string): Fx => ({ op: 'cash', amount: amount * K, note });
const me = (key: 'energy' | 'family' | 'skill', by: number): Fx => ({ op: 'me', key, by });
const biz = (key: 'reputation' | 'audience' | 'curriculum', by: number): Fx => ({ op: 'business', key, by });
const all = (satisfaction: number, factor: string): Fx => ({ op: 'everyone', satisfaction, factor });
const out = (text: string, ...fx: Fx[]): Outcome => ({ text, fx });
const win = (text: string, ...fx: Fx[]): Outcome => ({ text, fx, tone: 'good' });
const bad = (text: string, ...fx: Fx[]): Outcome => ({ text, fx, tone: 'bad' });

/** Papers, money and things you teach with. Every amount and chance is a GUESS, and every person is invented. */
export const OFFICE_EVENTS: EventDef[] = [
  {
    id: 'no_receipt', dept: 'legal', title: '“Can we do it without a receipt?”', weight: 13, cooldown: 260, subject: 'any', when: [['receipts', '>=', 1], ['students', '>=', 2]], why: 'Every payment goes through your code.',
    body: '{payer} offers cash, six months at once, if you forget the receipt and take a little off.',
    choices: [
      { id: 'no', label: 'Say every payment gets one', ok: out('{payer} shrugs and pays as usual. Next month they ask you for a copy.', { op: 'subject', trust: 3, factor: 'You keep proper papers' }) },
      { id: 'once', label: 'Do it this once', ok: out('An envelope. By Friday two other parents have heard about it.', cash(900, 'Cash without a receipt'), { op: 'law', inspect: 0.35 }) },
      { id: 'disc', label: 'Offer the discount, with a receipt', ok: out('It was never about the receipt.', cash(-250, 'A discount'), { op: 'subject', satisfaction: 5, trust: 3, factor: 'You met them halfway' }) },
    ],
  },
  {
    id: 'fake_inspector', dept: 'legal', title: 'A call from the tax office', weight: 12, once: true, when: [['registered', '>=', 1]], why: 'Your number is on your adverts.',
    body: 'A serious voice, office noise behind it. You owe a fine. It can be closed today, by card, before it gets worse.',
    choices: [
      { id: 'pay', label: 'Pay it and be done', ok: bad('The number stops existing about a minute later.', cash(-1400, 'A fine that was not a fine'), me('energy', -6)) },
      { id: 'name', label: 'Ask for a name and call the office back', ok: win('The real office has never heard of him. They have heard of the voice.', me('energy', -1), biz('reputation', 1)) },
      { id: 'hang', label: 'Hang up', ok: out('It bothers you until bedtime.', me('energy', -3)) },
    ],
  },
  {
    id: 'portal_down', dept: 'legal', title: 'The tax site is down', weight: 11, cooldown: 330, when: [['registered', '>=', 1]], why: 'Everyone sends the report on the last day.',
    body: 'It is the fourteenth, close to midnight. The page has been loading since nine.',
    choices: [
      { id: 'stay', label: 'Stay up until it works', ok: out('It works at 3:20. You teach at eight.', me('energy', -9)) },
      { id: 'queue', label: 'Go to the office in the morning', ok: out('Forty people with the same idea. The line is good company.', me('energy', -3), { op: 'off', days: 1 }) },
      { id: 'pay', label: 'Ask your cousin who “knows how”', chance: { base: 0.6, mods: [] }, ok: win('He does know how. It takes him four minutes.', me('family', 1)), fail: bad('He sent the wrong month. The fine is small and annoying.', cash(-440, 'Fine for a wrong report')) },
    ],
  },
  {
    id: 'book_rep', dept: 'space', title: 'A man with a trolley of books', weight: 11, cooldown: 300, when: [['students', '>=', 3]], why: 'Publishers visit tutors too.',
    body: 'New edition, listening tests, a teacher’s book the size of a brick. There is a price for you, today.',
    choices: [
      { id: 'buy', label: 'Take the teacher’s book', ok: out('Half of it is excellent. You will never open the other half.', cash(-480, 'A teacher’s book'), biz('curriculum', 6)) },
      { id: 'pilot', label: 'Offer to test it with your students for free', chance: { base: 0.45, mods: [{ metric: 'reputation', per: 0.008, from: 50, label: 'Your reputation' }] }, ok: win('They like the idea. Your name will be on page two.', biz('curriculum', 7), biz('reputation', 2), me('energy', -3)), fail: out('He has a form for that. The form goes nowhere.') },
      { id: 'no', label: 'Give him tea and nothing else', ok: out('He tells you which centers ordered. That is worth the tea.', { op: 'standing', by: 1 }) },
    ],
  },
  {
    id: 'copied_seen', dept: 'legal', title: 'A parent knows your books are copies', weight: 16, once: true, subject: 'pupil', when: [['copied', '>=', 1]], why: 'The pages are grey, and unit 4 is upside down.',
    body: '{payer} works in printing. It took one look.',
    choices: [
      { id: 'new', label: 'Order originals this week', ok: out('They cost what they cost. {student} smells the new pages.', cash(-2400, 'Original books'), { op: 'subject', trust: 8, satisfaction: 4, factor: 'You bought real books' }) },
      { id: 'joke', label: 'Say that everybody does it', ok: bad('“That is what I tell my clients about invoices.” Nobody laughs.', { op: 'subject', trust: -9, factor: 'Copied books' }, { op: 'law', inspect: 0.25 }) },
      { id: 'own', label: 'Say you are writing your own', ok: out('Now you have to.', { op: 'commit', label: 'Writing your own book', hours: 3, days: 60, weeklyPay: 0 }, biz('curriculum', 9)) },
    ],
  },
  {
    id: 'price_jump', dept: 'money', title: 'Everything in the shop costs more', weight: 10, cooldown: 340, when: [['students', '>=', 2]], why: 'Prices move in spring and in autumn.',
    body: 'Paper, markers, ink. The seller blames the road, the season and the dollar, in that order.',
    choices: [
      { id: 'stock', label: 'Buy enough for half a year', ok: out('Your hall is a warehouse. Nobody at home is pleased.', cash(-700, 'Paper and ink'), me('family', -4)) },
      { id: 'screen', label: 'Send everything by phone instead', ok: out('Cheaper. In class, they are all on their phones now, and not for that.', all(-2, 'Phones in every lesson')) },
      { id: 'pay', label: 'Buy what you need today', ok: out('You check the price of ink like other people check the weather.', cash(-260, 'Paper and ink')) },
    ],
  },
  {
    id: 'lend_kit', dept: 'space', title: 'A colleague wants to borrow your things', weight: 10, cooldown: 300, when: [['students', '>=', 1]], why: 'Tutors know who owns what.',
    body: 'Only for the weekend. There is a demo lesson, and their own machine “made a noise”.',
    choices: [
      { id: 'yes', label: 'Lend them everything', chance: { base: 0.7, mods: [] }, ok: win('It comes back on Monday, cleaned, with two chocolate bars.', { op: 'contact', kind: 'tutor', stance: 8 }, biz('reputation', 1)), fail: bad('It comes back on Thursday, and it makes a noise.', cash(-600, 'Repair')) },
      { id: 'come', label: 'Go with it and help', ok: out('You watch another person teach for the first time in years.', me('skill', 1.5), me('family', -4)) },
      { id: 'no', label: 'Say you need it yourself', ok: out('Which is true. They remember it anyway.', { op: 'contact', kind: 'tutor', stance: -6 }) },
    ],
  },
  {
    id: 'debt_uncle', dept: 'money', title: 'Your uncle has heard about the debt', weight: 14, cooldown: 280, when: [['debts', '>=', 1]], why: 'Families do not have secrets, only delays.',
    body: 'He sits down, turns his phone over, and asks how much. He has a friend who needs English for his drivers.',
    choices: [
      { id: 'take', label: 'Teach the drivers on Sundays', ok: out('Twelve men who have never been so afraid of the past tense.', { op: 'commit', label: 'Teaching drivers', hours: 4, days: 75, weeklyPay: 420 * K }, me('family', 3)) },
      { id: 'money', label: 'Ask him for money instead', ok: out('He counts it out slowly, so that you can both see it.', { op: 'loan', amount: 3000 * K }, me('family', -9)) },
      { id: 'fine', label: 'Say that it is under control', ok: out('He nods the way he nods at football.', me('energy', -2)) },
    ],
  },
  {
    id: 'grant', dept: 'money', title: 'A program for young businesses', weight: 9, once: true, when: [['registered', '>=', 1], ['students', '>=', 4]], why: 'A former student works there and thought of you.',
    body: 'Forty pages, nine stamps, and a presentation in front of people who have seen many presentations.',
    choices: [
      { id: 'go', label: 'Spend two weeks on it', chance: { base: 0.3, mods: [{ metric: 'reputation', per: 0.008, from: 50, label: 'Your reputation' }, { metric: 'receipts', per: 0.2, from: 0, label: 'Income they can check' }] }, ok: win('They ask one hard question, and you have lived the answer.', cash(9000, 'Program for young businesses'), me('energy', -10), biz('reputation', 3)), fail: out('A certificate for taking part. It is quite a nice certificate.', me('energy', -10), biz('reputation', 1)) },
      { id: 'pay', label: 'Pay someone who writes these', chance: { base: 0.3, mods: [] }, ok: win('Page after page about a school you barely recognise. It wins.', cash(9000, 'Program for young businesses'), cash(-1500, 'Somebody who writes applications')), fail: bad('Page after page about a school that is not yours. They notice.', cash(-1500, 'Somebody who writes applications'), biz('reputation', -2)) },
      { id: 'no', label: 'Teach instead', ok: out('You keep the folder. It makes a good bookend.') },
    ],
  },
];
