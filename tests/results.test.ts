import { describe, expect, it } from 'vitest';
import type { Student, World } from '../src/engine/types';
import { cash, openGroups } from '../src/engine/core';
import { addDays, daysBetween } from '../src/engine/dates';
import { decide, launch, viewCard } from '../src/engine/cards';
import { sayLift, adResult, expectedLeads, channel } from '../src/engine/market';
import { askToShare, english, forecast, gotText, needs, onTrack, outcomes, postStory, record, resultsDay, shareable } from '../src/engine/results';
import { exportSave, importSave } from '../src/engine/save';
import { joinGroup, newLead, nextDay, tick } from '../src/engine/sim';
import { world } from './helpers';

const free = (seed = 1): World => { const w = world({ hasJob: false, savings: 900_000_000 }, seed); w.business.registeredOn = w.date; return w; };
const seat = (w: World, goal = 'an IELTS exam', o: Partial<Student> = {}): Student => {
  if (!openGroups(w).length) w.groups.push({ id: 900, pattern: 'A', part: 'evening', place: 'online', openedOn: w.date, roomOwed: 0, lessons: 0 });
  const s = newLead(w, 'test'); Object.assign(s, { goal, adult: goal !== 'school grades', level: 3, reliability: 1, ...o }); if (!s.adult) s.parent ??= { name: 'Lola', relation: 'mother' };
  joinGroup(w, s, openGroups(w)[0]!.id); return s;
};
/** Teach with a fixed quality until the test, with nothing else in the way. */
const until = (w: World, s: Student, prep: number, skill: number) => {
  const by = s.aim!.by; let n = 0;
  while (s.aim!.by === by && !outcomes(w).length && n++ < 500) { w.me.skill = skill; w.me.energy = 75; w.plan.prep = prep; s.satisfaction = 80; s.nextFeeOn = '2099-01-01'; s.status = 'active'; w.overrides['events.perMonth'] = 0; tick(w); w.inbox = w.inbox.filter((c) => c.def === 'goal' || c.def === 'missed'); }
};

describe('goals', () => {
  it('come with a start, a target and a date that fit the goal', () => {
    for (let i = 0; i < 40; i++) for (const goal of ['an IELTS exam', 'university entrance', 'school grades', 'a job interview', 'moving abroad', 'everyday speaking']) {
      const w = free(i), a = seat(w, goal).aim!;
      expect(a.want - a.start).toBeGreaterThan(0.19); expect(a.want).toBeLessThanOrEqual(8.5); expect(daysBetween(w.date, a.by)).toBeGreaterThan(70); expect(daysBetween(w.date, a.by)).toBeLessThan(500);
      if (goal === 'an IELTS exam') { expect(a.want * 2 % 1).toBe(0); expect(needs(a)).toMatch(/^\d\.[05]$/); }
      if (goal === 'university entrance') expect(a.by.slice(5)).toBe('07-10');
    }
  });
  it('are met much more often by a good teacher than by a weak one', () => {
    const rate = (prep: number, skill: number) => { let met = 0; for (let i = 0; i < 150; i++) { const w = free(i), s = seat(w); until(w, s, prep, skill); met += outcomes(w)[0]!.met ? 1 : 0; } return met / 150; };
    const good = rate(8, 85), usual = rate(4, 62), weak = rate(0, 40);
    expect(good).toBeGreaterThan(0.8); expect(usual).toBeGreaterThan(0.45); expect(usual).toBeLessThan(0.97); expect(weak).toBeLessThan(0.25);
  }, 30_000);
  it('move people up a level on the way', () => {
    const w = free(), s = seat(w, 'an IELTS exam', { level: 2 }); s.aim!.by = addDays(w.date, 400); s.aim!.want = 7; const from = english(s);
    until(w, s, 8, 88); expect(s.level).toBe(3); expect(outcomes(w)[0]!.got).toBeGreaterThan(from); expect(w.log.some((l) => l.title.endsWith('is B2 now'))).toBe(true); expect(s.aim!.hist.length).toBeGreaterThan(8);
  });
  it('raise your name when met, and lower it when missed', () => {
    for (const met of [true, false]) {
      const w = free(), s = seat(w); s.progress = met ? 100 : 5; if (met) s.aim!.extra = 2; else s.aim!.want = 8; s.aim!.by = w.date; const r = w.business.reputation; w.inbox = [];
      resultsDay(w); const c = w.inbox[0]!; expect(c.def).toBe(met ? 'goal' : 'missed'); expect(Math.sign(w.business.reputation - r)).toBe(met ? 1 : -1); expect(record(w)).toEqual({ met: met ? 1 : 0, all: 1 }); expect(gotText(outcomes(w)[0]!)).toMatch(/IELTS \d\.[05]/); expect(viewCard(w, c).title).toContain(s.name);
      resultsDay(w); expect(outcomes(w)).toHaveLength(1);
    }
  });
  it('every answer to a missed goal and to a warning works', () => {
    for (const id of ['again', 'half', 'own', 'bye']) for (let i = 0; i < 6; i++) {
      const w = free(i), s = seat(w); s.progress = 5; s.aim!.want = 8; s.aim!.by = w.date; w.inbox = []; resultsDay(w);
      const r = decide(w, w.inbox[0]!.id, id), x = r.world.students.find((q) => q.id === s.id)!; expect(r.result.title).toBeTruthy(); expect(r.world.inbox).toHaveLength(0);
      if (x.status !== 'left') { expect(x.aim!.tries).toBe(2); expect(x.aim!.by > r.world.date).toBe(true); expect(x.aim!.want).toBe(8); }
    }
    for (const id of ['extra', 'later', 'tell', 'wait']) {
      const w = free(3), s = seat(w); s.aim!.want = 8; s.aim!.n = 20; s.aim!.sum = 1200; s.aim!.by = addDays(w.date, 35); s.progress = 5; w.inbox = []; resultsDay(w); expect(onTrack(w, s)).toBe(false);
      expect(w.inbox.map((c) => c.def)).toEqual(['soon']); const before = english(s), r = decide(w, w.inbox[0]!.id, id), x = r.world.students.find((q) => q.id === s.id)!; expect(r.result.title).toBeTruthy(); if (id === 'extra') expect(english(x)).toBeGreaterThan(before); expect(forecast(r.world, x)).toBeLessThan(9);
    }
  });
  it('someone who left after months of lessons still tells others the result', () => {
    const w = free(), s = seat(w); s.aim!.n = 40; s.status = 'left'; s.aim!.by = addDays(w.date, 1); w.inbox = []; const x = nextDay(w); expect(outcomes(x)).toHaveLength(1); expect(outcomes(x)[0]!.gone).toBe(true); expect(x.inbox.some((c) => c.def === 'goal' || c.def === 'missed')).toBe(false); expect(outcomes(w)).toHaveLength(0);
  });
  it('reach students from older careers, who keep what they had done', () => {
    const w = free(), s = seat(w); delete s.aim; delete s.flair; s.progress = 60; const y = importSave(exportSave(w)); y.inbox = []; resultsDay(y);
    const z = y.students.find((q) => q.id === s.id)!; expect(z.aim).toBeDefined(); expect(z.progress).toBeGreaterThan(35); expect(z.progress).toBeLessThan(80); expect(daysBetween(y.date, z.aim!.by)).toBeGreaterThan(70);
  });
});

