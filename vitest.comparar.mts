import path from 'node:path';
import { defineConfig } from 'vitest/config';

// Solo para la acción «Comparar modelos» (tests/comparar): gasta IA de verdad, nunca corre con npm test.
export default defineConfig({
  tsconfig: 'tests/tsconfig.vitest.json',
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: { environment: 'node', setupFiles: ['tests/setup.ts'], include: ['tests/comparar/*.cmp.ts'], hookTimeout: 120_000 },
});
