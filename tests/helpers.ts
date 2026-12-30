import { expect } from 'vitest';
import { addDays } from '../src/engine/dates';
import { DISTRICTS, activeStudents, canTeach, cash, freeSpot, isRegistered, openGroups, rand } from '../src/engine/core';
import { CHANNELS, campaignBlock } from '../src/engine/market';
import { SPACES, launch, movePlace, placeBlock, setThanks, askRaise, canCheckIn, checkIn, decide, giveNotice, meetContact, meetingBlock, raiseGroup, register, setPlan, viewCard } from '../src/engine/cards';
import { EVENTS } from '../src/data/events';
import { askMove, openGroup, placesFor, starters } from '../src/engine/places';
import { ACTS, CONDS, TASKS, WAITS, type TaskId } from '../src/data/sops';
import { pickVersion, saveSop, switchSop } from '../src/engine/sop';
import { assign, hireBlock, letGo, lookFor, offers, payMore } from '../src/engine/staff';
import { KINDS, aheadBlock, bankBlock, buyKit, findMoney, payOff, sendNotice, setAgreement, setFiles, setPaper, setReceipts } from '../src/engine/office';
import type { Setup, Step, World } from '../src/engine/types';
import { newWorld, runToNext } from '../src/engine/sim';
export const SETUP: Setup = {
  name: '', startDate: '2027-01-01', yearsTeaching: 3, monthlyExpenses: 5_000_001, savings: 8_000_000, hasJob: true, salary: 6_000_000, jobHours: 40,
  busyParts: ['morning', 'afternoon'], noticeAmount: 14, noticeUnit: 'days', privateWork: 'noPaidWork', employerStudents: 'banned', price: 700_000, lessonMinutes: 90, lessonsPerWeek: 3,
};
export const world = (o: Partial<Setup> = {}, seed = 7): World => newWorld({ ...SETUP, ...o }, seed);

