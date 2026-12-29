import channelsJson from '../data/channels.json';
import rivalsJson from '../data/rivals.json';
import type { Campaign, Cause, Rival, Student, World } from './types';
import { DISTRICTS, activeStudents, addToFactor, canAdvertise, cash, chance, clamp, dist, districtName, log, membersOf, money, newId, num, openGroups, ownRent, post, rand, spaceNow, steps, type SpaceId } from './core';
import { addDays, daysBetween, monthOf } from './dates';
import { contactOf } from './people';

export interface Channel { id: string; name: string; short: string; lean: number; tiers: number[]; days: number; hours: number; trust: number }
export const CHANNELS = channelsJson.channels as Channel[];
export const channel = (id: string) => CHANNELS.find((c) => c.id === id)!;
export const ORGANIC: Record<string, string> = { friends: 'Friends of students', people: 'People asking around', follow: 'Your own channel', outreach: 'Your outreach hours', school: 'A school', tutor: 'Another tutor', other: 'Other ways' };
/** How careers from older versions, and events, name their sources. */
export function viaOf(source: string): string {
  if (source === 'Happy students talking' || /family|friend/i.test(source)) return 'friends';
  return { 'People asking around': 'people', 'Your outreach hours': 'outreach', 'Your channel': 'follow', 'The school that recommends you': 'school', 'The tutor who sends you students': 'tutor' }[source] ?? 'other';
}
export const newRivals = (market: number): Rival[] => rivalsJson.rivals.map((r) => ({ ...r, price: Math.round(r.price * market / 10_000) * 10_000, heat: 0 }));

// ---------------- your name in each place ----------------
export const standing = (w: World, key: string) => w.standing[key] ?? 50;
const lift = (w: World, key: string, by: number) => { w.standing[key] = clamp(standing(w, key) + (by > 0 ? by * Math.min(1, (100 - standing(w, key)) / 50) : by)); };
/** One student's story spreads: most in their own district, a little next door, and among people like them. */
export function spread(w: World, s: Student, by: number) {
  lift(w, s.district, by);
  for (const d of DISTRICTS) if (steps(d.id, s.district) === 1) lift(w, d.id, by * 0.25);
  lift(w, s.adult ? 'adults' : 'pupils', by * 0.5);
}
export const liftDistrict = lift;

// ---------------- demand by place ----------------
/** How easily people in a district find and choose you. 1 is normal. */
export function pullParts(w: World, d: string): { label: string; add: number }[] {
  const near = w.rivals.filter((r) => r.district === d);
  return [
    { label: 'How many people look for English here', add: dist(w, d, 'density') ** 0.4 - 1 },
    { label: 'Other tutors and centers', add: (1 - dist(w, d, 'rivals')) * 0.2 - near.reduce((s, r) => s + r.strength / 100 * (r.price < w.business.price ? 0.16 : 0.08), 0) },
    { label: 'Your name here', add: (standing(w, d) - 50) * 0.008 },
  ];
}
export const pull = (w: World, d: string) => clamp(1 + pullParts(w, d).reduce((s, p) => s + p.add, 0), 0.35, 1.8);
/** Choose where a new person lives. People near you hear of you first. */
export function drawDistrict(w: World, near = w.business.base): string {
  const weight = (d: string) => { const n = steps(d, near); return dist(w, d, 'density') * (0.4 + standing(w, d) / 60) * (n === 0 ? 3 : n === 1 ? 1.2 : 0.4); };
  let r = rand(w) * DISTRICTS.reduce((s, d) => s + weight(d.id), 0);
  return (DISTRICTS.find((d) => (r -= weight(d.id)) < 0) ?? DISTRICTS[0]!).id;
}
export const adultShare = (w: World, d: string) => clamp(0.45 + ([6, 7].includes(monthOf(w.date)) ? 0.2 : [8, 9, 10].includes(monthOf(w.date)) ? -0.1 : 0) + (dist(w, d, 'west') - 50) * 0.002, 0.1, 0.9);

