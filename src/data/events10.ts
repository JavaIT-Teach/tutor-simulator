import type { EventDef, Fx, Outcome } from './events';
const cash = (amount: number, note: string): Fx => ({ op: 'cash', amount: amount * 1000, note });
const me = (key: 'energy' | 'family' | 'health', by: number): Fx => ({ op: 'me', key, by });
const all = (satisfaction: number, factor: string): Fx => ({ op: 'everyone', satisfaction, factor });
const rep = (by: number): Fx => ({ op: 'business', key: 'reputation', by });
const out = (text: string, ...fx: Fx[]): Outcome => ({ text, fx });
const win = (text: string, ...fx: Fx[]): Outcome => ({ text, fx, tone: 'good' });
const bad = (text: string, ...fx: Fx[]): Outcome => ({ text, fx, tone: 'bad' });

/** Working alone, at home or in rooms by the hour. Every amount and chance is a GUESS, and every person is invented. */
export const SOLO_EVENTS: EventDef[] = [
  { id: 'home_noise', dept: 'space', title: 'The neighbour below has had enough', weight: 34, cooldown: 300, when: [['homeGroups', '>=', 1]], why: 'You teach groups at home.', body: 'Six chairs, three times a week, above an old man who sleeps early.',
    choices: [
      { id: 'carpet', label: 'Buy a thick carpet', ok: win('He hears nothing now. He almost misses it.', cash(-700, 'A carpet')) },
      { id: 'tea', label: 'Bring tea and agree quiet hours', chance: { base: 0.6, mods: [{ metric: 'standing', per: 0.005, from: 50, label: 'Your name on the street' }] }, ok: win('Nothing after eight. He also has a granddaughter in grade seven.', { op: 'enquiry', min: 5, max: 25, trust: 10, source: 'The neighbour below' }), fail: bad('He drinks the tea and writes to the building chat.', rep(-2), me('family', -3)) },
      { id: 'let', label: 'Ignore it', ok: bad('He starts knocking on the pipes during listening practice.', all(-3, 'Noise at your home'), me('family', -4)) },
    ] },
  { id: 'home_table', dept: 'life', title: 'Your family wants the living room back', weight: 32, cooldown: 260, when: [['homeGroups', '>=', 2]], why: 'Your home is also your classroom.', body: 'Dinner is at nine now, in the kitchen, in shifts. Nobody is angry yet.',
    choices: [
      { id: 'day', label: 'Keep two evenings free of lessons', ok: out('You squeeze the lessons together. The table is a table again.', me('family', 9), me('energy', -6)) },
      { id: 'pay', label: 'Share part of what you earn', ok: out('A new washing machine changes the mood for a while.', { op: 'share', percent: -15, note: 'Something for the home' }, me('family', 6)) },
      { id: 'ask', label: 'Ask for three more months', ok: out('They agree. They also write down the date.', me('family', -5)) },
    ] },
  { id: 'room_double', dept: 'space', title: 'Somebody is in your room', weight: 30, cooldown: 220, when: [['hourGroups', '>=', 1]], why: 'You rent rooms by the hour.', body: 'You booked it. So did a man with forty phone cases to sell. The lesson starts in five minutes.',
    choices: [
      { id: 'desk', label: 'Make the front desk solve it', chance: { base: 0.5, mods: [{ metric: 'energy', per: 0.004, from: 50, label: 'Your energy' }] }, ok: win('You get the big room, and a discount for the month.', { op: 'roomDiscount', share: 0.2, days: 30 }), fail: bad('Twenty minutes of arguing. The lesson is half gone.', all(-2, 'A lesson in the corridor'), me('energy', -4)) },
      { id: 'cafe', label: 'Take everyone to a café', ok: out('Loud, warm and a bit fun. You pay for the juice.', cash(-180, 'A lesson in a café'), all(0.5, 'You found a way')) },
      { id: 'call', label: 'Call off the lesson', ok: bad('They go home. Two parents want to know who pays for the taxi.', all(-2.5, 'Cancelled lessons')) },
    ] },
  { id: 'one_to_one', dept: 'students', title: 'A mother wants you for her son alone', weight: 26, cooldown: 200, when: [['canTeach', '>=', 1], ['registered', '>=', 1], ['spare', '>=', 12]], why: 'People can find you now.', body: 'No group, she says. Twice a week, and she will pay by the hour.',
    choices: [
      { id: 'yes', label: 'Take him for three months', ok: out('Easy money, until he forgets to come.', { op: 'commit', label: 'One-to-one lessons', hours: 4, days: 90, weeklyPay: 280_000 }) },
      { id: 'group', label: 'Explain why a group is better', chance: { base: 0.4, mods: [{ metric: 'reputation', per: 0.006, from: 50, label: 'Your reputation' }] }, ok: win('She agrees to let him try.', { op: 'enquiry', min: 1, max: 4, trust: 12, source: 'A mother you convinced' }), fail: out('She finds somebody who says yes.') },
      { id: 'no', label: 'Say you have no time', ok: out('She asks you for a name. You give her two.') },
    ] },
  { id: 'exam_rush', dept: 'teaching', title: 'Three weeks before the university tests', weight: 60, cooldown: 330, when: [['month', '>=', 6], ['month', '<=', 6], ['canTeach', '>=', 1], ['registered', '>=', 1]], why: 'It is June. University tests are close.', body: 'Your phone fills with people who started too late and know it.',
    choices: [
      { id: 'camp', label: 'Run exam practice every morning', ok: out('Long days and grateful parents. Some of them would pay you for a miracle.', { op: 'commit', label: 'Exam practice', hours: 12, days: 25, weeklyPay: 900_000 }, me('energy', -5)) },
      { id: 'few', label: 'Take only the serious ones', ok: out('Four people who really work.', { op: 'commit', label: 'Exam practice', hours: 5, days: 25, weeklyPay: 400_000 }) },
      { id: 'no', label: 'Tell them it is too late', ok: out('Honest, and a little lonely in June.', rep(1)) },
    ] },
  { id: 'not_yours', dept: 'money', title: 'A full account and a good offer', weight: 34, cooldown: 300, when: [['owed', '>=', 45]], why: 'Much of your cash is for lessons you have not taught.', body: 'A friend closes his office and sells a big screen for a third of the price. You can pay today. It would be next month’s money.',
    choices: [
      { id: 'buy', label: 'Buy it', ok: out('It looks wonderful on the wall. Your account looks thinner.', cash(-2500, 'A big screen'), all(2, 'A better classroom')) },
      { id: 'later', label: 'Ask to pay half now and half later', chance: { base: 0.5, mods: [] }, ok: win('He agrees, if you carry it yourself.', cash(-1250, 'A big screen, first half'), all(2, 'A better classroom'), me('energy', -3)), fail: out('Somebody else pays him in full.') },
      { id: 'no', label: 'Leave the money where it is', ok: out('You close the chat. The screen goes to a sushi bar.') },
    ] },
  { id: 'no_voice', dept: 'life', title: 'You open your mouth and nothing comes out', weight: 30, cooldown: 280, when: [['students', '>=', 4], ['staff', '<=', 0]], why: 'You work alone. When you stop, everything stops.', body: 'The doctor writes one word on a piece of paper: silence.',
    choices: [
      { id: 'stop', label: 'Cancel four days', ok: out('Honey, steam and no talking. Your students send voice messages you cannot answer.', { op: 'off', days: 4 }, me('health', 5)) },
      { id: 'friend', label: 'Pay a colleague to stand in', chance: { base: 0.65, mods: [] }, ok: out('They come back saying your lessons are harder. You take that as praise.', cash(-600, 'A colleague taught for you'), me('health', 3)), fail: bad('Your colleague also gives them a price list.', cash(-600, 'A colleague taught for you'), all(-2, 'A strange substitute')) },
      { id: 'teach', label: 'Teach with a whiteboard and your hands', ok: out('It works twice. Then it stops being funny.', me('health', -7), me('energy', -7), all(-0.5, 'A teacher without a voice')) },
    ] },
  { id: 'share_room', dept: 'space', title: 'Another tutor wants to share your room', weight: 26, cooldown: 300, when: [['hourGroups', '>=', 2]], why: 'You pay for a room by the hour.', body: 'She teaches maths on your free days and knows the owner. Together you could get a better price.',
    choices: [
      { id: 'yes', label: 'Agree and bargain together', ok: win('A third off for three months. She leaves equations on the board.', { op: 'roomDiscount', share: 0.33, days: 92 }) },
      { id: 'swap', label: 'Also swap students who need both', chance: { base: 0.55, mods: [{ metric: 'reputation', per: 0.005, from: 50, label: 'Your reputation' }] }, ok: win('Two of hers need English. One of yours badly needs maths.', { op: 'roomDiscount', share: 0.33, days: 92 }, { op: 'enquiry', min: 3, max: 20, trust: 11, source: 'The maths tutor' }), fail: out('She wants the room. Her students are her business.', { op: 'roomDiscount', share: 0.2, days: 60 }) },
      { id: 'no', label: 'Say no', ok: out('You keep the room, and the whole bill.') },
    ] },
  { id: 'pay_later', dept: 'money', title: 'Three families ask to pay next month', weight: 40, cooldown: 200, when: [['times', '<=', -1], ['students', '>=', 5]], why: 'Money is tight in many homes this year.', body: 'They are polite and a little ashamed. One father has had no work since spring.',
    choices: [
      { id: 'wait', label: 'Agree to wait', ok: out('Two pay. The third sends a sack of potatoes.', { op: 'share', percent: -8, note: 'Fees that never came' }, all(1.5, 'You were patient')) },
      { id: 'less', label: 'Offer fewer lessons for less money', ok: out('They keep coming. So does the bill for the room.', { op: 'share', percent: -5, note: 'A lower fee for three families' }) },
      { id: 'rule', label: 'Say the rule is the same for everyone', ok: bad('They pay. They also start looking around.', all(-2, 'You were strict about money'), rep(-1)) },
    ] },
  { id: 'good_year', dept: 'market', title: 'Everybody seems to be learning something', weight: 24, cooldown: 240, when: [['times', '>=', 1], ['students', '>=', 3]], why: 'Families have more to spend this year.', body: 'Two fathers at the school gate compare what they pay for lessons. Loudly, and with pride.',
    choices: [
      { id: 'card', label: 'Give them both your number', ok: win('One of them calls before you reach home.', { op: 'enquiry', min: 1, max: 6, trust: 7, source: 'A father at the school gate' }) },
      { id: 'dear', label: 'Mention that your groups are nearly full', chance: { base: 0.5, mods: [{ metric: 'reputation', per: 0.008, from: 50, label: 'Your reputation' }] }, ok: win('Now they both want the last place.', { op: 'enquiry', min: 1, max: 5, trust: 12, source: 'A father at the school gate' }, { op: 'enquiry', min: 2, max: 9, trust: 12, source: 'A father at the school gate' }), fail: out('“Good for you,” says one, and returns to his phone.') },
    ] },
];
