import type { ContactKind, Priority } from '../engine/types';

/**
 * How conversations work, as data. All the points are GUESSES about how people react.
 * Points are added to a person's willingness, which is also their chance of saying yes, in percent.
 */
export type MoveId = 'ask' | 'results' | 'care' | 'standing' | 'firm' | 'push' | 'free' | 'numbers';
export interface Move {
  say: string;
  hint?: string;
  points: Record<Priority, number>;
  quick?: number; // extra when the person is short of patience
  patient?: number;
  reply: Record<Priority, string>;
  memory?: { text: string; weight: number };
  trust?: number;
}

export const LEARNED: Record<Priority, { note: string; line: string }> = {
  results: { note: 'Wants to see results', line: '“I need to see that it is working. That is all I ask.”' },
  price: { note: 'Watches every sum', line: '“Honestly? We count every sum at the moment.”' },
  care: { note: 'Wants to feel looked after', line: '“The last teacher never even learned the names. I do not want that again.”' },
  status: { note: 'Wants the best, and to be seen choosing it', line: '“I ask around before I choose. I want someone people respect.”' },
};
export const GUARDED = '“Nothing special. Just good lessons.” They are watching you more than they are answering.';

const PEOPLE: Record<'ask' | 'results' | 'care' | 'standing' | 'firm' | 'push', Move> = {
  ask: {
    say: 'Ask what matters most to them', points: { results: 3, price: 3, care: 6, status: 3 },
    reply: { results: '', price: '', care: '', status: '' }, trust: 2,
  },
  results: {
    say: 'Show a month-by-month plan to their goal', points: { results: 14, price: 4, care: 5, status: 6 },
    reply: {
      results: '“This is the first time anyone has shown me a plan.” They read it twice.', price: 'They nod along, then look back at the number at the bottom.',
      care: '“It is a good plan. And if we fall behind?”', status: '“Detailed. Good.” They fold it and put it away.',
    },
  },
  care: {
    say: 'Explain how you help people who are shy or behind', points: { results: 4, price: 2, care: 15, status: 1 },
    reply: {
      results: '“That is nice. And the level at the end?”', price: '“Everyone says that,” they say, not unkindly.',
      care: 'Their shoulders drop. “That is exactly what we need.”', status: 'They glance at the time.',
    },
  },
  standing: {
    say: 'Mention your certificates and experience', points: { results: 6, price: 0, care: 1, status: 14 },
    reply: {
      results: '“Good. That matters.”', price: '“So that is why it costs this much.”',
      care: '“I am sure. But are you kind?” They are half joking.', status: '“My neighbour asked me about exactly this.” They sit up a little.',
    },
  },
  firm: {
    say: 'Say your price is fair, then stay quiet', points: { results: 3, price: -6, care: -3, status: 8 }, quick: -4, patient: 3,
    reply: {
      results: 'The silence stretches. “All right,” they say. “Fair enough.”', price: 'The silence stretches. It does not help.',
      care: 'They look a little hurt by the silence.', status: 'They smile. “You know what you are worth. I like that.”',
    },
  },
  push: {
    say: 'Tell them only one place is left', points: { results: 4, price: 5, care: -7, status: 6 }, quick: 3, patient: -5, trust: -6,
    memory: { text: 'You pressed them with “only one place left”', weight: -6 },
    reply: {
      results: '“Only one?” They look at the calendar on the wall.', price: '“Then we should hurry.” They do not look happy about it.',
      care: '“I do not like being rushed.”', status: '“So people want to get in.” They think about it.',
    },
  },
};
export const PERSON_MOVES = PEOPLE;

