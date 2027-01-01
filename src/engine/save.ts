import { cleanLife } from './life';
import type { Cause, World } from './types';
import { ASSUMPTIONS, PARTS, log, working } from './core';
import { newRivals, viaOf } from './market';
import { DISTRICTS, SPACES, dist } from './core';
import { meet, newMind, newParent } from './people';
import { validDate } from './dates';
import { viewCard } from './cards';
import { tidy, untidy } from './tidy';
import { giveFaces, isFace } from './faces';

const MARK = 'tutor-simulator-save';
export const exportSave = (w: World) => JSON.stringify({ app: MARK, schema: w.schema, world: w });

/** Version 6 took the step-by-step instructions out. Work that was half done goes back to the player, and jobs the player had switched off stay with them. */
function dropSteps(w: World) {
  const old = w as World & { sops?: Record<string, { on?: boolean }>; runs?: { state: string; task: string; sid?: number; eid?: number; ctx?: Record<string, string | number>; causes?: Cause[] }[]; asked?: unknown };
  const role = (r: string) => w.staff.some((s) => s.role === r), off = (t: string) => !old.sops?.[t]?.on;
  if (role('assistant')) w.leave = { ...w.leave, ...(off('enquiry') && { enquiry: false, place: false }), ...(off('leaving') && { leaving: false }) };
  if (role('teacher') && off('trial')) w.leave = { ...w.leave, trial: false };
  const gone = new Set(['sopFailed', 'missing', 'sys:nudge', 'sys:promise']), idle = (c: { def: string; ctx: Record<string, string | number> }) => c.def === 'firstDay' && w.staff.some((s) => s.id === c.ctx.wid && s.role === 'assistant');
  w.inbox = w.inbox.filter((c) => !gone.has(c.def) && !idle(c)); w.scheduled = w.scheduled.filter((c) => !gone.has(c.def));
  for (const r of old.runs ?? []) {
    const s = w.students.find((x) => x.id === r.sid), owed = w.ledger.some((e) => e.id === r.eid && !e.paidOn && !e.void);
    if (r.state !== 'open' || !s || s.status === 'left' || w.inbox.some((c) => c.ctx.sid === s.id)) continue;
    if (r.task === 'late' ? owed : r.task === 'leaving' ? s.status === 'active' : ['enquiry', 'trial'].includes(r.task) && s.status === 'lead') w.inbox.push({ id: w.nextId++, def: r.task, date: w.date, ctx: { ...(r.task === 'leaving' && { why: r.ctx?.why ?? 'own' }), sid: s.id, ...(r.eid !== undefined && { eid: r.eid }) }, causes: r.causes ?? [] });
  }
  delete old.sops; delete old.runs; delete old.asked; delete (w.feed as { steps?: unknown } | undefined)?.steps;
}

/** A normal contract for an account rep was 20 hours a week and is 40 now, for twice the pay. Your own numbers for hours or pay stay as they are. */
function goFullTime(w: World) {
  if (w.fullTime) return; w.fullTime = true;
  const own = w.overrides ?? {}; if (own['staff.assistantHours'] !== undefined || own['staff.assistantMonth'] !== undefined) return;
  const now = w.staff.filter((s) => s.role === 'assistant' && !s.hours); for (const s of [...now, ...w.candidates.filter((s) => s.role === 'assistant' && !s.hours)]) s.wage *= 2;
  for (const c of [...w.inbox, ...w.scheduled]) if (c.def === 'applicants' && c.ctx.role === 'assistant' && !c.ctx.hours) c.ctx.wage = Number(c.ctx.wage) * 2;
  if (now.length) log(w, 'team', now.length === 1 ? `${now[0]!.name} works full-time now` : 'Your account reps work full-time now', { detail: '40 hours a week for twice the pay, and room for twice as many students.', major: true });
}

/**
 * Bring a career from an older version up to date. Nothing the player did is changed:
 * people only gain the personality, parents and progress that this version needs.
 */
