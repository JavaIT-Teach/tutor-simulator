import { beforeEach, expect, it, vi } from 'vitest';

/** The engine files use each other, so every one of them must work as the first one loaded. */
const files = import.meta.glob('../src/engine/*.ts');
beforeEach(() => { vi.resetModules(); });
it.each(Object.keys(files))('every card is there when %s loads first', async (f) => {
  await files[f]!(); const { DECK } = await import('../src/engine/deck'); await import('../src/engine/cards');
  for (const k of ['goal', 'missed', 'late', 'papers', 'receipts', 'hrAsk', 'agency', 'clash', 'weak', 'pro', 'soon', 'rise', 'month']) expect(DECK[k], k).toBeTruthy();
});
