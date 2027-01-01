import type { EventDef, Fx, Outcome } from './events';
const cash = (amount: number, note: string): Fx => ({ op: 'cash', amount: amount * 1000, note });
const me = (key: 'energy' | 'family' | 'health', by: number): Fx => ({ op: 'me', key, by });
const all = (satisfaction: number, factor: string): Fx => ({ op: 'everyone', satisfaction, factor });
const rep = (by: number): Fx => ({ op: 'business', key: 'reputation', by });
const out = (text: string, ...fx: Fx[]): Outcome => ({ text, fx });
const win = (text: string, ...fx: Fx[]): Outcome => ({ text, fx, tone: 'good' });
const bad = (text: string, ...fx: Fx[]): Outcome => ({ text, fx, tone: 'bad' });

/** A center and its branches. Every amount and chance is a GUESS, and every person is invented. */
export const CENTER_EVENTS: EventDef[] = [
  { id: 'where_are_you', dept: 'students', title: '“I paid for you, not for her”', weight: 34, cooldown: 300, when: [['teachers', '>=', 1], ['stage', '>=', 2], ['stage', '<=', 3]], why: 'Hired teachers give more of your lessons now.', body: 'A father has counted. You taught his daughter twice this month.',
    choices: [
      { id: 'sit', label: 'Teach one lesson a month in every group', ok: out('People love it. Your calendar does not.', all(2.5, 'You still teach them sometimes'), me('energy', -6)) },
      { id: 'proof', label: 'Show him what she can do now', chance: { base: 0.45, mods: [{ metric: 'method', per: 0.005, from: 20, label: 'Your written method' }] }, ok: win('The same test, twelve points higher. He asks for the teacher’s name again, politely.', rep(2)), fail: bad('There is no test from before. He looks at you, and at the empty page.', all(-2, 'Nobody can show what they learned')) },
      { id: 'no', label: 'Say that she is a good teacher', ok: out('He nods. He tells two other fathers.', all(-1, 'They came because of you')) },
    ] },
  { id: 'good_teacher', dept: 'team', title: 'A strong teacher is free', weight: 24, cooldown: 300, when: [['teachers', '>=', 1], ['branches', '>=', 1], ['reputation', '>=', 50]], why: 'People in other centers know your name.', body: 'Eight years of experience, tired of a big chain. Your own teachers would learn from a day with her.',
    choices: [
      { id: 'day', label: 'Pay her for a training day', ok: win('She takes one lesson apart, kindly, in front of everybody.', cash(-900, 'A training day'), all(2, 'Better teachers')) },
      { id: 'talk', label: 'Ask her about the chain', chance: { base: 0.6, mods: [] }, ok: win('Two hours. You leave with six pages of notes.', { op: 'business', key: 'curriculum', by: 6 }), fail: out('She is loyal to people who were not loyal to her.') },
      { id: 'no', label: 'Let her rest', ok: out('She opens a flower shop in spring. It does well.') },
    ] },
  { id: 'two_answers', dept: 'teaching', title: 'Two teachers, two answers', weight: 30, cooldown: 260, when: [['teachers', '>=', 2], ['method', '<=', 59]], why: 'Your method is not written down.', body: 'Two sisters study in different groups. At dinner they compare rules for the same tense.',
    choices: [
      { id: 'meet', label: 'Put both teachers at one table', ok: out('One of them is right. It takes an hour to find out which.', me('energy', -4), all(1, 'Teachers who agree')) },
      { id: 'pick', label: 'Choose one book for everybody', ok: out('Simple, and not cheap.', cash(-1200, 'The same book for every group'), all(2, 'One book in every group')) },
      { id: 'let', label: 'Let it go', ok: bad('Their mother asks who checks the teachers.', rep(-2), all(-1.5, 'Teachers who disagree')) },
    ] },
  { id: 'investor', dept: 'money', title: 'A man with money and a plan', weight: 20, cooldown: 500, when: [['branches', '>=', 1], ['students', '>=', 50], ['stage', '>=', 3]], why: 'Your center is full enough to be noticed.', body: 'He owns car washes. He wants ten branches by next winter and has drawn them on a napkin.',
    choices: [
      { id: 'ask', label: 'Ask how his car washes did in year one', ok: out('He laughs. Then he tells you, and it is useful.', rep(0.5), me('energy', 2)) },
      { id: 'audit', label: 'Let his accountant look at your books', chance: { base: 0.5, mods: [{ metric: 'method', per: 0.003, from: 30, label: 'Your written method' }] }, ok: win('She finds a payment you made twice. He finds another napkin.', cash(1600, 'A payment made twice came back')), fail: bad('She finds nothing. Your team hears that you are selling.', all(-1, 'Rumors about the center')) },
      { id: 'no', label: 'Keep the napkin and say no', ok: out('You still use it as a bookmark.') },
    ] },
  { id: 'manual_out', dept: 'market', title: 'Your method is for sale', weight: 22, cooldown: 500, when: [['method', '>=', 60], ['teachers', '>=', 2]], why: 'Your method is written down, so it can be copied.', body: 'A file with your pages costs 50,000 in a teachers’ channel. Somebody left your name on page three.',
    choices: [
      { id: 'own', label: 'Publish the first chapter yourself', ok: win('Teachers share it. Parents ask who wrote it.', { op: 'business', key: 'audience', by: 60 }, rep(2)) },
      { id: 'write', label: 'Write to the channel', chance: { base: 0.5, mods: [] }, ok: win('Gone by evening, with an apology and a job request.'), fail: out('“Which file?” The price goes up.') },
      { id: 'let', label: 'Ignore it', ok: out('A center in Sergeli begins to sound a lot like you.', rep(-1)) },
    ] },
];
