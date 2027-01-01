/**
 * Start online, move to class later. A small group begins online at a lower price, and moves to class at the full price
 * when it is big enough. After a month a group that is nearly full moves anyway, and smaller ones may choose.
 */
import type { Card, CardView, ChoiceView, Group, Result, World } from './types';
import { addToFactor, allSites, clamp, districtName, earlyAt, fullPrice, groupMax, groupName, log, membersOf, money, num, openGroups, roomBusy, roomCostAt, siteOf, sitesOf } from './core';
import { addDays, daysBetween } from './dates';
import { groupMoney } from './advice';
import { handled, mayPlace } from './auto';
import { roll } from './effects';
import { enter, mergeTargets, moveMods, setGroupPlace } from './places';
import { addCard, closeEmpty, studentLeaves } from './sim';
import { settle } from './solo';

const many = (n: number) => `${n} ${n === 1 ? 'student' : 'students'}`;
/** So many are sure of a class after a month. */
export const sureAt = (w: World) => Math.min(num(w, 'early.sure'), earlyAt(w));
/** Your places that are free then and big enough, the cheapest first. */
const rooms = (w: World, g: Group) => allSites(w).filter((at) => membersOf(w, g.id).length <= groupMax(w, 'room', at) && !roomBusy(w, { ...g, slot: g.slot ?? 0 }, at, g.id)).sort((a, b) => roomCostAt(w, a) - roomCostAt(w, b));
const isDue = (w: World, g: Group) => !!g.start?.by && g.start.by <= w.date;

/** Once a day: has a group grown enough, or is its month over? */
export function earlyDay(w: World) {
  if (!w.real) return;
  for (const g of openGroups(w)) {
    if (!g.start || g.place !== 'online' || w.inbox.some((c) => c.ctx.gid === g.id)) continue;
    const n = membersOf(w, g.id).length, due = isDue(w, g), big = n >= earlyAt(w);
    if (!n || !(due || (big && !(g.start.later && g.start.later > w.date)))) continue;
    const sure = big || n >= sureAt(w), rep = mayPlace(w);
    if (rep && sure && rooms(w, g).length) { const name = groupName(w, g); setGroupPlace(w, g, 'room', 'Your account rep', rooms(w, g)[0]); handled(w, 'room', false, `${name}: moved to class, as promised`); }
    else if (rep && !sure) { const name = groupName(w, g); letChoose(w, g); handled(w, 'move', false, `${name}: only ${n} after a month, so each of them chose`); }
    else addCard(w, sure ? 'earlyMove' : 'earlyShort', { gid: g.id }, [{ label: big ? `${many(n)} in the group` : 'The month is over' }]);
  }
}

/** Every student in a group that stayed small: another class, online as before, or the money back. */
export function letChoose(w: World, g: Group): string {
  const moved: string[] = [], stay: string[] = [], gone: string[] = [];
  for (const s of membersOf(w, g.id).slice()) {
    const to = mergeTargets(w, g, 1).find((x) => x.to.place === 'room')?.to;
    if (to) { const r = roll(w, 0.72, moveMods(w, s, { part: to.part, place: to.place, at: to.at, teacher: to.teacher, gid: to.id }, 'plain')); s.movedAsk = w.date; if (r.ok) { enter(w, s, to.id); moved.push(s.name); log(w, 'students', `${s.name} changed group`, { detail: 'Their online group stayed small.', causes: r.causes }); continue; } }
    const r = roll(w, 0.66, [{ label: s.onlineOk ? 'Online suits them' : 'They were waiting for a class', add: s.onlineOk ? 0.25 : -0.08 }, { label: 'How they feel about the lessons', add: (s.satisfaction - 62) * 0.01 }, { label: 'How much they trust you', add: (s.trust - 50) * 0.006 }]);
    if (r.ok) { stay.push(s.name); s.trust = clamp(s.trust + 3); continue; }
    gone.push(s.name); settle(w, s, 1, true); studentLeaves(w, s, r.causes, 'Their group stayed too small, and they took their money back.');
  }
  if (!g.closedOn) { g.start = {}; closeEmpty(w); }
  return [moved.length && `To another class: ${moved.join(', ')}.`, stay.length && `Still online: ${stay.join(', ')}.`, gone.length && `Money back: ${gone.join(', ')}.`].filter(Boolean).join(' ');
}
function breakPromise(w: World, g: Group) {
  g.start = {}; w.brokeOn = w.date; w.business.reputation = clamp(w.business.reputation - 2);
  for (const s of membersOf(w, g.id)) { addToFactor(s, 'You promised a class and did not move', -12); s.trust = clamp(s.trust - 15); }
  log(w, 'space', 'You broke your promise of a class', { detail: `${groupName(w, g)}. New people trust the offer less for a year.`, major: true, tone: 'bad' });
}

