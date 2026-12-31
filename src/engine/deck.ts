/** Every card by name. A leaf file, so the team can use a card without importing all of them. Filled in by cards.ts. */
import type { Card, CardView, Result, World } from './types';
export const DECK: Record<string, { view(w: World, c: Card): CardView; resolve(w: World, c: Card, id: string): Result }> = {};
