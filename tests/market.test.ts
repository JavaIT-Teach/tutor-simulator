import { RETIRED } from '../src/data/retired';
import { describe, expect, it } from 'vitest';
import type { World } from '../src/engine/types';
import { DISTRICTS, addToFactor, cash, dist, monthlyPicture, num, ownRent, roomCostPerLesson, roomCostPerMonth, steps } from '../src/engine/core';
import { campaignBlock, campaignFit, adResults, channel, freeResults, drawDistrict, expectedLeads, moveCost, placeBlock, pull, rivalsMove, spread, standing, percent, roi } from '../src/engine/market';
import { decide, launch, movePlace, setAssumption, setThanks, viewCard } from '../src/engine/cards';
import { addCard, joinGroup, newLead, nextDay, studentLeaves, tick } from '../src/engine/sim';
import { addDays } from '../src/engine/dates';
import { EVENTS } from '../src/data/events';
import { drawEvent } from '../src/engine/effects';
import { meet } from '../src/engine/people';
import { autoplay, world } from './helpers';

const free = (seed = 1, savings = 60_000_000) => world({ hasJob: false, savings }, seed);
const seat = (w: World, district: string, place: 'room' | 'online' = 'room') => {
  if (!w.groups.length) w.groups.push({ id: 900, pattern: 'A', part: 'evening', place, openedOn: w.date, roomOwed: 0, lessons: 0 });
  const s = newLead(w, 'test', 0, { district }); s.reliability = 1; joinGroup(w, s, 900); return s;
};
const days = (w: World, n: number) => { for (let i = 0; i < n; i++) { w.inbox = []; tick(w); } return w; };

describe('districts', () => {
  it('change what people can pay', () => {
    const avg = (d: string) => { const w = free(); let t = 0; for (let i = 0; i < 300; i++) t += newLead(w, 'x', 0, { district: d }).budget; return t / 300; };
    expect(avg('mirabad') / avg('bektemir')).toBeGreaterThan(1.35);
  });
  it('people near you hear of you first', () => {
    const w = free(); const far = Array.from({ length: 600 }, () => steps(drawDistrict(w), w.business.base)).filter((n) => n > 2).length;
    expect(far).toBeLessThan(200); expect(far).toBeGreaterThan(20);
  });
  it('are part of the assumptions, so the player can replace each figure', () => {
    const w = setAssumption(free(), 'dist.mirzo.rent', 2);
    expect(dist(w, 'mirzo', 'rent')).toBe(2); expect(roomCostPerLesson(w)).toBe(450_000);
  });
  it('your name spreads from the student who has the story', () => {
    const w = free(), s = seat(w, 'chilanzar'); spread(w, s, 10);
    expect(standing(w, 'chilanzar')).toBeGreaterThan(standing(w, 'uchtepa')); expect(standing(w, 'uchtepa')).toBeGreaterThan(50); expect(standing(w, 'bektemir')).toBe(50);
    const before = pull(w, 'chilanzar'); s.satisfaction = 20; studentLeaves(w, s, [], ''); expect(pull(w, 'chilanzar')).toBeLessThan(before);
  });
});