export function migrate(old: World): World {
  if (old.schema === 6) { if (old.fullTime && !untidy(old) && [...(old.staff ?? []), ...(old.candidates ?? [])].every((s) => isFace(s.face))) return old; const w = structuredClone(old) as World; giveFaces(w); goFullTime(w); if (untidy(w)) tidy(w); return w; }
  const w = structuredClone(old) as World;
  w.contacts ??= []; w.talks ??= [];
  // use a separate random stream, so upgrading does not change the career's own luck
  const luck = w.rng; w.rng = (w.seed ^ 0x5bd1e995) >>> 0;
  const market = ASSUMPTIONS.find((a) => a.id === 'price.market')!.value;
  for (const s of w.students) {
    s.mind ??= newMind(w, s.budget < market * 0.9);
    if (!s.adult) s.parent ??= newParent(w);
    s.progress ??= Math.min(90, 10 + s.attended * 1.1);
  }
  if ((old.schema as number) < 2 && working(w)) { const n = w.log.length; meet(w, 'employer', 0); w.log.length = n; }
  // Stage 3: everyone gets a home district. The base has normal room prices, so costs stay the same.
  w.business.base ??= 'mirzo'; w.business.space ??= 'cowork'; w.business.thanks ??= 0;
  w.campaigns ??= []; w.rivals ??= newRivals(market); w.standing ??= {};
  const near = ['mirzo', 'mirzo', 'yunusabad', 'yashnabad', 'mirabad'];
  for (const s of w.students) { s.district ??= near[s.id % near.length]!; s.via ??= viaOf(s.source); }
  // Stage 4: a team
  w.staff ??= []; w.candidates ??= [];
  // Stage 5: papers, things you teach with, debts. Careers that were running had receipts by default.
  w.law ??= { files: 'me', agreement: 'none', ...(w.business.registeredOn && { receipts: w.business.registeredOn }) }; w.kit ??= [{ id: 0, kind: 'laptop', grade: 'used', on: w.setup.startDate, wear: 35 }]; w.debts ??= []; w.paper ??= 1; w.sold ??= 0;
  w.rng = luck;
  dropSteps(w); giveFaces(w); goFullTime(w);
  w.schema = 6;
  return w;
}

/** Read a save file. Throws a plain-English error instead of loading something broken. */
export function importSave(text: string): World {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error('This file is not a Tutor Simulator save.'); }
  const o = raw as { app?: string; world?: World };
  if (o?.app !== MARK || !o.world) throw new Error('This file is not a Tutor Simulator save.');
  let w = o.world;
  if (![1, 2, 3, 4, 5, 6].includes(w.schema)) throw new Error('This save was made by a newer version. Update the app first.');
  const lists = [w.students, w.groups, w.commitments, w.ledger, w.inbox, w.scheduled, w.log];
  const numbers = [w.rng, w.nextId, w.me?.energy, w.me?.health, w.me?.family, w.me?.skill, w.business?.price, w.business?.reputation, w.job?.salary, w.setup?.monthlyExpenses, w.loan];
  const ok = lists.every(Array.isArray) && numbers.every(Number.isFinite) && validDate(w.date) && validDate(w.setup.startDate)
    && w.ledger.every((e) => Number.isInteger(e.amount)) && w.setup.busyParts.every((p) => PARTS.includes(p));
  if (!ok) throw new Error('This save file is damaged, so it was not loaded.');
  try { w = migrate(w); } catch { throw new Error('This save file is damaged, so it was not loaded.'); }
  const known = new Set(ASSUMPTIONS.map((a) => a.id));
  if (!w.feed || !Array.isArray(w.feed.events) || !w.feed.values) w.feed = { updatedOn: w.date, values: {}, events: [] };
  w.overrides = Object.fromEntries(Object.entries(w.overrides ?? {}).filter(([k, v]) => known.has(k) && Number.isFinite(v)));
  if (!DISTRICTS.some((d) => d.id === w.business.base) || !Number.isFinite(dist(w, w.business.base, 'rent'))) throw new Error('This save file is damaged, so it was not loaded.');
  if (w.sites) w.sites = Array.isArray(w.sites) ? w.sites.filter((x) => DISTRICTS.some((d) => d.id === x.base) && SPACES.some((s) => s.id === x.space)) : [];
  cleanLife(w);
  if (w.brand && typeof w.brand.name !== 'string') delete w.brand;
  try { for (const c of w.inbox) viewCard(w, c); } catch { throw new Error('This save file is damaged, so it was not loaded.'); }
  return w;
}
