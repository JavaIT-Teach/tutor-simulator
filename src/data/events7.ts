import type { EventDef, Fx, Outcome } from './events';
const cash = (amount: number, note: string): Fx => ({ op: 'cash', amount: amount * 1000, note });
const team = (mood: number, leaves?: boolean): Fx => ({ op: 'staff', mood, ...(leaves && { leaves }) });
const biz = (key: 'reputation' | 'audience', by: number): Fx => ({ op: 'business', key, by });
const out = (text: string, ...fx: Fx[]): Outcome => ({ text, fx });
const win = (text: string, ...fx: Fx[]): Outcome => ({ text, fx, tone: 'good' });
const bad = (text: string, ...fx: Fx[]): Outcome => ({ text, fx, tone: 'bad' });

/** Directors and branch managers. Every amount and chance is a GUESS, and every person is invented. */
export const LEADER_EVENTS: EventDef[] = [
  { id: 'lead_video', dept: 'market', staff: 'marketing', title: 'A video of your lesson is everywhere', weight: 12, cooldown: 300, when: [['canAdvertise', '>=', 1]], why: 'Your marketing director posts every week.', body: 'A student says one wrong word, laughs, and tries again. {staff} asks what to do with all these views.',
    choices: [
      { id: 'free', label: 'Offer everyone a free first lesson', ok: win('Your phone does not stop until midnight.', biz('audience', 90), { op: 'enquiry', min: 2, max: 9, trust: 6, source: 'The video everybody saw' }, { op: 'enquiry', min: 3, max: 16, trust: 6, source: 'The video everybody saw' }) },
      { id: 'more', label: 'Pay for a series like it', chance: { base: 0.55, mods: [] }, ok: win('The second one does even better.', cash(-900, 'A video series'), biz('audience', 180), biz('reputation', 2)), fail: out('Nobody laughs the second time.', cash(-900, 'A video series'), biz('audience', 60)) },
    ] },
  { id: 'lead_delete', dept: 'market', staff: 'marketing', title: 'A parent wants a video taken down', weight: 11, cooldown: 260, subject: 'pupil', when: [['canAdvertise', '>=', 1]], why: 'You post videos of real students.', body: '{payer} said yes in spring. Now classmates are making jokes about it. It is your most watched video.',
    choices: [
      { id: 'now', label: 'Take it down today', ok: win('It is gone in five minutes. {payer} did not expect that.', biz('audience', -15), { op: 'subject', satisfaction: 4, trust: 8, factor: 'You took the video down at once' }) },
      { id: 'blur', label: 'Hide the face and keep it', chance: { base: 0.5, mods: [] }, ok: out('That is enough for them.', { op: 'subject', trust: 1, factor: 'A video with a hidden face' }), fail: bad('Everybody still knows who it is.', { op: 'subject', satisfaction: -8, trust: -10, factor: 'A video they did not want' }, biz('reputation', -1)) },
      { id: 'no', label: 'Say that they agreed to it', ok: bad('They did. They also have many friends.', { op: 'subject', satisfaction: -14, trust: -18, factor: 'A video they did not want' }, biz('reputation', -3)) },
    ] },
  { id: 'lead_pay', dept: 'team', staff: 'hr', title: 'Your team compared their pay', weight: 11, cooldown: 330, when: [['staff', '>=', 4]], why: 'Your team has grown.', body: 'Somebody left a list on the printer. {staff} wants one clear rule before Monday.',
    choices: [
      { id: 'rule', label: 'Show everybody how pay is decided', ok: win('Two people are still unhappy, but nobody is guessing.', team(8)) },
      { id: 'bonus', label: 'Give everyone a small bonus', ok: out('The printer is quiet again.', cash(-1200, 'Bonus for the team'), team(5)) },
      { id: 'hush', label: 'Ask {staff} to calm them down', ok: bad('{staff} does it, and does not enjoy it.', team(-14)) },
    ] },
  { id: 'lead_water', dept: 'space', staff: 'manager', title: 'Water on the floor at 7 a.m.', weight: 12, cooldown: 280, when: [['ownRoom', '>=', 1]], why: 'You rent your own room.', body: 'A pipe broke in the night. {staff} is already there with a bucket.',
    choices: [
      { id: 'fix', label: 'Pay for a proper repair', ok: win('Dry by noon. The first group never knows.', cash(-1100, 'Repair of a pipe'), team(6)) },
      { id: 'tape', label: 'Fix it cheaply for now', chance: { base: 0.5, mods: [] }, ok: out('It holds.', cash(-150, 'Tape and a new valve')), fail: bad('It breaks again during a lesson.', cash(-1900, 'The second repair'), { op: 'everyone', satisfaction: -2, factor: 'Water in the room' }, team(-6)) },
      { id: 'owner', label: 'Let {staff} argue with the owner', chance: { base: 0.45, mods: [] }, ok: win('{staff} comes back with a receipt that is not yours.', team(8)), fail: out('It takes all day, and you pay anyway.', cash(-1100, 'Repair of a pipe'), team(-5)) },
    ] },
  { id: 'lead_open', dept: 'team', staff: 'manager', title: '{staff} wants a neighbours’ day', weight: 10, cooldown: 330, when: [['ownRoom', '>=', 1], ['canAdvertise', '>=', 1]], why: 'Your branch has a manager.', body: 'Tea, two short lessons and an open door on Saturday, for everybody who lives in the street.',
    choices: [
      { id: 'yes', label: 'Pay for the tea and come too', ok: win('Forty cups are not enough.', cash(-600, 'A neighbours’ day'), team(10), { op: 'standing', by: 5 }, { op: 'me', key: 'energy', by: -3 }, { op: 'enquiry', min: 3, max: 20, trust: 10, source: 'The neighbours’ day' }) },
      { id: 'alone', label: 'Let {staff} do it without you', ok: out('People ask where the teacher is. They like the cake.', cash(-600, 'A neighbours’ day'), team(6), { op: 'standing', by: 3 }) },
      { id: 'no', label: 'Say no for now', ok: out('“Maybe in spring.”', team(-5)) },
    ] },
];
