import { describe, expect, it } from 'vitest';
import { EVENTS } from '../src/data/events';
import { viewCard, decide } from '../src/engine/cards';
import { cash, clone, newId } from '../src/engine/core';
import { addDays } from '../src/engine/dates';
import { projectDay, running } from '../src/engine/meeting';
import { tick } from '../src/engine/sim';
import type { World } from '../src/engine/types';
import { rich } from './late';

const open = (id: string, seed = 1): World => { const w = rich(seed); w.inbox = [{ id: newId(w), def: id, date: w.date, ctx: ['bd_weak', 'bd_full'].includes(id) ? { wid: w.staff.find((s) => s.role === 'manager')!.id } : id === 'bd_star' ? { wid: w.staff.find((s) => s.role === 'teacher')!.id } : {}, causes: [] }]; return w; };
const go = (w: World, id: string) => decide(w, w.inbox[0]!.id, id).world;
const view = (w: World) => viewCard(w, w.inbox[0]!);
const begun = (seed = 1) => { const w = go(open('bd_weak', seed), 'give'); return go(w, view(w).choices.find((c) => /^w[1-9]/.test(c.id) && !c.locked)!.id); };
const step = (w0: World) => { const w = clone(w0); w.date = w.projects![0]!.next; w.scheduled = w.scheduled.filter((s) => s.def !== 'sys:project'); projectDay(w, w.projects![0]!.id); return w; };

describe('a meeting', () => {
  it('lets you ask two questions, on the same card, and the answers stay with the plans', () => {
    let w = open('bd_weak'); expect(view(w).asks!.length).toBeGreaterThan(1); const id = w.inbox[0]!.id;
    w = go(w, 'ask:risk'); expect(w.inbox[0]!.id).toBe(id); expect(view(w).choices[0]!.hint).toMatch(/Works \d+ times in 100/); expect(view(w).choices[0]!.hint).not.toContain('Not certain');
    w = go(w, view(w).asks![0]!.id); expect(view(w).asks).toEqual([]); expect(() => go(w, 'ask:team')).toThrow();
  });
  it('asks who runs it, and you can go back without losing what you know', () => {
    let w = go(go(open('bd_weak'), 'ask:risk'), 'give'); expect(view(w).title).toBe('Who runs it?'); expect(cash(w)).toBe(cash(rich()));
    w = go(w, 'back'); expect(w.inbox[0]!.def).toBe('bd_weak'); expect(view(w).choices[0]!.hint).toMatch(/Works/);
  });
  it('costs money at the start, reports from halfway, and only then ends', () => {
    const a = open('bd_weak'); let w = begun(); expect(cash(w)).toBeLessThan(cash(a)); expect(running(w)).toHaveLength(1);
    expect(viewCard(open('bd_weak'), open('bd_weak').inbox[0]!).choices).toHaveLength(3);
    w = step(w); expect(w.inbox[0]!.def).toBe('project'); w = go(w, 'wait'); w = step(w); expect(w.inbox[0]!.def).toBe('projectEnd'); expect(w.projects).toBeUndefined(); w = go(w, 'ok'); expect(w.inbox).toEqual([]);
  });
  it('one person runs one plan at a time', () => {
    const w = begun(), who = w.projects![0]!.who; w.inbox = open('bd_kids').inbox; const x = go(w, 'kids'); expect(view(x).choices.find((c) => c.id === `w${who}`)?.locked ?? 'Busy').toMatch(/Busy/);
  });
  it('stopping costs nothing more, and helping makes success more likely', () => {
    let stopped = 0; const won = { help: 0, wait: 0 }, n = 120;
    for (let i = 1; i <= n; i++) {
      const w = step(begun(1)); w.projects![0]!.trouble = true; w.rng = i * 7919;
      if (i === 1) { const s = go(w, 'stop'); expect(cash(s)).toBe(cash(w)); expect(s.projects).toBeUndefined(); stopped++; }
      for (const k of ['help', 'wait'] as const) { const e = step(go(w, k)); won[k] += Number(e.inbox[0]!.ctx.good); }
    }
    expect(stopped).toBe(1); expect(won.help).toBeGreaterThan(won.wait + n * 0.08);
  }, 20_000);
  it('goes on when the person leaves, and in a career that runs by itself', () => {
    let w = begun(); const who = w.projects![0]!.who; w.staff = w.staff.filter((s) => s.id !== who); w = step(w); expect(w.projects![0]!.trouble).toBe(true); expect(view(w).choices.length).toBeGreaterThan(1);
    w = begun(2); let seen = 0; const end = addDays(w.date, 90); while (w.date < end) { const c = w.inbox[0]; if (c) { if (c.def.startsWith('project')) seen++; w = go(w, view(w).choices.find((x) => !x.locked && x.id !== 'back')!.id); } else { w = clone(w); tick(w); } } expect(seen).toBeGreaterThanOrEqual(2);
  });
  it('every plan somebody can run works from start to end', () => {
    for (const e of EVENTS.filter((x) => x.board && !x.followUp)) for (const c of e.choices.filter((x) => x.run)) {
      let w = go(open(e.id), c.id); w = go(w, 'w0'); w = go(step(w), 'wait'); w = step(w); const v = view(w); expect(v.title + v.body + JSON.stringify(v.facts).replace(/[[\]"]/g, ''), e.id).not.toMatch(/[{}]/); expect(Number.isInteger(cash(w))).toBe(true); expect(w.commitments.some((k) => k.label === c.label)).toBe(false);
    }
  });
});