/** Play by picking a random open choice, using a random source separate from the game's own. */
export function autoplay(w: World, days: number, seed: number, check?: (w: World) => void): World {
  const r = { rng: seed } as World;
  const end = addDays(w.date, days);
  let guard = 0;
  while (w.date < end) {
    if (++guard > days * 20) throw new Error('stuck');
    if (w.inbox.length) {
      const c = w.inbox[0]!;
      const open = viewCard(w, c).choices.filter((x) => !x.locked);
      expect(open.length, `dead end in ${c.def}`).toBeGreaterThan(0);
      w = decide(w, c.id, open[Math.floor(rand(r) * open.length)]!.id).world;
    } else {
      if (w.job.status === 'employed' && rand(r) < (seed % 4 ? 0.03 : 0.003)) w = giveNotice(w);
      if (!w.business.registeredOn && rand(r) < 0.1) w = register(w);
      if (rand(r) < 0.05) w = setPlan(w, { prep: Math.floor(rand(r) * 15), outreach: Math.floor(rand(r) * 15), family: Math.floor(rand(r) * 15) });
      if (rand(r) < 0.06) { const ch = CHANNELS[Math.floor(rand(r) * CHANNELS.length)]!, d = DISTRICTS[Math.floor(rand(r) * 12)]!.id, b = ch.tiers[Math.floor(rand(r) * 3)]!; if (!campaignBlock(w, ch, d, b)) w = launch(w, ch.id, d, b); }
      if (rand(r) < 0.02) { const sp = SPACES[Math.floor(rand(r) * 4)]!.id, d = DISTRICTS[Math.floor(rand(r) * 12)]!.id; if (!placeBlock(w, sp, d)) w = movePlace(w, sp, d); }
      if (rand(r) < 0.03) w = setThanks(w, [0, 70_000, 150_000][Math.floor(rand(r) * 3)]!);
      // papers, things, debts
      if (rand(r) < 0.02) w = [() => buyKit(w, KINDS[Math.floor(rand(r) * KINDS.length)]!.id, ['used', 'plain', 'good'][Math.floor(rand(r) * 3)]!), () => setPaper(w, Math.floor(rand(r) * 3) as 0), () => setReceipts(w), () => sendNotice(w), () => setAgreement(w, (['none', 'short', 'strict'] as const)[Math.floor(rand(r) * 3)]!), () => setFiles(w, rand(r) < 0.5 ? 'me' : 'accountant'), () => (bankBlock(w) ? w : findMoney(w, 'bank').world), () => (aheadBlock(w) ? w : findMoney(w, 'ahead').world), () => (w.debts[0] ? payOff(w, w.debts[0].id) : w)][Math.floor(rand(r) * 9)]!();
      // a team that follows random steps
      if (rand(r) < 0.04 && !hireBlock(w) && w.staff.length < 4) { const role = rand(r) < 0.5 ? 'assistant' : 'teacher'; w = lookFor(w, role, offers(w, role)[Math.floor(rand(r) * 3)]!); }
      if (rand(r) < 0.04) { const t = TASKS[Math.floor(rand(r) * TASKS.length)]!.id; w = switchSop(saveSop(w, t, randomSteps(r, t)), t, true); }
      if (rand(r) < 0.01) { const t = TASKS[Math.floor(rand(r) * TASKS.length)]!.id, v = w.sops[t]?.versions; if (v) w = pickVersion(w, t, v[0]!.n); }
      if (w.staff.length && rand(r) < 0.03) { const x = w.staff[Math.floor(rand(r) * w.staff.length)]!, k = rand(r), g = openGroups(w); if (k < 0.25) w = letGo(w, x.id); else if (k < 0.5) w = payMore(w, x.id, 10); else if (x.role === 'teacher' && g.length) w = assign(w, g[Math.floor(rand(r) * g.length)]!.id, x.id); }
      const act = activeStudents(w), s = act[Math.floor(rand(r) * act.length)];
      if (s && canCheckIn(w, s)) {
        const x = rand(r);
        if (x < 0.1) w = checkIn(w, s.id).world;
        else if (x < 0.17) w = askRaise(w, s.id, 10 + Math.floor(rand(r) * 3) * 10);
        else if (x < 0.19) w = raiseGroup(w, s.groupId!, 10);
        else if (x < 0.22) { const p = placesFor(w, s); if (p.length) w = askMove(w, s.id, p[Math.floor(rand(r) * p.length)]!.id, (['plain', 'why', 'gift'] as const)[Math.floor(rand(r) * 3)]!).world; }
      }
      // open a group on purpose
      if (canTeach(w) && isRegistered(w) && rand(r) < 0.05) { const part = (['morning', 'afternoon', 'evening'] as const)[Math.floor(rand(r) * 3)]!, place = rand(r) < 0.6 ? 'room' : 'online', spot = freeSpot(w, part, undefined, place); if (spot) { const g = { spot, place } as const; w = openGroup(w, g, starters(w, g).slice(0, 5).map((x) => x.s.id)).world; } }
      const c = w.contacts.find((y) => !meetingBlock(w, y));
      if (c && !w.inbox.length && rand(r) < 0.3) w = meetContact(w, c.id);
      w = runToNext(w);
    }
    check?.(w);
  }
  return w;
}


const OWN = 'Tell them a story about the city';
/** Any mix of blocks the editor allows. */
export function randomSteps(r: World, t: TaskId, id = { n: 0 }, deep = 0): Step[] {
  const acts = ACTS.filter((a) => a.tasks.includes(t)), conds = CONDS.filter((c) => c.tasks.includes(t));
  return Array.from({ length: 1 + Math.floor(rand(r) * (deep ? 3 : 7)) }, (): Step => {
    const k = rand(r), n = ++id.n;
    if (k < 0.18 && deep < 2) return { id: n, t: 'if', c: conds[Math.floor(rand(r) * conds.length)]!.id, yes: randomSteps(r, t, id, deep + 1), no: rand(r) < 0.5 ? [] : randomSteps(r, t, id, deep + 1) };
    if (k < 0.28) return { id: n, t: 'wait', days: WAITS[Math.floor(rand(r) * WAITS.length)]! };
    const a = acts[Math.floor(rand(r) * acts.length)]!.id, x = rand(r);
    // the player's own words: some reviewed, some still waiting
    if (x < 0.15) return { id: n, t: 'do', a: x < 0.07 ? a : '', text: rand(r) < 0.6 ? OWN : 'Words nobody has read' };
    return { id: n, t: 'do', a };
  });
}

