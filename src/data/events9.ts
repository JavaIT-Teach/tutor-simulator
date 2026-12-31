import type { EventDef, Fx, Outcome } from './events';
import type { Knob } from '../engine/types';
const share = (percent: number, note: string): Fx => ({ op: 'share', percent, note });
const twist = (knob: Knob, times: number, days: number, label: string): Fx => ({ op: 'twist', knob, times, days, label });
const crew = (mood: number): Fx => ({ op: 'crew', mood });
const one = (mood: number, o: { skill?: number; leaves?: boolean } = {}): Fx => ({ op: 'staff', mood, ...o });
const biz = (key: 'reputation' | 'audience' | 'curriculum', by: number): Fx => ({ op: 'business', key, by });
const all = (satisfaction: number, factor: string): Fx => ({ op: 'everyone', satisfaction, factor });
const later = (event: string, min: number, max: number): Fx => ({ op: 'later', event, min, max });
const out = (text: string, ...fx: Fx[]): Outcome => ({ text, fx });
const win = (text: string, ...fx: Fx[]): Outcome => ({ text, fx, tone: 'good' });
const bad = (text: string, ...fx: Fx[]): Outcome => ({ text, fx, tone: 'bad' });
const name = [{ metric: 'reputation' as const, per: 0.004, from: 60, label: 'Your name' }];

/**
 * What your managers bring to you, because it is not theirs to decide. Each one starts from real numbers in the business (see "when"),
 * and "views" gives the opinions of the people who would be in the room. All sizes and chances are GUESSES.
 */