// ---------------- campaigns ----------------
export function campaignFit(w: World, ch: Channel, d: string): number {
  const again = w.campaigns.filter((c) => c.channel === ch.id && c.district === d && daysBetween(c.until, w.date) < 60).length;
  return clamp(1 + (dist(w, d, 'west') - 50) / 50 * ch.lean, 0.35, 1.6) * pull(w, d) * (num(w, 'mk.tired') / 100) ** again;
}
export const expectedLeads = (w: World, ch: Channel, d: string, budget: number) =>
  ch.tiers[0]! / num(w, `mk.${ch.id}`) * (budget / ch.tiers[0]!) ** 0.8 * campaignFit(w, ch, d);
export const running = (w: World) => w.campaigns.filter((c) => c.until >= w.date);
export function campaignBlock(w: World, ch: Channel, d: string, budget: number): string | undefined {
  if (!canAdvertise(w)) return 'Your contract does not allow advertising';
  if (budget > cash(w)) return 'Not enough cash';
  if (running(w).some((c) => c.channel === ch.id && c.district === d)) return 'Already running here';
  if (running(w).length >= 3) return 'Three at once is the most one person can run';
  return undefined;
}
export function startCampaign(w: World, chId: string, d: string, budget: number) {
  const ch = channel(chId);
  if (campaignBlock(w, ch, d, budget)) return;
  const c: Campaign = { id: newId(w), channel: chId, district: d, budget, from: w.date, until: addDays(w.date, ch.days), expected: expectedLeads(w, ch, d, budget) };
  w.campaigns.push(c);
  post(w, 'marketing', -budget, `${ch.name}, ${districtName(d)}`);
  w.commitments.push({ id: newId(w), label: `${ch.name}, ${districtName(d)}`, hours: ch.hours, until: c.until, weeklyPay: 0 });
  lift(w, d, 1);
  log(w, 'market', `You started ${ch.name.toLowerCase().replace('telegram', 'Telegram').replace('instagram', 'Instagram')} in ${districtName(d)}`, { detail: `${money(budget)} for ${ch.days} days.` });
}
export interface ChannelRow { id: string; name: string; spent: number; asked: number; joined: number; earned: number }
/** What each channel cost and brought, over the whole career. */
export function channelResults(w: World): ChannelRow[] {
  const paid = new Map<number, number>();
  for (const e of w.ledger) if (e.studentId !== undefined && e.category === 'fees' && e.paidOn && !e.void) paid.set(e.studentId, (paid.get(e.studentId) ?? 0) + e.amount);
  const row = (id: string, name: string): ChannelRow => {
    const mine = w.students.filter((s) => s.via === id);
    const spent = w.campaigns.filter((c) => c.channel === id).reduce((s, c) => s + c.budget, 0) + (id === 'friends' ? -w.ledger.filter((e) => e.category === 'marketing' && e.note.startsWith('Thank-you')).reduce((s, e) => s + e.amount, 0) : 0);
    return { id, name, spent, asked: mine.length, joined: mine.filter((s) => s.joinedOn).length, earned: mine.reduce((s, x) => s + (paid.get(x.id) ?? 0), 0) };
  };
  return [...CHANNELS.map((c) => row(c.id, c.name)), ...Object.entries(ORGANIC).map(([id, n]) => row(id, n))].filter((r) => r.asked || r.spent).sort((a, b) => b.earned - a.earned || b.asked - a.asked);
}

