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
const ids = ['src/data/events.ts', 'src/data/events2.ts', 'src/data/events3.ts', 'src/data/events4.ts', 'src/data/events5.ts', 'src/data/events6.ts'].flatMap((p) => [...readFileSync(p, 'utf8').matchAll(/id: '(\w+)', dept:/g)].map((m) => m[1])).concat(parts[0].events);
const never = ids.filter((id) => !all.has(id));
console.log(`\nCHECK THESE\n${flags.map((x) => `- ${x}`).join('\n') || '- No choice is clearly best everywhere.'}\n- Never turned up in 24 careers of 900 days: ${never.join(', ') || 'none'}`);
console.log('\nVARIETY (different events that can turn up, and how many a player meets)');
for (const [name, v] of Object.entries(parts[0].variety)) console.log(`- ${name}: ${v.possible} possible, about ${v.met.toFixed(0)} met in 120 days. By department: ${Object.entries(v.dept).map(([k, n]) => `${k} ${n}`).join(', ')}`);
console.log('\nNumbers are averages from random play with few samples. Read them as hints.');
