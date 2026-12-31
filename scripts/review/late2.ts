import { mkdirSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { playLate } from '../../tests/late';
it('a rich school, part 3', () => { mkdirSync('node_modules/.review', { recursive: true }); writeFileSync('node_modules/.review/late2.json', JSON.stringify([1, 2].map((n) => playLate(2 * 2 + n, 730, 2 % 2 === 0)))); });