// ---------------- where you teach ----------------
const roomGroups = (w: World) => openGroups(w).filter((g) => g.place === 'room');
export const summer = (w: World) => [6, 7, 8].includes(monthOf(w.date));
export function placeBlock(w: World, space: SpaceId, d: string): string | undefined {
  if (space === w.business.space && d === w.business.base) return 'You are here now';
  if (space === 'classroom') {
    const c = contactOf(w, 'school');
    if (!c || (c.stance < 40 && !(c.dealUntil && c.dealUntil >= w.date))) return 'You need a school that knows you well';
    if (summer(w)) return 'Schools are closed until September';
  }
  if (space === 'cafe' && roomGroups(w).some((g) => membersOf(w, g.id).length > 3)) return 'A group is too big for a café table';
  if (space === 'own' && cash(w) < moveCost(w, space, d)) return 'Not enough cash';
  return undefined;
}
/** Money needed on the day you move. */
export const moveCost = (w: World, space: SpaceId, d: string) => (space === 'own' ? ownRent(w, d) * 2 + num(w, 'space.ownSetup') * (w.business.lease ? 0.3 : 1) : 0);
export function setPlace(w: World, space: SpaceId, d: string) {
  if (placeBlock(w, space, d)) return;
  const b = w.business, old = b.base, was = spaceNow(w);
  if (b.lease) {
    if (b.lease.until <= w.date) post(w, 'room', b.lease.deposit, 'Deposit returned');
    else log(w, 'space', 'You left your room early', { detail: `The owner kept the deposit of ${money(b.lease.deposit)}.`, major: true, tone: 'bad' });
  }
  const rent = ownRent(w, d), setup = Math.round(moveCost(w, space, d) - rent * 2);
  delete b.lease;
  b.base = d; b.space = space;
  if (space === 'own') {
    post(w, 'room', -rent, 'Deposit for your room'); post(w, 'room', -rent, 'First month of your room'); post(w, 'setup', -setup, 'Desks, board and lamps');
    b.lease = { monthly: rent, deposit: rent, until: addDays(w.date, 182) };
  }
  for (const g of roomGroups(w)) for (const s of membersOf(w, g.id)) {
    const more = steps(s.district, d) - steps(s.district, old);
    if (more) addToFactor(s, more > 0 ? 'You moved further from their home' : 'You moved closer to their home', more > 0 ? -4 * more : 2);
  }
  log(w, 'space', `You teach in ${districtName(d)} now`, { detail: `${spaceNow(w).name}. Before: ${was.name.toLowerCase()} in ${districtName(old)}.`, major: true });
}

// ---------------- rivals ----------------
/** Once a month rivals look around. They answer when you grow or advertise on their street. */
export function rivalsMove(w: World): { rival: Rival; causes: Cause[] } | undefined {
  let shown: { rival: Rival; causes: Cause[] } | undefined;
  for (const r of w.rivals) {
    r.strength = clamp(r.strength + (rand(w) - 0.5) * 6, 15, 95);
    const mine = activeStudents(w).filter((s) => s.district === r.district).length;
    const ads = w.campaigns.filter((c) => c.district === r.district && daysBetween(c.until, w.date) < 45).length;
    r.heat = clamp(r.heat * 0.85 + mine * 3 + ads * 14);
    if (r.heat < 18 || !chance(w, r.heat / 130)) continue;
    const causes: Cause[] = [];
    if (mine) causes.push({ label: `You teach ${mine} ${mine === 1 ? 'person' : 'people'} from ${districtName(r.district)}` });
    if (ads) causes.push({ label: `You advertised in ${districtName(r.district)}` });
    const floor = num(w, 'price.market') * 0.55;
    if (rand(w) < 0.6 && r.price * 0.88 > floor) {
      const from = r.price; r.price = Math.round(r.price * 0.88 / 10_000) * 10_000; r.lastMove = 'cut';
      log(w, 'market', `${r.name} cut its price to ${money(r.price)}`, { detail: `It was ${money(from)}.`, causes });
      if (!shown && !w.inbox.length) shown = { rival: r, causes };
    } else {
      r.strength = clamp(r.strength + 8, 15, 95); r.lastMove = 'ads';
      log(w, 'market', `${r.name} is advertising more in ${districtName(r.district)}`, { causes });
    }
  }
  return shown;
}