describe('campaigns', () => {
  it('cost what they say, take time, and stop', () => {
    let w = free(); w = launch(w, 'leaflets', 'chilanzar', 450_000);
    expect(cash(w)).toBe(59_550_000); expect(w.commitments[0]!.hours).toBe(5);
    expect(campaignBlock(w, channel('leaflets'), 'chilanzar', 200_000)).toBe('Already running here');
    days(w, 16); expect(w.commitments).toHaveLength(0); expect(w.log.some((l) => l.title.includes('ended in Chilanzar'))).toBe(true);
  });
  it('bring about as many people as expected', () => {
    let got = 0, want = 0;
    for (let i = 0; i < 120; i++) { let w = free(i); w.overrides['season.m1'] = 1; w.overrides['demand.base'] = 0; w.plan.outreach = 0; w = launch(w, 'telegram', 'yunusabad', 1_200_000); want += w.campaigns[0]!.expected; days(w, 22); got += adResults(w).total.asked; }
    expect(got / want).toBeGreaterThan(0.8); expect(got / want).toBeLessThan(1.2);
  });
  it('fit some districts better than others, and wear out when repeated', () => {
    const w = free(); for (const id of ['instagram', 'mahalla']) expect(campaignFit(w, channel(id), 'mirabad') / pull(w, 'mirabad') > campaignFit(w, channel(id), 'uchtepa') / pull(w, 'uchtepa')).toBe(id === 'instagram');
    const x = launch(w, 'mahalla', 'uchtepa', 100_000), once = campaignFit(w, channel('mahalla'), 'uchtepa'); days(x, 30);
    expect(campaignFit(x, channel('mahalla'), 'uchtepa')).toBeLessThan(once * 0.75); expect(expectedLeads(w, channel('telegram'), 'mirzo', 2_400_000)).toBeLessThan(2 * expectedLeads(w, channel('telegram'), 'mirzo', 1_200_000));
  });
  it('are blocked when the contract forbids advertising or there is no cash', () => {
    expect(campaignBlock(world({ privateWork: 'noWorkNoAds' }), channel('mahalla'), 'mirzo', 100_000)).toContain('contract');
    expect(campaignBlock(free(1, 50_000), channel('mahalla'), 'mirzo', 100_000)).toBe('Not enough cash');
  });
  it('keep separate results, and count only money that arrived', () => {
    const w = free(); w.campaigns.push({ id: 77, channel: 'telegram', district: 'mirzo', budget: 500_000, from: w.date, until: w.date, expected: 4 }); const s = newLead(w, 'Telegram ads', 0, { via: 'telegram', district: 'mirzo', campaign: 77 }); s.reliability = 1; w.groups.push({ id: 900, pattern: 'A', part: 'evening', place: 'online', openedOn: w.date, roomOwed: 0, lessons: 0 }); joinGroup(w, s, 900);
    newLead(w, 'People asking around');
    const { total, by } = adResults(w); expect(total).toMatchObject({ spent: 500_000, asked: 1, joined: 1, now: 1, earned: 700_000, paidBack: w.date }); expect(by.map((x) => x.ch.id)).toEqual(['telegram']);
    expect(freeResults(w).map((x) => [x.id, x.row.asked])).toEqual([['people', 1]]);
    w.ledger.at(-1)!.paidOn = undefined; expect(adResults(w).total.earned).toBe(0); expect(adResults(w).total.paidBack).toBeUndefined(); expect(adResults(w, '2099-01-01').total.spent).toBe(0);
  });
  it('a thank-you is paid only when a friend joins', () => {
    const w = setThanks(free(), 70_000), c = cash(w); const s = newLead(w, 'Happy students talking'); s.reliability = 1; expect(cash(w)).toBe(c);
    w.groups.push({ id: 900, pattern: 'A', part: 'evening', place: 'online', openedOn: w.date, roomOwed: 0, lessons: 0 }); joinGroup(w, s, 900); expect(cash(w)).toBe(c + 700_000 - 70_000);
  });
});

describe('where you teach', () => {
  it('your own room: deposit, rent every month, no cost per lesson, deposit back after six months', () => {
    const w0 = free(); w0.business.registeredOn = w0.date; const rent = ownRent(w0, 'chilanzar'), first = moveCost(w0, 'own', 'chilanzar'); let w = movePlace(w0, 'own', 'chilanzar');
    expect(first).toBe(rent * 2 + 5_000_000); expect(cash(w)).toBe(60_000_000 - first); expect(roomCostPerLesson(w)).toBe(0); expect(monthlyPicture(w).room).toBe(rent);
    days(w, 31); expect(w.ledger.filter((e) => e.note === 'Rent for your room')).toHaveLength(1);
    const early = cash(w); expect(cash(movePlace(w, 'cowork', 'mirzo'))).toBe(early);
    days(w, 160); const late = cash(w); w = movePlace(w, 'cowork', 'mirzo'); expect(cash(w)).toBe(late + rent); expect(w.business.lease).toBeUndefined();
  });
  it('moving away from students costs goodwill, moving closer helps', () => {
    const w = free(), a = seat(w, 'mirzo'), b = seat(w, 'sergeli'); const x = movePlace(w, 'cowork', 'sergeli');
    expect(x.students.find((s) => s.id === a.id)!.satisfaction).toBeLessThan(a.satisfaction); expect(x.students.find((s) => s.id === b.id)!.satisfaction).toBeGreaterThan(b.satisfaction);
  });
  it('a classroom needs a school that knows you, and closes in summer with a real choice', () => {
    const w = world({ hasJob: false, startDate: '2027-04-01' }); expect(placeBlock(w, 'classroom', 'mirzo')).toContain('school');
    meet(w, 'school', 60); const x = movePlace(w, 'classroom', 'mirzo'); expect(x.business.space).toBe('classroom'); expect(roomCostPerMonth(x)).toBeLessThan(roomCostPerMonth(w));
    seat(x, 'mirzo'); let y = x; for (let i = 0; i < 90 && !y.inbox.some((c) => c.def === 'classroomClosed'); i++) { y.inbox = []; y = nextDay(y); }
    expect(y.date).toBe('2027-06-01'); const c = y.inbox.find((k) => k.def === 'classroomClosed')!;
    for (const ch of viewCard(y, c).choices) expect(decide(y, c.id, ch.id).world.business.space).not.toBe('classroom');
  });
  it('a café table holds three', () => {
    const w = free(); for (let i = 0; i < 4; i++) seat(w, 'mirzo'); expect(placeBlock(w, 'cafe', 'mirzo')).toContain('too big');
    const x = movePlace(free(), 'cafe', 'mirzo'); for (let i = 0; i < 3; i++) seat(x, 'mirzo'); const s = newLead(x, 'x', 0, { district: 'mirzo' }); const c = addCard(x, 'place', { sid: s.id }); expect(viewCard(x, c).choices.some((k) => k.id.startsWith('g:'))).toBe(false);
  });
});

