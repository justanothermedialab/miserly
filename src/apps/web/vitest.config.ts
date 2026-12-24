import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const $lib = fileURLToPath(new URL('./src/lib', import.meta.url));

/**
 * The vitest projects:
 * - `server` and `server-own`: node-environment suites (M3 persistence + M4 auth/visibility). Runs under plain
 *   node, NOT the SvelteKit Vite plugin, so `$app/*` and load-time SvelteKit magic are
 *   unavailable; the modules under test import none of it. The ONE alias is `$lib`, so the M4
 *   route-boundary test can import the real `+page.server.ts` `load` functions.
 *   Loading the app again for each file was 80 % of a full run (10 minutes on the 8 GB laptop, 23 December
 *   2026), so `server` files share one copy (`isolate: false`). A file that sets the environment, the clock or a
 *   mock, or keeps the app's one database, goes to `server-own` and has its own copy, by what is written in it
 *   (OWN below): nothing to remember when a test is added.
 * - `ssr`: components rendered as the server renders them (test/ssr; stubs for $app/*).
 * - `components`: Svelte component behaviour under jsdom (`test/components/*.test.ts`), compiled
 *   with the plain Svelte plugin and the browser export condition.
 * Playwright e2e stays separate (`pnpm test:e2e`).
 */
const OWN = /process\.env|globalThis\.|await import\(|vi\.(mock|doMock|stub|spyOn|resetModules|useFake|setSystemTime)/u;
const dir = fileURLToPath(new URL('./test/', import.meta.url));
const serverTests = readdirSync(dir).filter((f) => f.endsWith('.test.ts'));
const own = serverTests.filter((f) => OWN.test(readFileSync(dir + f, 'utf8'))).map((f) => `test/${f}`);
const shared = serverTests.map((f) => `test/${f}`).filter((f) => !own.includes(f));

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias: { $lib } },
        test: {
          name: 'server',
          environment: 'node',
          include: shared,
          poolOptions: { forks: { isolate: false } },
        },
      },
      {
        resolve: { alias: { $lib } },
        test: {
          name: 'server-own',
          environment: 'node',
          include: own,
        },
      },
      {
        // `ssr`: components rendered the way the server renders a page's first frame (svelte/server),
        // so a browser-only read during render fails here instead of as a 500 in the app.
        plugins: [svelte({ compilerOptions: { runes: true } })],
        resolve: {
          alias: {
            $lib,
            '$app/state': fileURLToPath(new URL('./test/ssr/stubs/app-state.ts', import.meta.url)),
            '$app/navigation': fileURLToPath(new URL('./test/ssr/stubs/app-navigation.ts', import.meta.url)),
            '$app/forms': fileURLToPath(new URL('./test/ssr/stubs/app-forms.ts', import.meta.url)),
          },
        },
        test: {
          name: 'ssr',
          environment: 'node',
          include: ['test/ssr/**/*.test.ts'],
        },
      },
      {
        plugins: [svelte({ compilerOptions: { runes: true } })],
        resolve: { alias: { $lib }, conditions: ['browser'] },
        test: {
          name: 'components',
          environment: 'jsdom',
          include: ['test/components/**/*.test.ts'],
          setupFiles: ['test/components/setup.ts'],
        },
      },
    ],
  },
});
