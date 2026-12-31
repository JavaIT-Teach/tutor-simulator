/** The finance manager’s advice, carried out. Apart from finance.ts, because it needs the player’s own actions. */
import type { Result, World } from './types';
import { raiseGroup, repay, setPrice } from './cards';
import { clone } from './core';
import { cheap, findings, round } from './finance';
import { setAdBudget } from './leaders';

export function doFinding(w0: World, id: string): { world: World; result: Result } {
  let w = clone(w0); const f = findings(w).find((x) => x.id === id); if (!f?.act) return { world: w0, result: { title: 'Nothing to do now', text: '', causes: [] } };
  if (id === 'price') w = setPrice(w, round(w.business.price * 1.1));
  if (id === 'ads') w = setAdBudget(w, 0);
  if (id === 'loan') w = repay(w, Number(/⟦(\d+)⟧/.exec(f.act.label)![1]));
  if (id === 'old') for (const g of cheap(w)) w = raiseGroup(w, g.id, 10);
  return { world: w, result: { title: 'Done', text: { price: 'Current students keep their price.', ads: 'Free posts go on.', loan: 'Your family is relieved.', old: 'They have been told. Some may want to talk.' }[id] ?? '', causes: [], tone: 'good' } };
}