describe('rivals', () => {
  const move = (ads: boolean) => { let n = 0; for (let i = 0; i < 80; i++) { const w = free(i); if (ads) { for (let k = 0; k < 5; k++) seat(w, 'chilanzar'); w.campaigns.push({ id: 1, channel: 'leaflets', district: 'chilanzar', budget: 1, from: w.date, until: w.date, expected: 1 }); } for (let k = 0; k < 4; k++) rivalsMove(w); n += Number(!!w.rivals.find((r) => r.id === 'owls')!.lastMove); } return n; };
  it('leave you alone until you get in their way', () => { expect(move(false)).toBe(0); expect(move(true)).toBeGreaterThan(25); });
  it('every answer to a price cut works', () => {
    const w = free(); const s = seat(w, 'chilanzar'); addToFactor(s, 'x', 1); const c = addCard(w, 'rivalMove', { rival: 'owls' });
    for (const id of ['visit', 'match', 'proof', 'ignore']) expect(decide(w, c.id, id).result.title).toBeTruthy();
    expect(decide(w, c.id, 'match').world.students[0]!.price).toBe(630_000);
  });
});

it('events about a room, adverts, thank-yous and winter do turn up', () => {
  const seen = new Set<string>();
  for (const start of ['2027-01-10', '2027-03-05', '2027-07-01', '2027-09-05']) {
    let w = world({ hasJob: false, savings: 90_000_000, startDate: start }); w.business.registeredOn = w.date; for (let i = 0; i < 5; i++) seat(w, 'mirzo');
    w = setThanks(launch(movePlace(w, 'own', 'mirzo'), 'telegram', 'mirzo', 500_000), 70_000); w.date = addDays(w.date, 1);
    for (let i = 0; i < 4000; i++) seen.add(drawEvent(w)?.def ?? '');
  }
  for (const id of ['rent_up', 'empty_hours', 'ad_blocked', 'heating', 'summer_camp', 'school_fair']) expect(seen.has(id), id).toBe(true);
  for (const id of RETIRED) expect(seen.has(id), id).toBe(false);
});

it('playing on never changes an older copy of the world', () => {
  let w = autoplay(world({ hasJob: false }, 5), 300, 5); const frozen = JSON.stringify(w), old = w;
  w = autoplay(w, 200, 6); expect(JSON.stringify(old)).toBe(frozen); expect(w.date > old.date).toBe(true);
});

it('a player meets many different situations in the first four months', () => {
  const ids = new Set<string>(); let least = 99;
  for (let i = 0; i < 60; i++) {
    let w = world({}, i * 7); const mine: string[] = [];
    while (w.date < '2027-05-01') { const c = w.inbox[0]; if (!c) { w = nextDay(w); continue; } if (EVENTS.some((e) => e.id === c.def)) mine.push(c.def); const o = viewCard(w, c).choices.filter((x) => !x.locked); w = decide(w, c.id, o[c.id % o.length]!.id).world; }
    mine.forEach((m) => ids.add(m)); least = Math.min(least, new Set(mine).size / mine.length);
  }
  expect(ids.size).toBeGreaterThan(35); expect(least).toBeGreaterThan(0.9);
  expect(EVENTS.filter((e) => !e.followUp && e.weight >= 10 && e.when?.some(([m]) => m === 'employed') && !ids.has(e.id)).map((e) => e.id)).toEqual([]);
});

it('every district is on the map once', () => { expect(DISTRICTS).toHaveLength(12); expect(new Set(DISTRICTS.map((d) => `${d.col},${d.row}`)).size).toBe(12); expect(num(free(), 'dist.mirabad.rent')).toBe(1.2); });

describe('ROI', () => {
  it('is 0% at break-even, minus below it and plus above it', () => {
    expect([[82, 82], [82, 164], [100, 0], [100, 50], [0, 0]].map(([spent, earned]) => percent(roi({ spent: spent!, earned: earned! })))).toEqual(['0%', '+100%', '−100%', '−50%', '0%']);
  });
});
