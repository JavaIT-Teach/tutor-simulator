import { describe, expect, it } from 'vitest';
import { arrange } from '../src/engine/arrange';
import { cash, membersOf, monthlyPicture, openGroups, ownRent, sitesOf, spotTaken } from '../src/engine/core';
import { movePlace, moveGroup, placeBlock } from '../src/engine/cards';
import { addDays } from '../src/engine/dates';
import { placesFor } from '../src/engine/places';
import { exportSave, importSave } from '../src/engine/save';
import { enquiryRate, joinGroup, newLead, tick } from '../src/engine/sim';
import { closeSite, openSite, siteAdvice, siteBlock, siteCost, siteMoney } from '../src/engine/sites';
import type { Student, World } from '../src/engine/types';
import { world } from './helpers';

const free = (seed = 1): World => { const w = world({ hasJob: false, savings: 90_000_000 }, seed); w.business.registeredOn = w.date; return w; };
const helper = (w: World) => { w.staff.push({ id: w.nextId++, name: 'Dana Omarova', role: 'assistant', from: w.date, wage: 1_500_000, owed: 0, skill: 60, warm: 60, loyal: 60, mood: 70, about: 'x', minutes: 0 }); return w; };
const person = (w: World, o: Partial<Student> = {}) => Object.assign(newLead(w, 'x'), { level: 2, part: 'evening', onlineOk: true, trust: 95, price: 700_000, district: 'sergeli', status: 'waiting', waitingSince: w.date, ...o } as Partial<Student>);
const group = (w: World, id: number, n: number, o: Partial<Student> = {}) => { w.groups.push({ id, pattern: 'A', part: 'evening', slot: 0, place: 'room', openedOn: w.date, roomOwed: 0, lessons: 0 }); for (let i = 0; i < n; i++) joinGroup(w, person(w, o), id); return w.groups.at(-1)!; };
const ready = (n = 5) => { const w = helper(free()); group(w, 901, n); return w; };

describe('another location', () => {
  it('needs one student and one account rep, and nothing else', () => {
    const w = free(); expect(siteBlock(w, 'own', 'sergeli')).toContain('student'); group(w, 901, 1); expect(siteBlock(w, 'own', 'sergeli')).toContain('account rep');
    helper(w); expect(siteBlock(w, 'own', 'sergeli')).toBeUndefined(); expect(siteBlock(w, 'own', w.business.base)).toContain('already');
    expect(openSite(free(), 'own', 'sergeli').world.sites).toBeUndefined();
  });
  it('costs what it says, and has its own rent', () => {
    const w = ready(), x = openSite(w, 'own', 'sergeli').world; expect(cash(w) - cash(x)).toBe(siteCost(w, 'own', 'sergeli')); expect(sitesOf(x)).toHaveLength(1); expect(x.business.base).toBe('mirzo');
    expect(monthlyPicture(x).room - monthlyPicture(w).room).toBe(ownRent(w, 'sergeli')); x.date = '2027-01-31'; x.inbox = []; tick(x); expect(x.ledger.some((e) => e.note.startsWith('Rent, '))).toBe(true);
  });
  it('gives you a second room at the same hour, but not a second you', () => {
    let w = ready(); w.business.space = 'own'; w = openSite(w, 'own', 'sergeli').world; const at = sitesOf(w)[0]!.id, s = { pattern: 'A', part: 'evening', slot: 0 } as const;
    expect(spotTaken(w, s, 5, 'room')).toBe('room'); expect(spotTaken(w, s, 5, 'room', at)).toBeUndefined(); expect(spotTaken(w, s, undefined, 'room', at)).toBe('teacher');
  });
  it('the assistant takes a group there when it is closer and cheaper', () => {
    const w = openSite(ready(), 'own', 'sergeli').world, at = sitesOf(w)[0]!.id; arrange(w); expect(w.groups[0]!.at).toBe(at); expect(siteMoney(w, at).students).toBe(5); expect(siteMoney(w).groups).toBe(0);
  });
  it('offers new people a place there', () => { const w = openSite(ready(), 'cowork', 'sergeli').world, at = sitesOf(w)[0]!.id; expect(placesFor(w, person(w)).some((p) => p.at === at && p.id.endsWith(`:${at}`))).toBe(true); });
  it('brings new people only when a group meets there', () => {
    let w = openSite(ready(), 'cowork', 'sergeli').world; const add = () => enquiryRate(w).parts.find((p) => p.label.includes('other places'))!.add; expect(add()).toBe(0); w = moveGroup(w, 901, 'room', sitesOf(w)[0]!.id); expect(add()).toBeGreaterThan(0);
  });
  it('closing keeps the groups, and the deposit only at the end', () => {
    let w = openSite(ready(), 'own', 'sergeli').world; const at = sitesOf(w)[0]!.id; w = moveGroup(w, 901, 'room', at); expect(cash(closeSite(w, at))).toBe(cash(w)); w.date = addDays(w.date, 200);
    const x = closeSite(w, at); expect(cash(x) - cash(w)).toBe(ownRent(w, 'sergeli')); expect(sitesOf(x)).toHaveLength(0); expect(openGroups(x)[0]!.at).toBeUndefined(); expect(membersOf(x, 901)).toHaveLength(5);
  });
  it('one location in each district', () => { const w = openSite(ready(), 'cowork', 'sergeli').world; expect(placeBlock(w, 'cowork', 'sergeli')).toContain('another'); expect(movePlace(w, 'cowork', 'sergeli').business.base).toBe('mirzo'); });
  it('says if it is a good idea', () => {
    const w = ready(); expect(siteAdvice(w, 'own', 'sergeli').tone).not.toBe('good'); for (let i = 0; i < 12; i++) person(w); expect(siteAdvice(w, 'own', 'sergeli').tone).toBe('good');
    const poor = ready(); poor.ledger[0]!.amount = 1_000_000; expect(siteAdvice(poor, 'own', 'sergeli').tone).toBe('bad');
  });
  it('is saved', () => { const w = openSite(ready(), 'own', 'sergeli').world; expect(importSave(exportSave(w)).sites).toEqual(w.sites); });
});
