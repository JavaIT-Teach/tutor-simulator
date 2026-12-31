import { it, expect } from 'vitest'; import { readFileSync } from 'node:fs';
import { parseWorldData, applyWorldData } from '../src/engine/worldData'; import { allChallenges } from '../src/engine/quest'; import { eventOptions } from '../src/engine/effects'; import { rich } from './late';
const base = () => JSON.parse(readFileSync('public/world/world.json', 'utf8'));
const src = { source: 'AI review', label: 'guess', date: '2027-01-04' };
const board = () => ({ ...src, id: 'w_test_board', board: true, dept: 'money', title: 'A test', body: 'Rooms are {use}% full.', why: 'Rooms.', weight: 10, cooldown: 300, when: [['use', '>=', 1]], views: [{ role: 'finance', text: 'Yes.' }], choices: [{ id: 'a', label: 'Do it', ok: { text: 'Done.', fx: [{ op: 'share', percent: -20, note: 'Test' }] } }, { id: 'b', label: 'Leave it', ok: { text: 'Fine.', fx: [{ op: 'twist', knob: 'demand', times: 0.9, days: 90, label: 'A test' }] } }] });
const goal = () => ({ ...src, id: 'w_test_goal', title: 'A test goal', body: 'Try it.', kind: 'students', how: 'grow', by: 20, months: 9, stage: [3, 5], prize: 30 });
it('the weekly file can bring manager decisions and big goals, inside limits', () => {
  const d = base(); d.updatedOn = '2027-01-04'; d.events.push(board()); d.challenges = [goal()];
  const w = applyWorldData(rich(), parseWorldData(d)); expect(allChallenges(w).some((c) => c.id === 'w_test_goal')).toBe(true); expect(eventOptions(w, 'board').some((o) => o.def.id === 'w_test_board')).toBe(true);
  const no = (f: (x: ReturnType<typeof base>) => void) => { const x = structuredClone(d); f(x); expect(() => parseWorldData(x)).toThrow(); };
  no((x) => { x.challenges[0].by = 500; }); no((x) => { x.challenges[0].id = 'growth'; }); no((x) => { x.challenges[0].kind = 'cash'; });
  no((x) => { x.events.at(-1).choices[0].ok.fx[0].percent = -900; }); no((x) => { x.events.at(-1).views[0].role = 'teacher'; }); no((x) => { x.events.at(-1).when = []; }); no((x) => { x.events.at(-1).choices[1].ok.fx[0].times = 9; });
});
