import { describe, expect, it } from 'vitest';
import { EVENTS } from '../src/data/events';
import { DUTIES } from '../src/data/duties';
import { setLeave } from '../src/engine/cards';
import { cash } from '../src/engine/core';
import { addDays } from '../src/engine/dates';
import { onDuty, solve } from '../src/engine/duty';
import { newCard } from '../src/engine/sim';
import { handOver } from '../src/engine/team';
import type { Role, Staff, World } from '../src/engine/types';
import { world } from './helpers';

const team = (w: World, role: Role, o: Partial<Staff> = {}) => { const s: Staff = { id: w.nextId++, name: `${role} Person`, role, from: w.date, wage: 1_000_000, owed: 0, skill: 95, warm: 95, loyal: 60, mood: 70, minutes: 0, about: '', papers: 'full', ...o }; w.staff.push(s); return s; };
const start = (seed = 3) => { const w = world({ hasJob: false, savings: 100_000_000 }, seed); w.inbox = []; return w; };
const internet = (w: World) => newCard(w, 'power_cut', {}, []);

describe('small daily problems', () => {
  it('every duty names a real event, real choices, and no big decision', () => {
    for (const [id, d] of Object.entries(DUTIES)) { const e = EVENTS.find((x) => x.id === id)!; expect(e, id).toBeTruthy(); expect(e.major, id).toBeFalsy(); for (const c of [d.does, d.slip]) expect(e.choices.some((x) => x.id === c), `${id} ${c}`).toBe(true); expect(d.does).not.toBe(d.slip); }
  });
  it('the branch manager deals with the internet: it costs money, not your energy', () => {
    const w = start(); team(w, 'manager'); const c = cash(w), e = w.me.energy; expect(solve(w, internet(w))).toBe(true);
    expect(cash(w)).toBeLessThan(c); expect(w.me.energy).toBe(e); expect(w.inbox).toHaveLength(0); expect(w.handled!.at(-1)!.k).toBe('daily'); expect(w.log.at(-1)!.detail).toContain('manager took care of it');
  });
  it('stays with you without a manager, on their day off, without money, or if you say so', () => {
    const w = start(); expect(solve(w, internet(w))).toBe(false); const x = team(w, 'manager'); x.offUntil = addDays(w.date, 2); expect(solve(w, internet(w))).toBe(false);
    delete x.offUntil; expect(onDuty(setLeave(w, { daily: false }), internet(w))).toBeUndefined(); const poor = world({ hasJob: false, savings: 0 }, 3); team(poor, 'manager'); expect(solve(poor, internet(poor))).toBe(false);
  });
  it('a weak manager slips more often', () => {
    const bad = (skill: number) => { let n = 0; for (let i = 0; i < 80; i++) { const w = start(i + 1); team(w, 'manager', { skill, warm: skill }); solve(w, internet(w)); if (w.handled!.at(-1)!.bad) n++; } return n; };
    expect(bad(20)).toBeGreaterThan(bad(95) + 10);
  });
  it('nobody decides about themselves, and big chances stay yours', () => {
    const w = start(), hr = team(w, 'hr'); expect(onDuty(w, newCard(w, 'team_rival', { wid: hr.id }, []))).toBeUndefined(); const m = team(w, 'manager'); expect(onDuty(w, newCard(w, 'lead_water', { wid: m.id }, []))).toBe(m);
    for (const r of ['assistant', 'teacher', 'marketing', 'finance', 'head'] as const) team(w, r); for (const id of ['bad_post', 'grant', 'company_enquiry', 'rent_up', 'wedding']) expect(onDuty(w, newCard(w, id, {}, [])), id).toBeUndefined();
  });
  it('a card that is already on your table goes to them when the game opens', () => { const w = start(); w.inbox = [internet(w)]; expect(handOver(w)).toBe(w); team(w, 'manager'); expect(handOver(w).inbox).toHaveLength(0); expect(w.inbox).toHaveLength(1); });
});
