import { defineConfig } from 'vitest/config';

// Testy hudebni logiky (bez prohlizece) - vite.config.ts ma root web/, testy jsou v tests/.
export default defineConfig({ test: { include: ['tests/**/*.test.ts'] } });
