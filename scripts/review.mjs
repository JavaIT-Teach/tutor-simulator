// A report for the weekly review: what each choice in the game really leads to.
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';

rmSync('node_modules/.review', { recursive: true, force: true });
const run = spawnSync('npx', ['vitest', 'run', '--config', 'vitest.review.config.ts'], { encoding: 'utf8' });
if (run.status !== 0) { console.error(run.stdout, run.stderr); process.exit(1); }
const parts = [0, 1, 2, 3].map((i) => JSON.parse(readFileSync(`node_modules/.review/${i}.json`, 'utf8')));
const names = ['cash M', 'energy', 'health', 'family', 'reputation', 'students'], noise = [1.5, 5, 5, 5, 2, 1];

const all = new Map();
for (const r of parts.flatMap((p) => p.rows)) {
  const e = all.get(r.event) ?? all.set(r.event, new Map()).get(r.event), c = e.get(r.choice) ?? e.set(r.choice, []).get(r.choice);
  c.push(r);
}
const mean = (rows, key) => names.map((_, k) => rows.reduce((s, r) => s + r[key][k], 0) / rows.length);
const show = (v) => v.map((x, k) => (Math.abs(x) < 0.05 ? '' : `${names[k]} ${x > 0 ? '+' : ''}${x.toFixed(1)}`)).filter(Boolean).join(', ') || 'nothing';
const flags = [];
for (const [event, choices] of [...all].sort()) {
  console.log(`\n${event}`);
  const list = [...choices].map(([id, rows]) => ({ id, n: rows.length, now: mean(rows, 'now'), after: mean(rows, 'after') }));
  for (const c of list) console.log(`  ${c.id} (${c.n})\n    at once: ${show(c.now)}\n    45 days: ${show(c.after)}`);
  for (const c of list) {
    const rest = list.filter((x) => x !== c);
    if (c.n >= 6 && rest.length && rest.every((x) => c.after.every((v, k) => v >= x.after[k] - noise[k] / 2) && c.after.some((v, k) => v > x.after[k] + noise[k]))) flags.push(`${event}: "${c.id}" looks at least as good as every other choice at everything`);
  }
}
const ids = ['src/data/events.ts', 'src/data/events2.ts', 'src/data/events3.ts', 'src/data/events4.ts', 'src/data/events5.ts', 'src/data/events6.ts', 'src/data/events7.ts'].flatMap((p) => [...readFileSync(p, 'utf8').matchAll(/id: '(\w+)', dept:/g)].map((m) => m[1])).concat(parts[0].events);
const retired = new Set([...readFileSync('src/data/retired.ts', 'utf8').match(/new Set\(\[(.*?)\]/s)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]));
const never = ids.filter((id) => !all.has(id) && !retired.has(id));
console.log(`\nCHECK THESE\n${flags.map((x) => `- ${x}`).join('\n') || '- No choice is clearly best everywhere.'}\n- Never turned up in 24 careers of 900 days: ${never.join(', ') || 'none'}`);
console.log('\nVARIETY (different events that can turn up, and how many a player meets)');
for (const [name, v] of Object.entries(parts[0].variety)) console.log(`- ${name}: ${v.possible} possible, about ${v.met.toFixed(0)} met in 120 days. By department: ${Object.entries(v.dept).map(([k, n]) => `${k} ${n}`).join(', ')}`);
// The late game: a rich school with managers, played for two years
const late = [0, 1, 2, 3].map((i) => JSON.parse(readFileSync(`node_modules/.review/late${i}.json`, 'utf8')));
const world = JSON.parse(readFileSync('public/world/world.json', 'utf8'));
const pool = [...readFileSync('src/data/events8.ts', 'utf8').matchAll(/id: '(\w+)', dept:/g), ...readFileSync('src/data/events9.ts', 'utf8').matchAll(/id: '(\w+)', dept:/g)].map((m) => m[1]).concat(world.events.filter((x) => x.big || x.board).map((x) => x.id));
console.log('\nLATE GAME (a rich school with managers)');
for (const [name, runs] of [['Good answers', [...late[0], ...late[2]]], ['Random answers', [...late[1], ...late[3]]]]) {
  const years = runs.reduce((n, r) => n + r.days, 0) / 365, sum = {}, avg = (k) => runs.reduce((n, r) => n + r[k], 0) / runs.length, m = (k) => `${(avg(k) / 1e6).toFixed(0)}M`;
  for (const r of runs) for (const [k, v] of Object.entries(r.cards)) sum[k] = (sum[k] ?? 0) + v;
  const total = Object.values(sum).reduce((a, b) => a + b, 0), real = pool.reduce((n, id) => n + (sum[id] ?? 0), 0), won = runs.reduce((n, r) => n + r.won, 0), lost = runs.reduce((n, r) => n + r.lost, 0);
  console.log(`- ${name}: ${(total / years).toFixed(0)} decisions a game year, ${(real / years).toFixed(1)} of them big or from managers. Longest quiet time ${avg('quiet').toFixed(0)} days.`);
  console.log(`  Big goals won: ${won} of ${won + lost} (aim for 55 to 65%). Profit a month ${m('net0')} to ${m('net')}. Lowest cash ${m('worst')}, below zero in ${runs.filter((r) => r.worst < 0).length} of ${runs.length}.`);
  console.log(`  Most repeated: ${Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${k} ${(v / years).toFixed(1)}`).join(', ')}`);
  console.log(`  Fresh content: ${pool.length} big and manager events exist, enough for about ${(pool.length / (real / years)).toFixed(1)} game years without a repeat.`);
}
const seenLate = new Set(late.flat().flatMap((r) => Object.keys(r.cards)));
console.log(`- Not seen late: ${pool.filter((id) => !seenLate.has(id)).join(', ') || 'none'}`);
console.log('\nNumbers are averages from random play with few samples. Read them as hints.');