const reviewedOwn = (w: World): World => ({ ...w, feed: { ...w.feed, steps: TASKS.map((t) => ({ task: t.id, kind: 'do' as const, text: OWN, min: 5, fx: [[3], [-6, 'quick']] as [number, string?][], reason: 'Test.' })) } });
/** Ten three-year careers in different conditions, checked after every step. */
export function longCareers(shard: number) {
  const seen = new Set<string>(); let joined = 0;
  for (let i = shard * 10; i < shard * 10 + 10; i++) {
    let checked = 0;
    const w = autoplay(reviewedOwn(world({ hasJob: i % 2 === 0, privateWork: (['allowed', 'noPaidWork', 'noWorkNoAds'] as const)[i % 3]!, startDate: `2027-0${(i % 9) + 1}-28` }, i * 97)), 1100, i, (x) => {
      for (const v of [x.me.energy, x.me.health, x.me.family, x.business.reputation, x.business.curriculum]) if (!(v >= 0 && v <= 100)) throw new Error(`out of range: ${v}`);
      if (!Number.isInteger(cash(x))) throw new Error('cash is not whole');
      for (; checked < x.ledger.length; checked++) if (!Number.isInteger(x.ledger[checked]!.amount)) throw new Error('not whole sum');
      if (!canTeach(x) && activeStudents(x).length) throw new Error('taught against the contract');
      const slots = openGroups(x).filter((g) => g.teacher !== -1).map((g) => `${g.pattern}${g.part}${g.slot ?? 0}${g.teacher ?? 0}`);
      if (new Set(slots).size !== slots.length) throw new Error('double booking');
      for (const v of Object.values(x.standing)) if (!(v >= 0 && v <= 100)) throw new Error('standing out of range');
      for (const r of x.rivals) if (!(r.price > 0) || !(r.strength >= 0 && r.strength <= 100)) throw new Error('broken rival');
      if (!!x.business.lease !== (x.business.space === 'own')) throw new Error('lease without a room');
      for (const m of x.staff) if (!(m.mood >= 0 && m.mood <= 100) || !Number.isInteger(m.owed) || !Number.isInteger(m.wage)) throw new Error('broken staff');
      for (const g of openGroups(x)) if (g.teacher && g.teacher !== -1 && !x.staff.some((m) => m.id === g.teacher)) throw new Error('a group with a teacher who is gone');
      for (const d of x.debts) if (!(d.left > 0) || !Number.isInteger(d.left) || !Number.isInteger(d.monthly)) throw new Error('broken debt');
      for (const k of x.kit) if (!(k.wear >= 0 && k.wear <= 100)) throw new Error('broken thing');
      if (x.runs.some((k) => k.state === 'open' && k.on < x.date)) throw new Error('work was forgotten');
      for (const p of Object.values(x.sops)) for (const v of p.versions) if (v.runs < v.ok + v.failed + v.passed) throw new Error('results do not add up');
      if (x.talks.length > 1) throw new Error('two conversations at once');
      if (x.talks.length !== x.inbox.filter((c) => c.def === 'talk').length) throw new Error('a conversation was lost');
      for (const s of x.students) if (!(s.progress >= 0 && s.progress <= 100) || !Number.isInteger(s.price) || (!s.adult && !s.parent)) throw new Error('broken student');
    });
    Object.keys(w.seen).forEach((k) => seen.add(k));
    joined += w.log.filter((l) => l.title.endsWith(' joined')).length;
    expect(w.log.filter((l) => l.major && l.title.endsWith(' left')).every((l) => l.causes.length > 0)).toBe(true);
  }
  expect(joined).toBeGreaterThan(40);
  // the usual events must all turn up somewhere in ten careers; rare chains are allowed to miss, and events at the job have their own check in market.test.ts
  const missing = EVENTS.filter((e) => !e.followUp && e.weight >= 10 && !e.staff && !['burnout', 'tutor_poach', 'copied_seen'].includes(e.id) && !(e.when ?? []).some(([m]) => ['employed', 'staff', 'ownRoom', 'onNotice', 'thanks', 'campaigns'].includes(m)) && !seen.has(e.id)).map((e) => e.id);
  expect(missing).toEqual([]);
}