const groupOf = (w: World, c: Card) => w.groups.find((g) => g.id === c.ctx.gid && !g.closedOn && g.start && g.place === 'online');
const GONE: CardView = { dept: 'space', title: 'That group has changed', body: 'There is nothing to decide any more.', choices: [{ id: 'ok', label: 'Carry on' }] };
function roomChoices(w: World, g: Group, label: string): ChoiceView[] {
  const l = rooms(w, g).slice(0, 3);
  if (!l.length) return [{ id: 'none', label, locked: membersOf(w, g.id).length > Math.max(...allSites(w).map((at) => groupMax(w, 'room', at))) ? 'Your place is too small' : 'Your room is taken then' }];
  return l.map((at) => { const left = groupMoney(w, { id: g.id, place: 'room', teacher: g.teacher, at }).left; return { id: `room:${at ?? ''}`, label: `${label}${sitesOf(w).length ? `, ${districtName(siteOf(w, at).base)}` : ''}`, hint: `${left < 0 ? `Loses ${money(-left)}` : `Leaves you ${money(left)}`} a month` }; });
}
const stats = (w: World, g: Group): [string, string][] => { const m = membersOf(w, g.id), full = m.reduce((n, s) => n + fullPrice(s), 0); return [['Students', String(m.length)], ['Online', money(m.reduce((n, s) => n + s.price, 0))], ['In class', money(full)]]; };
const wait = (g: Group): ChoiceView[] => (g.start?.more ? [] : [{ id: 'more', label: 'Ask for two more weeks', hint: 'They trust you a little less' }]);
const BREAK: ChoiceView = { id: 'break', label: 'Stay online and say nothing', hint: 'You break your promise' };

function resolve(w: World, c: Card, id: string): Result {
  const g = groupOf(w, c), none: Result = { title: '', text: '', causes: [] }; if (!g) return none;
  if (id.startsWith('room:')) {
    const at = Number(id.slice(5)) || undefined, gone = setGroupPlace(w, g, 'room', 'You', at);
    return { title: g.closedOn ? 'Nobody came to class' : 'You move to class', text: gone.length ? `${gone.join(', ')} did not want to come to class and left.` : 'Everybody comes along. The full price starts with their next payment.', causes: [], tone: g.closedOn ? 'bad' : 'good' };
  }
  if (id === 'ask') return { title: 'Each of them chose', text: letChoose(w, g), causes: [], tone: 'good' };
  if (id === 'later') { g.start!.later = addDays(w.date, 14); return none; }
  if (id === 'more') { g.start = { by: addDays(w.date, 14), more: true, later: addDays(w.date, 14) }; for (const s of membersOf(w, g.id)) { s.trust = clamp(s.trust - 5); addToFactor(s, 'The class starts later than you said', -3); } return { title: 'Two more weeks', text: '“All right. But then a real class, please.”', causes: [] }; }
  if (id === 'break') { breakPromise(w, g); return { title: 'They notice', text: '“You said one month.”', causes: [], tone: 'bad' }; }
  return none;
}
export const EARLY_CARDS: Record<string, { view(w: World, c: Card): CardView; resolve(w: World, c: Card, id: string): Result }> = {
  earlyMove: {
    view(w, c) {
      const g = groupOf(w, c); if (!g) return GONE; const due = isDue(w, g);
      return { dept: 'space', title: due ? 'You promised a class' : 'Enough people for a class', body: groupName(w, g), stats: stats(w, g), choices: [...roomChoices(w, g, 'Move to class'), ...(due ? [...wait(g), BREAK] : [{ id: 'later', label: 'Not yet', hint: 'You get asked again in two weeks' }])] };
    }, resolve,
  },
  earlyShort: {
    view(w, c) {
      const g = groupOf(w, c); if (!g) return GONE; const n = membersOf(w, g.id).length;
      return { dept: 'space', title: `Only ${many(n)} after a month`, body: 'You promised a choice: another group, online as before, or their money back.', stats: stats(w, g), choices: [{ id: 'ask', label: 'Let each of them choose', hint: 'You keep your word' }, ...roomChoices(w, g, 'Move to class anyway'), ...wait(g), BREAK] };
    }, resolve,
  },
};
/** What a group that began online says about itself. */
export const earlyNote = (w: World, g: Group) => (!g.start ? undefined : `Class from ${many(earlyAt(w))}${g.start.by ? `, or after ${daysBetween(w.date, g.start.by) > 0 ? `${daysBetween(w.date, g.start.by)} days` : 'today'} with ${sureAt(w)}` : ''}`);
