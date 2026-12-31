import { mkdirSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { playLate } from '../../tests/late';
it('a rich school, part 2', () => { mkdirSync('node_modules/.review', { recursive: true }); writeFileSync('node_modules/.review/late1.json', JSON.stringify([1, 2].map((n) => playLate(1 * 2 + n, 730, 1 % 2 === 0)))); });