describe('a good result', () => {
  const winner = (seed: number) => { const w = free(seed), s = seat(w); s.progress = 100; s.aim!.extra = 1; s.aim!.by = w.date; w.inbox = []; resultsDay(w); w.inbox = []; return w; };
  it('can be shared only when they agree, posted once, and makes an advert stronger', () => {
    let yes = 0;
    for (let i = 0; i < 30; i++) {
      const w = winner(i), id = outcomes(w)[0]!.id, r = askToShare(w, id).world; if (!shareable(r).length) { expect(outcomes(r)[0]!.share).toBe('no'); continue; }
      yes++; const p = postStory(r, id).world; expect(p.business.audience).toBeGreaterThan(r.business.audience); expect(outcomes(p)[0]!.posted).toBe(p.date);
      const ch = channel('telegram'); expect(expectedLeads(p, ch, 'mirzo', 500_000, id)).toBeGreaterThan(expectedLeads(p, ch, 'mirzo', 500_000) * 1.15);
      const ad = launch(p, 'telegram', 'mirzo', 500_000, id); expect(ad.campaigns[0]!.say).toBe(id); expect(sayLift(ad, id)).toBeLessThan(sayLift(p, id));
    }
    expect(yes).toBeGreaterThan(8); expect(yes).toBeLessThan(29);
  });
  it('an advert reports back after it ends', () => {
    let w = launch(free(4), 'telegram', 'mirzo', 500_000); for (let i = 0; i < 40 && !w.inbox.some((c) => c.def === 'adReport'); i++) { w.inbox = []; tick(w); }
    const c = w.inbox.find((x) => x.def === 'adReport')!, v = viewCard(w, c); expect(v.stats![0]).toEqual(['Spent', expect.stringContaining('500000')]);
    const before = cash(w); w = decide(w, c.id, 'same').world; expect(cash(w)).toBe(before - 500_000); expect(w.campaigns).toHaveLength(2); expect(adResult(w, w.campaigns[1]!).spent).toBe(500_000);
  });
});

describe('using a success', () => {
  const won = (seed: number, job = false) => {
    const w = world({ hasJob: job }, seed), s = seat(w); s.trust = 90; s.aim!.n = 40; s.aim!.sum = 3200; s.aim!.want = 1; s.aim!.by = w.date; w.inbox = []; resultsDay(w);
    return { w, s, c: w.inbox.find((x) => x.def === 'goal')! };
  };
  it('says what every choice brings, and the first one is marketing', () => {
    const { w, c } = won(1), v = viewCard(w, c); expect(v.choices[0]!.label).toMatch(/advert/); for (const x of v.choices) expect(x.hint).toBeTruthy(); expect(JSON.stringify(v)).not.toMatch(/Lessons end|NaN|undefined/);
  });
  it('posts the result at once, once, and it can go in adverts', () => {
    let yes = 0, stay = 0;
    for (let i = 1; i < 40; i++) { const { w, s, c } = won(i), r = decide(w, c.id, 'story').world, o = outcomes(r)[0]!; if (o.share === 'yes') { yes++; expect(o.posted).toBe(w.date); expect(r.business.audience).toBeGreaterThan(w.business.audience); expect(shareable(r)).toHaveLength(1); } else expect(o.posted).toBeUndefined(); if (r.students.find((x) => x.id === s.id)!.status === 'active') stay++; }
    expect(yes).toBeGreaterThan(15); expect(stay).toBeGreaterThan(2); expect(stay).toBeLessThan(39);
  });
  it('is not asked twice', () => { const { w, c } = won(2); outcomes(w)[0]!.share = 'no'; expect(viewCard(w, c).choices[0]!.locked).toBeTruthy(); });
});
