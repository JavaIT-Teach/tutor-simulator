import { mkdirSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { playLate } from '../../tests/late';
it('a rich school, part 4', () => { mkdirSync('node_modules/.review', { recursive: true }); writeFileSync('node_modules/.review/late3.json', JSON.stringify([1, 2].map((n) => playLate(3 * 2 + n, 730, 3 % 2 === 0)))); });
