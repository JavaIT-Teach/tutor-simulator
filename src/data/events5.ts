import type { EventDef, Fx, Outcome } from './events';
const K = 1000;
const cash = (amount: number, note: string): Fx => ({ op: 'cash', amount: amount * K, note });
const me = (key: 'energy' | 'family' | 'skill', by: number): Fx => ({ op: 'me', key, by });
const team = (mood: number, o: { skill?: number; off?: number; leaves?: boolean } = {}): Fx => ({ op: 'staff', mood, ...o });
const all = (satisfaction: number, factor: string): Fx => ({ op: 'everyone', satisfaction, factor });
const out = (text: string, ...fx: Fx[]): Outcome => ({ text, fx });
const win = (text: string, ...fx: Fx[]): Outcome => ({ text, fx, tone: 'good' });
const bad = (text: string, ...fx: Fx[]): Outcome => ({ text, fx, tone: 'bad' });

/** People who work for you. Every amount and chance is a GUESS, and every person is invented. */
export const TEAM_EVENTS: EventDef[] = [
  {
    id: 'team_sick', dept: 'team', staff: 'any', title: '{staff} has a fever', weight: 13, cooldown: 110, body: 'The message arrives at 6:40, full of apologies and typing mistakes.', why: 'Something is going around.',
    choices: [
      { id: 'rest', label: 'Tell them to stay in bed all week', ok: out('They send you a photo of the soup. The week is longer for you.', team(9, { off: 6 }), me('energy', -3)) },
      { id: 'short', label: 'Ask them to be back in two days', ok: out('They come back on the third day, pale and polite.', team(-5, { off: 2 })) },
      { id: 'home', label: 'Ask if they can work from home', ok: out('They try. You can hear it in every message.', team(-9)) },
    ],
  },
  {
    id: 'team_idea', dept: 'team', staff: 'any', title: '{staff} has an idea', weight: 12, cooldown: 200, body: 'They noticed something you never did. Parents always write on Sunday evening, and nobody ever answers until Monday.', why: 'They see your practice from the other side.',
    choices: [
      { id: 'try', label: 'Let them try it their way for a month', ok: win('Answers go out on Sunday evenings. People notice, and your own Sundays get shorter.', team(10), me('energy', -3), me('family', -3), { op: 'business', key: 'reputation', by: 2 }) },
      { id: 'pay', label: 'Pay them extra for the idea', ok: out('It is a small amount. They talk about it for weeks.', cash(-300, 'Bonus for an idea'), team(14)) },
      { id: 'no', label: 'Say you like things as they are', ok: out('“Of course.” They do not bring you the next one.', team(-8)) },
    ],
  },
  {
    id: 'team_steal', dept: 'team', staff: 'teacher', title: '{staff} teaches on the side', weight: 11, once: true, body: 'Two of your students now have “extra lessons” with {staff}, paid in cash.', when: [['students', '>=', 5]], why: 'Your teacher knows your students better than you do.',
    choices: [
      { id: 'ask', label: 'Ask them about it, calmly', chance: { base: 0.6, mods: [] }, ok: win('Rent went up at home. They stop, and you both feel lighter.', team(8)), fail: bad('“What I do after six is mine.” They are gone by Friday.', team(0, { leaves: true })) },
      { id: 'share', label: 'Make it official and split the money', ok: out('You add a line to the price list. It turns out people wanted this.', cash(500, 'Extra lessons, your share'), team(12)) },
      { id: 'fire', label: 'End it today', ok: out('An empty desk, and questions from parents.', team(0, { leaves: true }), all(-3, 'A teacher who suddenly left')) },
      { id: 'quiet', label: 'Say nothing and watch', ok: out('You watch. So do the other parents.', { op: 'business', key: 'reputation', by: -2 }) },
    ],
  },
  {
    id: 'team_rival', dept: 'team', staff: 'any', title: 'Someone else wants {staff}', weight: 11, cooldown: 300, body: 'A big center offered them more money and a desk by the window. They tell you before they answer.', why: 'Good people get noticed.',
    choices: [
      { id: 'bonus', label: 'Pay a bonus today', ok: out('They close the other chat in front of you.', cash(-900, 'Bonus to stay'), team(14)) },
      { id: 'grow', label: 'Offer to pay for a course instead', ok: win('They choose one on the spot. They had it open already.', cash(-600, 'Course for your team'), team(12, { skill: 5 })) },
      { id: 'free', label: 'Tell them to choose what is best for them', chance: { base: 0.55, mods: [] }, ok: win('They stay. “Nobody there asked me what I want.”', team(12)), fail: out('They thank you, and they mean it. They start there on Monday.', team(0, { leaves: true })) },
    ],
  },
  {
    id: 'team_mistake', dept: 'team', staff: 'assistant', title: '{staff} sent it to everyone', weight: 11, cooldown: 260, body: 'A list with who pays how much went to the parents’ group. It was there for four minutes.', when: [['students', '>=', 4]], why: 'One wrong tap.',
    choices: [
      { id: 'own', label: 'Write to everyone and take the blame', ok: out('Most people shrug. {staff} brings you coffee for a week.', team(13), me('energy', -3), all(-1, 'A price list in the wrong chat')) },
      { id: 'team', label: 'Ask {staff} to say sorry to each parent', ok: out('Eleven phone calls. The last three are almost funny.', team(-6)) },
      { id: 'hide', label: 'Delete it and hope', chance: { base: 0.5, mods: [] }, ok: out('Nobody says a word.'), fail: bad('Somebody took a screenshot. Now everyone compares prices.', all(-5, 'Different prices for the same lessons')) },
    ],
  },
  {
    id: 'team_parent', dept: 'team', staff: 'teacher', title: 'A parent does not want {staff}', weight: 12, cooldown: 220, subject: 'pupil', body: '{payer} is polite about it. “We came for you, not for somebody else.”', why: 'You no longer teach every group yourself.',
    choices: [
      { id: 'invite', label: 'Invite {payer} to watch a lesson', chance: { base: 0.65, mods: [] }, ok: win('Halfway through, {payer} puts the phone away and starts taking notes.', { op: 'subject', satisfaction: 7, trust: 8, factor: 'They watched a lesson' }, team(6)), fail: out('It was a slow Tuesday. {payer} leaves early.', { op: 'subject', satisfaction: -4, factor: 'They watched a weak lesson' }) },
      { id: 'visit', label: 'Promise to visit the group once a month', ok: out('One more thing in your week. It settles things.', { op: 'commit', label: 'Visiting a group', hours: 1, days: 90, weeklyPay: 0 }, { op: 'subject', satisfaction: 4, trust: 4, factor: 'You visit their group' }) },
      { id: 'trust', label: 'Say that {staff} is as good as you', ok: out('“We will see.” {staff} hears about it and stands a little taller.', team(7), { op: 'subject', satisfaction: -2, factor: 'They wanted you as a teacher' }) },
    ],
  },
  {
    id: 'team_birthday', dept: 'team', staff: 'any', title: 'It is {staff}’s birthday', weight: 9, cooldown: 330, body: 'You found out from a parent, at two in the afternoon.', why: 'People have lives.',
    choices: [
      { id: 'cake', label: 'Close early and buy a cake', ok: out('Somebody finds a guitar. Nobody can play it.', cash(-250, 'Birthday cake'), team(12), me('energy', 3)) },
      { id: 'day', label: 'Give them tomorrow off', ok: out('They send one photo, from a mountain.', team(9, { off: 1 })) },
      { id: 'say', label: 'Say happy birthday', ok: out('They smile. It was nice of you to know.', team(1)) },
    ],
  },
  {
    id: 'team_star', dept: 'team', staff: 'teacher', title: 'Students love {staff}', weight: 10, cooldown: 300, body: 'Your own group asked, very carefully, if they could swap.', when: [['students', '>=', 6]], why: 'You chose well.',
    choices: [
      { id: 'learn', label: 'Sit in and steal ideas', ok: win('You write four pages. One of them changes how you start a lesson.', me('skill', 2.5), team(8)) },
      { id: 'train', label: 'Ask them to train the others', ok: win('They are nervous for ten minutes, and then nobody wants to stop.', team(8, { skill: 3 }), { op: 'business', key: 'curriculum', by: 6 }) },
      { id: 'proud', label: 'Tell the story in your channel', ok: out('Comments with names you do not know. {staff} sends it to their mother.', { op: 'business', key: 'audience', by: 25 }, team(9)) },
    ],
  },
  {
    id: 'team_own', dept: 'team', staff: 'teacher', title: '{staff} wants to open a place', weight: 8, once: true, body: 'Two streets away, same age groups. They would like your blessing.', when: [['students', '>=', 8], ['daysIn', '>=', 200]], why: 'You showed them it can be done.',
    choices: [
      { id: 'bless', label: 'Wish them luck and share what you know', ok: win('They send you everyone they cannot take. That turns out to be a lot of people.', team(0, { leaves: true }), { op: 'enquiry', min: 20, max: 60, trust: 16, source: 'A teacher who used to work for you' }, { op: 'enquiry', min: 40, max: 120, trust: 16, source: 'A teacher who used to work for you' }) },
      { id: 'partner', label: 'Offer them a share if they stay', ok: out('They think about it for a week, then stop looking at rooms.', cash(-1500, 'A share for your teacher'), team(30)) },
      { id: 'angry', label: 'Remind them who trained them', ok: bad('They nod slowly. They open in a month, and three families follow.', team(0, { leaves: true }), all(-3, 'A teacher who left to open a school')) },
    ],
  },
  {
    id: 'team_hire_friend', dept: 'team', title: 'Your aunt knows the perfect account rep', weight: 9, once: true, body: 'Her neighbour’s son. “He is very good with computers and he is always at home.”', when: [['staff', '>=', 1]], why: 'The family heard that you hire people now.',
    choices: [
      { id: 'meet', label: 'Meet him for tea', ok: out('He is charming and does not want a job. He wants English lessons.', me('family', 3), { op: 'enquiry', min: 2, max: 10, trust: 15, source: 'Your aunt’s neighbour' }) },
      { id: 'no', label: 'Say you are not looking', ok: out('“I already told him yes.” You sort it out over three phone calls.', me('family', -3)) },
    ],
  },
];
