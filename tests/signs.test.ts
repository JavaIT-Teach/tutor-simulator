import { describe, expect, it } from 'vitest';
import { PATHS } from '../src/app/art';
import { SIGNS, signOf } from '../src/data/signs';
import { PERSON_MOVES } from '../src/data/talk';
import { viewCard } from '../src/engine/cards';
import { addCard, newLead } from '../src/engine/sim';
import { world } from './helpers';

describe('a drawing for each message', () => {
  it('every drawing exists', () => { for (const [, icon] of SIGNS) expect(PATHS[icon], icon).toBeTruthy(); expect(PATHS[signOf('Zzz').icon]).toBeTruthy(); });
  it('things you say in a talk all look different', () => { const all = Object.values(PERSON_MOVES).map((m) => signOf(m.say).icon); expect(new Set(all).size).toBe(all.length); });
  it('the same message has the same drawing on the button and in the talk', () => { for (const m of Object.values(PERSON_MOVES)) expect(signOf(`You ${m.say[0]!.toLowerCase()}${m.say.slice(1)}.`)).toEqual(signOf(m.say)); });
  it('choices on the most common cards can be told apart', () => {
    const w = world({ hasJob: false }); w.business.registeredOn = w.date; const s = newLead(w, 'x');
    for (const def of ['enquiry', 'trial']) { const all = viewCard(w, addCard(w, def, { sid: s.id })).choices.map((c) => signOf(c.label).icon); expect(new Set(all).size, `${def}: ${all}`).toBe(all.length); }
    const late = ['Send a friendly reminder', 'Take half now and half in two weeks', 'Pause their lessons until they pay', 'Say nothing yet'].map((x) => signOf(x).icon); expect(late).toEqual(['bell', 'split', 'pause', 'mute']);
  });
  it('reads the sense, not a piece of a word', () => { expect(signOf('Teach as normal').icon).toBe('book'); expect(signOf('Meet him for tea').icon).toBe('cup'); expect(signOf('Say no, politely').icon).toBe('no'); expect(signOf('New online group, evenings').icon).toBe('online'); });
});
