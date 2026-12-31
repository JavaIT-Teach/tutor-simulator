import type { Knob } from '../engine/types';

/**
 * Big goals for a business that runs by itself. Every size and time here is a GUESS, set so that a good player wins a little more than half.
 * The game makes the next one harder after a win and easier after a loss. The weekly update can add more in world.json.
 */
export type Measure = 'students' | 'profit' | 'branches' | 'pass' | 'standing' | 'mood' | 'family' | 'energy' | 'audience';
export interface Challenge {
  id: string; title: string; body: string;
  kind: Measure;
  /** grow: reach more than today before time is up. keep: do not fall below a line until time is up. */
  how: 'grow' | 'keep';
  /** For students, profit and audience a percent of today. For branches how many more. For the rest points out of 100: to add (grow) or the line itself (keep). */
  by: number;
  months: number;
  /** From which stage to which: 2 small practice, 3 school, 4 big school, 5 rich and strong. */
  stage: [number, number];
  /** What changes in the city while it runs. */
  twist?: { knob: Knob; times: number; label: string }[];
  /** Percent of one month of fees. */
  prize: number;
}
export const CHALLENGES: Challenge[] = [
  { id: 'fifth', title: 'Grow by a fifth', body: 'More students, and none of the calm you have now.', kind: 'students', how: 'grow', by: 20, months: 9, stage: [2, 5], prize: 25 },
  { id: 'lean', title: 'More from the same rooms', body: 'Earn more without hiding behind size.', kind: 'profit', how: 'grow', by: 20, months: 9, stage: [2, 5], prize: 25 },
  { id: 'door', title: 'One more door', body: 'A new district learns your name.', kind: 'branches', how: 'grow', by: 1, months: 10, stage: [3, 5], prize: 30 },
  { id: 'exam', title: 'The best results in town', body: 'More of your students must reach their goals.', kind: 'pass', how: 'grow', by: 6, months: 12, stage: [3, 5], prize: 35 },
  { id: 'name', title: 'A name people trust', body: 'Every district you teach in should speak well of you.', kind: 'standing', how: 'grow', by: 8, months: 10, stage: [2, 5], prize: 25 },
  { id: 'team', title: 'A team that wants to stay', body: 'They should be glad on Monday morning.', kind: 'mood', how: 'grow', by: 8, months: 8, stage: [3, 5], prize: 25 },
  { id: 'crowd', title: 'Half the city watches', body: 'Your channel should reach far more people.', kind: 'audience', how: 'grow', by: 35, months: 8, stage: [2, 5], prize: 20 },
  { id: 'home', title: 'Rich, and home for dinner', body: 'Keep your family close all year.', kind: 'family', how: 'keep', by: 60, months: 12, stage: [2, 5], prize: 20 },
  { id: 'calm', title: 'A year without burning out', body: 'Keep your energy up while the work goes on.', kind: 'energy', how: 'keep', by: 55, months: 12, stage: [2, 5], prize: 20 },
  { id: 'dry', title: 'The dry year', body: 'Families save money and lessons go first.', kind: 'students', how: 'keep', by: 85, months: 12, stage: [3, 5], twist: [{ knob: 'demand', times: 0.6, label: 'Fewer people ask' }], prize: 45 },
  { id: 'wagewar', title: 'The pay war', body: 'Every center in town offers teachers more.', kind: 'profit', how: 'keep', by: 65, months: 10, stage: [3, 5], twist: [{ knob: 'wages', times: 1.25, label: 'Higher pay' }], prize: 45 },
  { id: 'rentshock', title: 'Rent goes wild', body: 'Owners have found out what a school can pay.', kind: 'profit', how: 'keep', by: 75, months: 12, stage: [3, 5], twist: [{ knob: 'rent', times: 1.6, label: 'Higher rent' }], prize: 40 },
  { id: 'giant', title: 'The giant next door', body: 'A chain with ninety branches opens in Tashkent.', kind: 'students', how: 'keep', by: 92, months: 10, stage: [4, 5], twist: [{ knob: 'demand', times: 0.75, label: 'Fewer people ask' }, { knob: 'leave', times: 1.3, label: 'More students leave' }], prize: 60 },
  { id: 'rush', title: 'The gold rush', body: 'Everybody wants English at once, and nobody is patient.', kind: 'students', how: 'grow', by: 35, months: 9, stage: [3, 5], twist: [{ knob: 'demand', times: 1.35, label: 'More people ask' }, { knob: 'leave', times: 1.2, label: 'More students leave' }], prize: 45 },
  { id: 'squeeze', title: 'Squeezed from both sides', body: 'Pay and rent go up in the same winter.', kind: 'profit', how: 'keep', by: 55, months: 12, stage: [4, 5], twist: [{ knob: 'wages', times: 1.18, label: 'Higher pay' }, { knob: 'rent', times: 1.4, label: 'Higher rent' }], prize: 60 },
  { id: 'second', title: 'Loved and full', body: 'Grow while people have other places to go.', kind: 'students', how: 'grow', by: 12, months: 10, stage: [4, 5], twist: [{ knob: 'leave', times: 1.25, label: 'More students leave' }], prize: 50 },
];