/** Moves for contacts. The pitch differs, the logic is the same. */
export const CONTACT_MOVES: Record<'ask' | 'numbers' | 'free' | 'standing' | 'care' | 'push', Move> = {
  ask: { ...PEOPLE.ask, say: 'Ask what would make this easy for them' },
  numbers: {
    say: 'Show what your students have achieved', points: { results: 14, price: 5, care: 5, status: 8 }, hint: 'You need real progress to show',
    reply: { results: 'They ask three sharp questions and like the answers.', price: '“Good. And what does it cost us?”', care: '“You remember every one of them,” they say.', status: '“May I quote these numbers?”' },
  },
  free: {
    say: 'Offer something useful for free first', points: { results: 7, price: 13, care: 9, status: 3 }, hint: 'Takes your energy',
    reply: { results: '“Let us see how that goes, then we can talk.”', price: '“Free is a good price.” They write down a date.', care: '“That is generous. People here will remember it.”', status: '“If you like.” They seem to wonder why it is free.' },
    memory: { text: 'You gave them something before asking', weight: 5 },
  },
  standing: { ...PEOPLE.standing, reply: { ...PEOPLE.standing.reply, price: '“I am sure you are good. So are the others who write to me.”', status: '“That will look right to the people above me.”' } },
  care: {
    say: 'Talk about their problem, not your offer', points: { results: 6, price: 6, care: 13, status: 4 },
    reply: { results: '“Yes. That is the problem.” They lean forward.', price: 'They tell you about the budget for ten minutes.', care: 'They forget the time, and the tea goes cold.', status: '“You have done your homework.”' },
  },
  push: {
    say: 'Say someone else is interested too', points: { results: 2, price: 4, care: -9, status: 7 }, quick: 2, patient: -6,
    memory: { text: 'You hinted at a rival offer', weight: -5 },
    reply: { results: '“Then you should do what is best for you.”', price: '“Who?” they ask, a bit too quickly.', care: '“I see.” The warmth goes out of the room.', status: '“We would rather not be second.”' },
  },
};

export interface ContactDef {
  role: string; start: number; wants: string; ask: string; topic: string;
  /** Months in which they are able to say yes. Empty means any time. */
  months: number[]; monthsNote?: string; deal: string; no: string;
}
export const CONTACTS: Record<ContactKind, ContactDef> = {
  school: {
    role: 'Deputy head at a school', start: 14, topic: 'Get the school to recommend you', wants: 'A teacher they will not have to apologise for',
    ask: 'Ask them to recommend you to parents', months: [1, 8, 9], monthsNote: 'Schools settle these things in August, September and January.',
    deal: 'They will give your contact to any parent who asks about English, for a year.', no: '“Not this term. Stay in touch.”',
  },
  company: {
    role: 'Staff manager at a trading company', start: 18, topic: 'Teach their staff', wants: 'Staff who can answer an email without help',
    ask: 'Ask for a four-month contract', months: [], deal: 'Four months of classes for their staff, paid every week.', no: '“The budget is closed for now.”',
  },
  landlord: {
    role: 'Coworking manager', start: 32, topic: 'A lower fixed rate for rooms', wants: 'Rooms booked at quiet hours',
    ask: 'Ask for 30% off for six months', months: [], deal: 'Every room hour is 30% cheaper for six months.', no: '“I have a waiting list for evenings. Why would I?”',
  },
  employer: {
    role: 'Your manager at work', start: 16, topic: 'Written permission to teach privately', wants: 'No gaps in the timetable and no lost students',
    ask: 'Ask for permission in writing', months: [], deal: 'You have it in writing: private students are fine, as long as none of them come from work.', no: '“The contract is the contract.”',
  },
  tutor: {
    role: 'Another private tutor', start: 38, topic: 'Send each other students', wants: 'Someone reliable to pass students to',
    ask: 'Ask to share students you cannot take', months: [], deal: 'Whoever is full sends people to the other, for a year.', no: '“Let me see how this term goes first.”',
  },
};

export const OPENERS = {
  price: '{payer} listens, then asks about the price.',
  raise: 'You ask {payer} for five minutes and say the price has to go up.',
  stay: 'You ask {payer} what is really going on.',
  contact: '{payer} offers you a chair. “I have twenty minutes.”',
};
