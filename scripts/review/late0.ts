import { mkdirSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { playLate } from '../../tests/late';
it('a rich school, part 1', () => { mkdirSync('node_modules/.review', { recursive: true }); writeFileSync('node_modules/.review/late0.json', JSON.stringify([1, 2].map((n) => playLate(0 * 2 + n, 730, 0 % 2 === 0)))); });
