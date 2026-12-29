import peopleJson from '../data/people.json';
import { CONTACTS } from '../data/talk';
import type { Contact, ContactKind, Mind, Priority, Student, World } from './types';
import { clamp, log, newId, num, pick, rand } from './core';
import { daysBetween } from './dates';

const PRIORITIES: Priority[] = ['results', 'price', 'care', 'status'];
export function newMind(w: World, tight = false): Mind {
  const priority = tight && rand(w) < 0.6 ? 'price' : pick(w, PRIORITIES);
  return { priority, quick: rand(w) < 0.4, guarded: rand(w) < 0.4, known: false, memory: [] };
}
type Folk = (typeof peopleJson.folks)[number];
/** A name and a family that fit together. Nothing else depends on this, and it is not stored. */
export function drawFolk(w: World): Folk {
  const rest = peopleJson.folks.slice(1);
  if (rand(w) >= num(w, 'people.others') / 100) return peopleJson.folks[0]!;
  let r = rand(w) * rest.reduce((t, f) => t + f.weight, 0);
  return rest.find((f) => (r -= f.weight) < 0) ?? rest[0]!;
}
export function drawName(w: World, folk: Folk, taken: Set<string>): string {
  const free = folk.names.filter((n) => !taken.has(n));
  if (free.length) return pick(w, free);
  const any = peopleJson.folks.flatMap((f) => f.names).filter((n) => !taken.has(n));
  return pick(w, any.length ? any : folk.names);
}
export function newParent(w: World, folk: Folk = drawFolk(w)): Student['parent'] {
  const mother = rand(w) < 0.65;
  return { name: pick(w, mother ? folk.mothers : folk.fathers), relation: mother ? 'mother' : 'father' };
}
/** Who you talk to about money and results: the parent, or the adult student. */
export const payerOf = (s: Student) => s.parent?.name ?? s.name;
export const payerLong = (s: Student) => (s.parent ? `${s.parent.name}, ${s.name}’s ${s.parent.relation}` : s.name);

export function remember(w: World, m: Mind, text: string, weight: number) {
  m.memory.push({ date: w.date, text, weight });
  if (m.memory.length > 20) m.memory.shift();
}
/** Memories fade by half each year, but never fully vanish. */
export const memoryOf = (w: World, m: Mind) =>
  clamp(m.memory.reduce((s, x) => s + x.weight * 0.5 ** (daysBetween(x.date, w.date) / 365), 0), -40, 30);

export const contactOf = (w: World, kind: ContactKind) => w.contacts.find((c) => c.kind === kind);
export const dealOn = (w: World, kind: ContactKind) => { const c = contactOf(w, kind); return !!c?.dealUntil && c.dealUntil >= w.date; };

/** Meet someone new, or get closer to someone you already know. */
export function meet(w: World, kind: ContactKind, stance: number): Contact {
  let c = contactOf(w, kind);
  if (c) { c.stance = clamp(c.stance + stance, 0, 90); return c; }
  const used = new Set(w.contacts.map((x) => x.name));
  const names = peopleJson.contacts.filter((n) => !used.has(n));
  c = { id: newId(w), kind, name: pick(w, names), mind: newMind(w), stance: clamp(CONTACTS[kind].start + stance, 0, 90), metOn: w.date, meetings: 0 };
  w.contacts.push(c);
  log(w, 'market', `You met ${c.name}`, { detail: `${CONTACTS[kind].role}. You can ask for a meeting from People.` });
  return c;
}
