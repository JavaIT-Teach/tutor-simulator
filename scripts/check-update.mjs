// Guard for the weekly world update. Compares the working tree with origin/main and says
// whether the change may go straight to main. Exit 0: allowed. Exit 1: wait for the owner.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const FILE = 'public/world/world.json';
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' });
const why = [];

const changed = new Set([
  ...git('diff', '--name-only', 'origin/main').split('\n'),
  ...git('ls-files', '--others', '--exclude-standard').split('\n'),
].filter(Boolean));
for (const f of changed) if (f !== FILE) why.push(`${f} changed. The weekly run may only edit ${FILE}.`);

const raw = readFileSync(FILE, 'utf8');
const now = JSON.parse(raw), old = JSON.parse(git('show', `origin/main:${FILE}`));
const base = new Map(JSON.parse(readFileSync('src/data/assumptions.json', 'utf8')).map((a) => [a.id, a.value]));
for (const d of JSON.parse(readFileSync('src/data/districts.json', 'utf8')).districts) for (const [k, v] of Object.entries(d.values)) base.set(`dist.${d.id}.${k}`, v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const values = (d) => new Map(d.assumptions.map((a) => [a.id, a]));
const a = values(now), b = values(old);
for (const id of new Set([...a.keys(), ...b.keys()])) {
  if (same(a.get(id), b.get(id))) continue;
  if (/^(tax|reg|law)\./.test(id)) why.push(`${id} is a tax or legal rule.`);
  const from = b.get(id)?.value ?? base.get(id), to = a.get(id)?.value ?? base.get(id);
  if (from && Math.abs(to / from - 1) > 0.5) why.push(`${id} moves from ${from} to ${to}, more than half.`);
}
const events = (d) => new Map(d.events.map((e) => [e.id, e]));
const e = events(now), f = events(old);
for (const id of new Set([...e.keys(), ...f.keys()])) {
  if (!same(e.get(id), f.get(id)) && [e.get(id), f.get(id)].some((x) => x?.dept === 'legal')) why.push(`Event ${id} is about law.`);
}
const fresh = [...e.keys()].filter((id) => !f.has(id));
if (fresh.length > 24) why.push(`${fresh.length} new events. The most in one week is 24.`);
const goals = (now.challenges ?? []).filter((c) => !(old.challenges ?? []).some((o) => o.id === c.id));
if (goals.length > 8) why.push(`${goals.length} new big goals. The most in one week is 8.`);
const legal = new Set(['src/data/events.ts', 'src/data/events2.ts', 'src/data/events3.ts', 'src/data/events4.ts', 'src/data/events5.ts', 'src/data/events6.ts', 'src/data/events7.ts', 'src/data/events8.ts', 'src/data/events9.ts'].flatMap((p) => [...readFileSync(p, 'utf8').matchAll(/id: '(\w+)', dept: '(\w+)'/g)]).filter((m) => m[2] === 'legal').map((m) => m[1]));
const outcomes = (d) => new Map((d.rewrites ?? []).map((r) => [`${r.event} / ${r.choice}`, r]));
const g = outcomes(now), h = outcomes(old);
const moved = [...new Set([...g.keys(), ...h.keys()])].filter((k) => !same(g.get(k), h.get(k)));
if (moved.length > 5) why.push(`${moved.length} consequences changed. The most in one week is 5.`);
for (const k of moved) if (legal.has(k.split(' / ')[0])) why.push(`${k} is about law.`);
const steps = (d) => (d.steps ?? []).map((s) => JSON.stringify(s)), had = new Set(steps(old)), told = steps(now).filter((s) => !had.has(s));
if (told.length > 60) why.push(`${told.length} steps are new or changed. The most in one week is 60.`);
if (Math.abs(now.rate.uzsPerUsd / old.rate.uzsPerUsd - 1) > 0.15) why.push(`The rate moved from ${old.rate.uzsPerUsd} to ${now.rate.uzsPerUsd}. Check it.`);
if (now.updatedOn < old.updatedOn) why.push('updatedOn went backwards.');
if (/[\w.+-]+@[\w-]+\.\w+|\+998[\d\s-]{7,}/.test(raw)) why.push('The file holds an email address or phone number.');

if (why.length) { console.log('WAIT FOR APPROVAL\n- ' + why.join('\n- ')); process.exit(1); }
console.log(changed.size ? 'OK: this update may be merged.' : 'OK: nothing changed.');
