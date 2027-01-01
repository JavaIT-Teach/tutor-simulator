import channelsJson from '../data/channels.json';
import rivalsJson from '../data/rivals.json';
import type { Campaign, Cause, ISODate, LedgerEntry, Rival, Staff, Student, World } from './types';
import { DISTRICTS, activeStudents, addToFactor, canAdvertise, cash, chance, clamp, dist, districtName, log, membersOf, money, newId, num, openGroups, ownRent, isTrader, post, rand, sitesOf, spaceNow, steps, type SpaceId } from './core';
import { addDays, daysBetween, monthOf } from './dates';
import { contactOf } from './people';
import { endLease } from './sites';
import { centerHere } from './economy';
import { centerPull } from './solo';

export interface Channel { id: string; name: string; short: string; lean: number; tiers: number[]; days: number; hours: number; trust: number; /** What it costs to be seen by 1,000 people. */ thousand: number }
export const CHANNELS = channelsJson.channels as Channel[];
export const channel = (id: string) => CHANNELS.find((c) => c.id === id)!;
export const ORGANIC: Record<string, string> = { friends: 'Friends of students', people: 'People asking around', follow: 'Your own channel', outreach: 'Your outreach hours', school: 'A school', tutor: 'Another tutor', other: 'Other ways' };
/** How careers from older versions, and events, name their sources. */
export function viaOf(source: string): string {
  if (source === 'Happy students talking' || source === 'Results people talk about' || /family|friend/i.test(source)) return 'friends';
  return { 'People asking around': 'people', 'People near your other places': 'people', 'Your outreach hours': 'outreach', 'Your channel': 'follow', 'The school that recommends you': 'school', 'The tutor who sends you students': 'tutor' }[source] ?? 'other';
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
    ...(centerHere(w, d) ? [{ label: 'A half-price center in a school', add: -num(w, 'center.pull') / 100 * centerPull(w, d) }] : []),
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
export const adultShare = (w: World, d: string) => clamp(0.45 + ([6, 7].includes(monthOf(w.date)) ? 0.2 : [8, 9, 10].includes(monthOf(w.date)) ? -0.1 : 0) + (dist(w, d, 'west') - 50) * 0.002 + centerPull(w, d) * 0.1, 0.1, 0.9);

// ---------------- campaigns ----------------
export function campaignFit(w: World, ch: Channel, d: string): number {
  const again = w.campaigns.filter((c) => c.channel === ch.id && c.district === d && daysBetween(c.until, w.date) < 60).length;
  return clamp(1 + (dist(w, d, 'west') - 50) / 50 * ch.lean, 0.35, 1.6) * pull(w, d) * (num(w, 'mk.tired') / 100) ** again;
}
/** A real result pulls more people than a plain advert. It fades with age and with use. */
export function sayLift(w: World, say?: Campaign['say']): number {
  if (say === 'price') return 1.35;
  const o = say === undefined ? undefined : w.results?.find((x) => x.id === say); if (!o) return 1;
  const age = daysBetween(o.date, w.date), used = w.campaigns.filter((c) => c.say === say).length;
  return 1 + (0.2 + clamp((o.got - o.start) * 0.25, 0, 0.5)) * (age < 200 ? 1 : age < 400 ? 0.7 : 0.4) * 0.75 ** used;
}
export const expectedLeads = (w: World, ch: Channel, d: string, budget: number, say?: Campaign['say']) =>
  ch.tiers[0]! / num(w, `mk.${ch.id}`) * (budget / ch.tiers[0]!) ** 0.8 * campaignFit(w, ch, d) * sayLift(w, say);
export const running = (w: World) => w.campaigns.filter((c) => c.until >= w.date);
export function campaignBlock(w: World, ch: Channel, d: string, budget: number): string | undefined {
  if (!canAdvertise(w)) return 'Your contract does not allow advertising';
  if (budget > cash(w)) return 'Not enough cash';
  if (running(w).some((c) => c.channel === ch.id && c.district === d)) return 'Already running here';
  if (running(w).length >= 3) return 'Three at once is the most one person can run';
  return undefined;
}
export function startCampaign(w: World, chId: string, d: string, budget: number, say?: Campaign['say'], team?: Staff) {
  const ch = channel(chId);
  if (campaignBlock(w, ch, d, budget)) return;
  const c: Campaign = { id: newId(w), channel: chId, district: d, budget, from: w.date, until: addDays(w.date, ch.days), expected: expectedLeads(w, ch, d, budget, say) * (team ? 0.8 + team.skill * 0.004 : 1), ...(team && { team: true }), ...(say !== undefined && { say }) };
  w.campaigns.push(c);
  post(w, 'marketing', -budget, `${ch.name}, ${districtName(d)}`);
  if (!team) w.commitments.push({ id: newId(w), label: `${ch.name}, ${districtName(d)}`, hours: ch.hours, until: c.until, weeklyPay: 0 });
  lift(w, d, 1);
  log(w, 'market', `${team ? team.name.split(' ')[0] : 'You'} started ${ch.name.toLowerCase().replace('telegram', 'Telegram').replace('instagram', 'Instagram')} in ${districtName(d)}`, { detail: `${money(budget)} for ${ch.days} days.` });
}
/** One line of the marketing report. Money counts only what those people have really paid you. */
export interface AdRow { spent: number; seen: number; asked: number; tried: number; joined: number; now: number; earned: number; hours: number; paidBack?: ISODate }
const feesOf = (w: World) => { const m = new Map<number, LedgerEntry[]>(); let l: LedgerEntry[] | undefined; for (const e of w.ledger) if (e.studentId !== undefined && e.category === 'fees' && e.paidOn && !e.void) { if ((l = m.get(e.studentId))) l.push(e); else m.set(e.studentId, [e]); } return m; };
/** Everybody who ever asked, with those who left long ago. */
export const everybody = (w: World) => (w.past?.length ? [...w.past, ...w.students] : w.students);
function tally(w: World, people: Student[], ads: Campaign[], fees = feesOf(w), more = 0): AdRow {
  const spent = ads.reduce((s, c) => s + c.budget, 0) + more, came = people.flatMap((s) => fees.get(s.id) ?? []).sort((a, b) => (a.paidOn! < b.paidOn! ? -1 : 1));
  let sum = people.reduce((n, s) => n + (s.earned ?? 0), 0), paidBack: ISODate | undefined = ads.length === 1 ? ads[0]!.paidBack : undefined; const early = sum >= spent; for (const e of came) { sum += e.amount; if (!paidBack && !early && spent > 0 && sum >= spent) paidBack = e.paidOn!; }
  return { spent, earned: sum, asked: people.length, tried: people.filter((s) => s.tried || s.joinedOn).length, joined: people.filter((s) => s.joinedOn).length, now: people.filter((s) => s.joinedOn && s.status !== 'left').length, ...(paidBack && { paidBack }),
    seen: Math.round(ads.reduce((s, c) => { const ch = channel(c.channel); return s + c.budget / ch.thousand * 1000 * clamp(daysBetween(c.from, w.date) / ch.days, 0, 1) * (0.85 + c.id % 7 * 0.05); }, 0)),
    hours: Math.round(ads.reduce((s, c) => { const ch = channel(c.channel); return s + (c.team ? 0 : ch.hours) * clamp(daysBetween(c.from, w.date), 0, ch.days) / 7; }, 0)) };
}
export const adResult = (w: World, c: Campaign) => tally(w, everybody(w).filter((s) => s.campaign === c.id), [c]);
/** All paid adverts that started on or after a date, together and by channel. */
export function adResults(w: World, since = '') {
  const fees = feesOf(w), ads = w.campaigns.filter((c) => c.from >= since), ids = new Set(ads.map((c) => c.id)), people = everybody(w).filter((s) => s.campaign && ids.has(s.campaign));
  return { total: tally(w, people, ads, fees), by: CHANNELS.map((ch) => ({ ch, row: tally(w, people.filter((s) => s.via === ch.id), ads.filter((c) => c.channel === ch.id), fees) })).filter((x) => x.row.spent).sort((a, b) => b.row.earned / b.row.spent - a.row.earned / a.row.spent) };
}
/** People who came without an advert. A thank-you to a friend is the only thing they cost. */
export function freeResults(w: World) {
  const fees = feesOf(w), thanks = -w.ledger.filter((e) => e.category === 'marketing' && e.note.startsWith('Thank-you')).reduce((s, e) => s + e.amount, 0);
  return Object.entries(ORGANIC).map(([id, name]) => ({ id, name, row: tally(w, everybody(w).filter((s) => s.via === id && !s.campaign), [], fees, id === 'friends' ? thanks : 0) })).filter((x) => x.row.asked).sort((a, b) => b.row.earned - a.row.earned || b.row.asked - a.row.asked);
}
/** What a student has paid on average, and for how long people stay. */
export function studentWorth(w: World) {
  const fees = feesOf(w), all = everybody(w).filter((s) => s.joinedOn && daysBetween(s.joinedOn, w.date) >= 30);
  return all.length < 3 ? undefined : { paid: Math.round(all.reduce((t, s) => t + (s.earned ?? 0) + (fees.get(s.id) ?? []).reduce((x, e) => x + e.amount, 0), 0) / all.length), count: all.length };
}
/** Return on investment: what came back beyond the cost, in per cent of the cost. 0% is break-even. */
export const roi = (r: Pick<AdRow, 'spent' | 'earned'>) => (r.spent ? Math.round((r.earned - r.spent) / r.spent * 100) : 0);
export const percent = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('en-US')}%`;
/** What the return becomes if everybody who is still here pays one more month. */
export const nextRoi = (w: World, c: Campaign, r: AdRow) => { const month = w.students.filter((s) => s.campaign === c.id && s.status === 'active').reduce((t, s) => t + s.price, 0); return month && r.spent ? { month, roi: roi({ spent: r.spent, earned: r.earned + month }) } : undefined; };
/** Plain words for a return. Small numbers get no verdict. */
export function judge(r: AdRow, ended?: number): { word: string; tone: 'good' | 'mid' | 'bad' } {
  const k = r.earned / Math.max(1, r.spent);
  if (k >= 3) return { word: 'Strong', tone: 'good' };
  if (k >= 1) return { word: 'Paid for itself', tone: 'good' };
  if (ended === undefined || ended < 45) return { word: 'Too early to say', tone: 'mid' };
  if (!r.asked) return { word: 'Nobody asked', tone: 'bad' };
  if (!r.joined) return { word: 'Nobody joined', tone: 'bad' };
  return { word: 'Has not paid off', tone: 'bad' };
}

// ---------------- where you teach ----------------
/** Room groups in your first place. */
const roomGroups = (w: World) => openGroups(w).filter((g) => g.place === 'room' && !g.at);
export const summer = (w: World) => [6, 7, 8].includes(monthOf(w.date));
export function placeBlock(w: World, space: SpaceId, d: string): string | undefined {
  if (space === w.business.space && d === w.business.base) return 'You are here now';
  if (sitesOf(w).some((x) => x.base === d)) return 'You have another place here';
  if (space === 'classroom') {
    const c = contactOf(w, 'school');
    if (!c || (c.stance < 40 && !(c.dealUntil && c.dealUntil >= w.date))) return 'You need a school that knows you well';
    if (summer(w)) return 'Schools are closed until September';
  }
  if (space === 'cafe' && roomGroups(w).some((g) => membersOf(w, g.id).length > 3)) return 'A group is too big for a café table';
  if (space === 'home') {
    if (w.business.home && d !== w.business.home && w.students.some((s) => s.joinedOn)) return 'You do not live here';
    if (roomGroups(w).some((g) => membersOf(w, g.id).length > 6)) return 'A group is too big for your home';
    if (roomGroups(w).some((g, i, all) => all.some((x, k) => k < i && x.part === g.part && x.pattern === g.pattern && (x.slot ?? 0) === (g.slot ?? 0)))) return 'Two groups meet at the same time';
  }
  if (space === 'own' && !isTrader(w)) return 'Become a sole trader first';
  if (space === 'own' && cash(w) < moveCost(w, space, d)) return 'Not enough cash';
  return undefined;
}
/** Money needed on the day you move. */
export const moveCost = (w: World, space: SpaceId, d: string) => (space === 'own' ? ownRent(w, d) * 2 + num(w, 'space.ownSetup') * (w.business.lease ? 0.3 : 1) : 0);
export function setPlace(w: World, space: SpaceId, d: string) {
  if (placeBlock(w, space, d)) return;
  const b = w.business, old = b.base, was = spaceNow(w);
  if (b.lease) endLease(w, b.lease, 'your room');
  const rent = ownRent(w, d), setup = Math.round(moveCost(w, space, d) - rent * 2);
  delete b.lease; delete b.rooms; if (space !== 'own') delete b.crew;
  b.base = d; b.space = space; if (space === 'home') b.home = d;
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
