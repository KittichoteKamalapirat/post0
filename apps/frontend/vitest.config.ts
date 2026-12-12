import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths()],
  // tsconfig.json keeps "jsx": "preserve" for Next, which leaves JSX in .tsx
  // tests unparsed; compile it with the automatic runtime for tests instead.
  oxc: { jsx: { runtime: 'automatic' } },
  test: {
    environment: 'jsdom',
  },
});