export const BOARD_EVENTS: EventDef[] = [
  { id: 'bd_groups', dept: 'teaching', board: true, title: 'Bigger groups, or better ones?', weight: 14, cooldown: 700, when: [['use', '>=', 55]], why: 'Your rooms are filling up.', body: 'Your managers do not agree.',
    views: [{ role: 'finance', text: 'Two more chairs in every room. It is free money.' }, { role: 'head', text: 'Then nobody speaks. Results will fall.' }], choices: [
      { id: 'big', run: true, label: 'Add the chairs', ok: out('The money comes at once. The results come later.', share(30, 'More chairs'), all(-4, 'Fuller groups'), later('bd_groups_after', 120, 200)) },
      { id: 'small', label: 'Keep the groups small', ok: out('Parents notice that you said no.', biz('reputation', 2), twist('leave', 0.92, 200, 'Small groups')) },
      { id: 'try', run: true, label: 'Try it in one branch', ok: out('Some like it. Some move to another group.', share(9, 'More chairs in one branch'), all(-1, 'Fuller groups')) }] },
  { id: 'bd_groups_after', dept: 'teaching', board: true, followUp: true, title: 'The full rooms are too full', weight: 0, why: 'You added chairs to every room.', body: 'The head of teaching brings the latest results.', choices: [
      { id: 'back', label: 'Take the chairs out again', ok: out('It is quieter, and a little poorer.', share(-18, 'Fewer chairs'), all(4, 'Room to breathe')) },
      { id: 'stay', label: 'Keep them', ok: bad('People start to compare you with others.', twist('leave', 1.25, 200, 'Crowded groups'), biz('reputation', -3)) }] },
  { id: 'bd_price', dept: 'money', board: true, title: 'Is it time for a higher price?', weight: 15, cooldown: 500, when: [['waiting', '>=', 8]], why: 'People are waiting for a place.', body: '{waiting} people wait for a place with you.',
    views: [{ role: 'finance', text: 'We are too cheap. The waiting list proves it.' }, { role: 'marketing', text: 'The waiting list is there because we are fair.' }], choices: [
      { id: 'up', label: 'Raise it for new people', ok: out('Fewer ask. Those who ask, pay.', share(22, 'A higher price for new people'), twist('demand', 0.86, 240, 'A higher price')) },
      { id: 'all', run: true, label: 'Raise it for everyone', chance: { base: 0.45, mods: name }, ok: win('Some sigh. Nearly all stay.', share(55, 'A higher price for everyone'), all(-2, 'A higher price')), fail: bad('The chats are angry for a month.', share(40, 'A higher price for everyone'), all(-6, 'A higher price'), twist('leave', 1.3, 150, 'An angry month')) },
      { id: 'no', label: 'Leave the price alone', ok: out('The list grows. So does your name.', biz('reputation', 2)) }] },
  { id: 'bd_idle', dept: 'money', board: true, title: 'Your money is asleep', weight: 15, cooldown: 600, when: [['cashMonths', '>=', 4]], why: 'You have far more cash than you need.', body: 'You hold about {cashMonths} months of fees in cash.',
    views: [{ role: 'finance', text: 'Money that sleeps gets thinner every year.' }], choices: [
      { id: 'home', run: true, label: 'Buy one of your buildings', ok: out('It is yours. The rent stops hurting.', share(-240, 'A building of your own'), twist('rent', 0.6, 540, 'You own a building')) },
      { id: 'course', run: true, label: 'Build the best course in the city', ok: out('A year of work, and books with your name.', share(-110, 'Your own course'), biz('curriculum', 14), twist('demand', 1.12, 360, 'Your own course')) },
      { id: 'lend', label: 'Lend it to a friend’s business', chance: { base: 0.5, mods: [] }, ok: win('He pays it back, and more.', share(35, 'Interest from a friend')), fail: bad('He stops answering in spring.', share(-120, 'Money you lent')) },
      { id: 'keep', label: 'Keep it for a bad year', ok: out('Your finance manager writes “noted”.') }] },
  { id: 'bd_star', dept: 'team', board: true, staff: 'teacher', title: '{staff} wants to move up', weight: 14, cooldown: 420, when: [['teachers', '>=', 5]], why: 'Good teachers do not wait forever.', body: 'More pay, a title, and a say in how others teach.',
    views: [{ role: 'hr', text: 'If we say no, somebody else will say yes.' }, { role: 'head', text: 'If we say yes, five others will ask.' }], choices: [
      { id: 'yes', label: 'Make them a senior teacher', ok: out('A new title on the door. Five people read it.', one(22, { skill: 4 }), crew(-5), twist('wages', 1.03, 365, 'A senior teacher')) },
      { id: 'test', run: true, label: 'Let every teacher compete for it', chance: { base: 0.55, mods: [] }, ok: win('Lessons get better in all branches.', share(-10, 'A teaching contest'), crew(6), biz('curriculum', 4)), fail: bad('One winner, and many bad moods.', share(-10, 'A teaching contest'), crew(-8)) },
      { id: 'no', label: 'Not this year', chance: { base: 0.45, mods: [] }, ok: out('They stay, and ask less.', one(-18)), fail: bad('They leave with a smile and your notes.', one(0, { leaves: true })) }] },
  { id: 'bd_weak', dept: 'space', board: true, staff: 'manager', title: '{empty} is half empty', weight: 15, cooldown: 420, when: [['branches', '>=', 2], ['useLow', '<=', 45]], why: 'One branch uses few of its hours.', body: 'Only {useLow}% of the hours there are used.',
    views: [{ role: 'finance', text: 'It eats what the others earn.' }, { role: 'manager', text: 'Give me one season and a small budget.' }], choices: [
      { id: 'give', run: true, label: 'Give it a budget and one season', chance: { base: 0.6, mods: name }, ok: win('The street knows you now.', share(-25, 'A season for a weak branch'), twist('demand', 1.18, 200, 'A branch wakes up'), one(8)), fail: bad('A nice sign, and quiet rooms.', share(-25, 'A season for a weak branch'), one(-6)) },
      { id: 'rent', run: true, label: 'Rent the empty hours to others', ok: out('Dance, chess and karate. The rent looks smaller.', twist('rent', 0.85, 365, 'You rent out hours'), biz('reputation', -1)) },
      { id: 'wait', label: 'Tell them to fix it alone', ok: out('They try. It shows on their face.', one(-12)) }] },
  { id: 'bd_full', dept: 'space', board: true, staff: 'manager', title: 'No room left in {full}', weight: 15, cooldown: 420, when: [['use', '>=', 75]], why: 'One branch is nearly full.', body: 'The rooms there are {use}% full.',
    views: [{ role: 'manager', text: 'We send people home every week.' }, { role: 'hr', text: 'More hours need more teachers. They are tired already.' }], choices: [
      { id: 'late', run: true, label: 'Open late and on Sundays', ok: out('More lessons, and quiet teachers.', share(26, 'Late and Sunday lessons'), crew(-9)) },
      { id: 'move', run: true, label: 'Pay people to go to another branch', ok: out('Half of them like the new place.', share(-14, 'Travel money for students'), twist('demand', 1.1, 180, 'Places in other branches')) },
      { id: 'pick', label: 'Take only serious students', ok: out('Some parents are insulted. The rest are proud.', biz('reputation', 3), twist('demand', 0.85, 200, 'An entry test')) }] },
  { id: 'bd_pass', dept: 'teaching', board: true, title: 'Too many miss their goal', weight: 16, cooldown: 420, when: [['pass', '<=', 62], ['reached', '>=', 5]], why: 'The results of the last months.', body: 'Only {pass}% of your students reach their goal.',
    views: [{ role: 'head', text: 'We promise too much on the first day.' }, { role: 'marketing', text: 'The promise is why they come.' }], choices: [
      { id: 'honest', run: true, label: 'Promise less', ok: out('Fewer sign up. Fewer are disappointed.', twist('demand', 0.86, 270, 'Honest promises'), twist('leave', 0.85, 270, 'Honest promises'), biz('reputation', 2)) },
      { id: 'hours', run: true, label: 'Pay for extra hours for the weak', ok: out('It costs a lot. It helps slowly.', share(-34, 'Extra hours for weak students'), all(4, 'Extra help'), biz('curriculum', 5)) },
      { id: 'quiet', label: 'Show only the winners', chance: { base: 0.4, mods: [] }, ok: out('The adverts look great.', biz('audience', 60), twist('demand', 1.1, 150, 'Only winners in adverts')), fail: bad('A parent asks about the others, in public.', biz('reputation', -6), twist('demand', 0.85, 180, 'A question in public')) }] },
  { id: 'bd_budget', dept: 'market', board: true, title: 'One budget, two plans', weight: 13, cooldown: 500, when: [['stage', '>=', 4]], why: 'Two directors want the same money.', body: 'There is money for one of them this season.',
    views: [{ role: 'marketing', text: 'A big autumn campaign. Every bus stop.' }, { role: 'head', text: 'New books and training. People will talk.' }], choices: [
      { id: 'ads', run: true, label: 'Pay for the campaign', ok: out('The phones ring. The head of teaching is quiet.', share(-35, 'The big campaign'), twist('demand', 1.3, 120, 'The big campaign'), biz('audience', 90)) },
      { id: 'books', run: true, label: 'Pay for books and training', ok: out('Slow, and solid.', share(-35, 'Books and training'), biz('curriculum', 9), twist('leave', 0.86, 300, 'Better lessons')) },
      { id: 'half', run: true, label: 'Half for each', ok: out('Nobody is happy, and nobody is angry.', share(-35, 'Two small plans'), twist('demand', 1.1, 90, 'A small campaign'), biz('curriculum', 3)) },
      { id: 'none', label: 'Save the money', ok: out('Both directors agree for once: they are annoyed.', crew(-4)) }] },
  { id: 'bd_pay', dept: 'money', board: true, title: 'Pay takes most of the money', weight: 14, cooldown: 600, when: [['wageShare', '>=', 50]], why: 'Your team has grown faster than your fees.', body: '{wageShare}% of all fees go to your team.',
    views: [{ role: 'finance', text: 'Pay them for results, not for hours.' }, { role: 'hr', text: 'Then they will only want easy students.' }], choices: [
      { id: 'bonus', run: true, label: 'Pay partly for results', chance: { base: 0.5, mods: [] }, ok: win('The good ones earn more, and stay.', twist('wages', 0.92, 365, 'Pay for results'), biz('curriculum', 3)), fail: bad('They fight about who gets the weak students.', twist('wages', 0.95, 365, 'Pay for results'), crew(-14), later('bd_pay_after', 90, 160)) },
      { id: 'freeze', label: 'No raises for a year', ok: out('The numbers look better every month. The faces do not.', twist('wages', 0.94, 365, 'No raises'), crew(-10)) },
      { id: 'no', label: 'Good people cost money', ok: out('HR prints your sentence and puts it on the wall.', crew(6)) }] },
  { id: 'bd_pay_after', dept: 'team', board: true, followUp: true, title: 'Nobody wants the weak students', weight: 0, why: 'You pay for results now.', body: 'Eleven beginners have changed teachers twice.', choices: [
      { id: 'fix', label: 'Pay extra for weak students', ok: win('Suddenly they are everyone’s favourites.', share(-16, 'Extra pay for hard groups'), crew(8)) },
      { id: 'end', label: 'Go back to pay for hours', ok: out('Everyone breathes out.', twist('wages', 1.06, 300, 'Pay for hours again'), crew(6)) },
      { id: 'leave', label: 'Let the managers sort it out', ok: bad('They sort it out by losing them.', twist('leave', 1.25, 150, 'Beginners feel unwanted')) }] },
  { id: 'bd_mood', dept: 'team', board: true, title: 'The team is getting tired', weight: 15, cooldown: 420, when: [['teamMood', '<=', 58], ['staff', '>=', 8]], why: 'The mood in your team is falling.', body: 'HR has talked to everyone, one by one.',
    views: [{ role: 'hr', text: 'They need rest before they need money.' }, { role: 'finance', text: 'An empty week in season is very expensive.' }], choices: [
      { id: 'week', run: true, label: 'Close for a week, with pay', ok: out('They come back with colour in their faces.', share(-24, 'A paid week off'), crew(16)) },
      { id: 'cash', label: 'Pay a bonus and keep going', ok: out('It helps until the next payday.', share(-20, 'Bonus for the team'), crew(7)) },
      { id: 'talk', label: 'Ask them to hold on until summer', chance: { base: 0.4, mods: [] }, ok: out('They hold on.', crew(1)), fail: bad('Some do not.', crew(-14)) }] },
  { id: 'bd_clash', dept: 'team', board: true, title: 'Two managers do not speak', weight: 12, cooldown: 600, when: [['staff', '>=', 10]], why: 'You have several managers now.', body: 'Each says the other must go.',
    views: [{ role: 'marketing', text: 'I sell places. Then there are no places.' }, { role: 'hr', text: 'I cannot hire people overnight.' }], choices: [
      { id: 'plan', run: true, label: 'Make them plan each month together', chance: { base: 0.65, mods: [] }, ok: win('The first meeting is loud. The second is short.', crew(6), twist('demand', 1.08, 240, 'Managers plan together')), fail: bad('The first meeting is also the last.', crew(-8)) },
      { id: 'side', label: 'Take one side', ok: out('One of them wins. Everyone is careful now.', crew(-7), twist('demand', 1.05, 150, 'Clear orders')) },
      { id: 'self', label: 'Do that part yourself for a while', ok: out('It works, and it is Tuesday evening again.', { op: 'commit', label: 'Between two managers', hours: 5, days: 60, weeklyPay: 0 }, crew(3)) }] },
  { id: 'bd_kids', dept: 'market', board: true, title: 'A new kind of student?', weight: 13, cooldown: 900, when: [['stage', '>=', 4]], why: 'You are big enough to try something new.', body: 'Your marketing director wants a second product.',
    views: [{ role: 'marketing', text: 'Small children. Parents pay for ten years.' }, { role: 'head', text: 'My teachers cannot sing about ducks.' }], choices: [
      { id: 'kids', run: true, label: 'Open classes for small children', chance: { base: 0.5, mods: name }, ok: win('Glue everywhere, and full rooms.', share(-40, 'Classes for small children'), twist('demand', 1.25, 400, 'Classes for small children')), fail: bad('The ducks were not enough.', share(-40, 'Classes for small children'), crew(-6)) },
      { id: 'firms', run: true, label: 'Sell courses to companies instead', chance: { base: 0.6, mods: name }, ok: win('Three contracts before the New Year.', share(-12, 'Courses for companies'), later('bd_firms', 40, 90)), fail: out('Many coffees, no contracts.', share(-12, 'Courses for companies')) },
      { id: 'no', label: 'Do one thing well', ok: out('The head of teaching says thank you.', biz('curriculum', 3)) }] },
  { id: 'bd_firms', dept: 'market', board: true, followUp: true, title: 'The companies want more', weight: 0, why: 'You started to sell courses to companies.', body: 'They want your best teachers, in the mornings.', choices: [
      { id: 'best', label: 'Send your best teachers', ok: out('They pay on time. Your own students ask where everyone is.', share(60, 'Courses for companies'), all(-3, 'The best teachers are away')) },
      { id: 'new', label: 'Hire new people for it', ok: out('Slower money, calmer mornings.', share(24, 'Courses for companies')) }] },
  { id: 'bd_rival', dept: 'market', board: true, title: 'A rival wants to sell', weight: 12, cooldown: 1100, when: [['stage', '>=', 5], ['cashMonths', '>=', 2]], why: 'You have grown, and somebody else has not.', body: 'Two rooms, forty students and a tired owner.',
    views: [{ role: 'finance', text: 'Cheap today. We do not know what is in the books.' }, { role: 'marketing', text: 'If we do not buy it, the big chain will.' }], choices: [
      { id: 'buy', run: true, label: 'Buy it', chance: { base: 0.55, mods: [] }, ok: win('Most of the students stay. So does the coffee machine.', share(-90, 'A rival’s school'), twist('demand', 1.3, 270, 'Students of a rival')), fail: bad('The books hid two years of debts.', share(-140, 'A rival’s school and its debts'), twist('demand', 1.1, 180, 'Students of a rival')) },
      { id: 'hire', run: true, label: 'Hire the teachers only', ok: out('They bring their students, one by one.', share(-20, 'Teachers of a rival'), twist('demand', 1.12, 180, 'Teachers of a rival'), crew(-3)) },
      { id: 'no', label: 'Wish the owner luck', ok: out('In May there is a new sign on that door.', twist('demand', 0.92, 240, 'The chain moved in')) }] },
  { id: 'bd_trust', dept: 'team', board: true, title: 'How much may they decide?', weight: 12, cooldown: 900, when: [['branches', '>=', 2], ['staff', '>=', 10]], why: 'You have managers in several places.', body: 'Your branch managers want their own budget.',
    views: [{ role: 'manager', text: 'I wait three days for a yes. The parent waits too.' }, { role: 'finance', text: 'Three budgets, three stories, no control.' }], choices: [
      { id: 'yes', run: true, label: 'Give each of them a budget', chance: { base: 0.6, mods: [] }, ok: win('Small problems stop reaching you at all.', share(-15, 'Budgets for the branches'), crew(8), twist('leave', 0.9, 270, 'Quick answers')), fail: bad('One of them buys an aquarium.', share(-35, 'Budgets for the branches'), crew(3)) },
      { id: 'some', label: 'Only for small things', ok: out('Fair enough, they say.', share(-6, 'Small budgets'), crew(3)) },
      { id: 'no', label: 'Every coin goes through me', ok: out('It is safe, and slow.', crew(-7), { op: 'me', key: 'energy', by: -5 }) }] },
];
