import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['scripts/review/*.ts'], testTimeout: 300_000 } });
