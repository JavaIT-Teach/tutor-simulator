/** Your own life: what you pay for every month, what you buy once, and what it does for you. */
import ideas from '../data/life.json';
import type { Good, LifeItem, World } from './types';
import { addDays, dayOf, daysBetween } from './dates';
import { cash, clamp, clone, log, money, newId, num, post } from './core';
import { growth } from './economy';

export const IDEAS = ideas.ideas as (Omit<LifeItem, 'id' | 'inside'> & { monthly: boolean })[];
export interface LifeDraft { name: string; cost: number; hours: number; good: Good; /** Already counted in the living costs. */ inside?: boolean }
const MAX_HOURS = 30;
export const lifeOk = (d: Partial<LifeDraft>): d is LifeDraft => !!d.name?.trim() && Number.isFinite(d.cost) && d.cost! >= 0 && d.cost! <= 1e10 && Number.isFinite(d.hours) && d.hours! >= 0 && d.hours! <= MAX_HOURS && ['health', 'energy', 'family', 'none'].includes(d.good ?? '');
const neat = (d: LifeDraft) => ({ name: d.name.trim().slice(0, 30), cost: Math.round(d.cost), hours: Math.round(d.hours * 2) / 2, good: d.good, ...(d.inside && { inside: true }) });

/** Add something you pay for every month, or change it. The first payment is today, unless it is part of your living costs. */
export function saveLife(w0: World, d: LifeDraft, id?: number): World {
  if (!lifeOk(d)) return w0; const w = clone(w0), x = neat(d), list = w.life ?? [], old = list.find((i) => i.id === id);
  if (id !== undefined && !old) return w0;
  if (old) w.life = list.map((i) => (i.id === id ? { ...x, id: i.id, day: i.day } : i));
  else {
    w.life = [...list, { ...x, id: newId(w), day: Math.min(28, dayOf(w.date)) }];
    if (!x.inside && x.cost) pay(w, x.name, x.cost);
    log(w, 'life', `New in your life: ${x.name}`, { detail: `${money(x.cost)} a month.` });
  }
  return w;
}
export function dropLife(w0: World, id: number): World {
  const x = w0.life?.find((i) => i.id === id); if (!x) return w0;
  const w = clone(w0); w.life = w.life!.filter((i) => i.id !== id); if (!w.life.length) delete w.life;
  log(w, 'life', `You stopped paying for ${x.name}`); return w;
}
/** Money you take out of a company is taxed, whatever it buys. */
function pay(w: World, name: string, cost: number) {
  post(w, 'living', -cost, name);
  if (w.business.form === 'company') post(w, 'tax', -Math.round(cost * num(w, 'tax.dividend') / 100), 'Tax on money you took out');
}
/** A full effect needs real money or real time. */
const effort = (cost: number, hours: number) => Math.min(1, cost / 400_000 + hours / 4);
export const buyBlock = (w: World, d: LifeDraft) => (cash(w) < d.cost ? 'Not enough cash' : undefined);
/** One purchase. It lifts you for a while, and the next one soon after lifts you less. */
export function buyOnce(w0: World, d: LifeDraft): World {
  if (!lifeOk(d) || buyBlock(w0, d)) return w0; const w = clone(w0), x = neat(d);
  const lately = (w.bought ?? []).filter((b) => b.good === x.good && daysBetween(b.on, w.date) < 60).length, was = x.good === 'none' ? 0 : w.me[x.good];
  if (x.good !== 'none') w.me[x.good] = clamp(was + num(w, 'life.once') * effort(x.cost, 0) / (1 + lately));
  pay(w, x.name, x.cost);
  w.bought = [{ id: newId(w), name: x.name, cost: x.cost, good: x.good, on: w.date, gain: x.good === 'none' ? 0 : w.me[x.good] - was }, ...(w.bought ?? [])].slice(0, 12);
  log(w, 'life', `You bought: ${x.name}`, { detail: `${money(x.cost)}.` }); return w;
}
/** A purchase made today can go back to the shop. */
export function giveBack(w0: World, id: number): World {
  const b = w0.bought?.find((x) => x.id === id); if (!b || b.on !== w0.date) return w0;
  const w = clone(w0); w.bought = w.bought!.filter((x) => x.id !== id); if (!w.bought.length) delete w.bought;
  if (b.good !== 'none') w.me[b.good] = clamp(w.me[b.good] - b.gain);
  pay(w, `${b.name}, returned`, -b.cost); return w;
}
/** Everyday living costs, typed in today's prices. */
export const setLiving = (w0: World, today: number): World => { if (!(today > 0)) return w0; const w = clone(w0); w.setup.monthlyExpenses = Math.round(today / growth(w).prices); return w; };
export function lifeDay(w: World) { for (const x of w.life ?? []) if (!x.inside && x.cost && x.day === dayOf(w.date)) pay(w, x.name, x.cost); }
/** How much your habits lift you, in points. Two gyms are not twice as good as one. */
export function lift(w: World, good: 'health' | 'energy' | 'family'): number {
  const s = (w.life ?? []).filter((x) => x.good === good).reduce((n, x) => n + effort(x.cost, x.hours), 0);
  return s ? num(w, 'life.monthly') * 1.6 * (1 - Math.exp(-s)) : 0;
}
/** Drop anything in a save file that the game cannot read. */
export function cleanLife(w: World) {
  const ok = (x: LifeItem) => x && typeof x.name === 'string' && Number.isFinite(x.id) && lifeOk(x);
  if (w.life) { w.life = Array.isArray(w.life) ? w.life.filter((x) => ok(x) && x.day >= 1 && x.day <= 28) : []; if (!w.life.length) delete w.life; }
  if (w.bought) { w.bought = Array.isArray(w.bought) ? w.bought.filter((x) => ok({ ...x, hours: 0, day: 1 }) && typeof x.on === 'string' && Number.isFinite(x.gain)) : []; if (!w.bought.length) delete w.bought; }
}
/** The next day it is paid. */
export const nextPay = (w: World, x: LifeItem) => { let d = addDays(w.date, 1); while (dayOf(d) !== x.day) d = addDays(d, 1); return d; };
