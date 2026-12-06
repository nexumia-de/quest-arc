import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// CI runs every real-app walk as its own job from a list in ci.yml; a walk
// missing there would never run (docs/development.md, in the real app).
const plugin = fileURLToPath(new URL('..', import.meta.url));
const walks = execFileSync(process.execPath, ['e2e/run.mjs', '--list'], {
  cwd: plugin,
  encoding: 'utf8',
})
  .trim()
  .split('\n');

describe('the real-app walks', () => {
  it('are every script in e2e/', () => {
    const scripts = readdirSync(new URL('../e2e/', import.meta.url))
      .filter((file) => /^real-app.*\.mjs$/.test(file))
      .map((file) => file.replace(/\.mjs$/, ''));
    expect([...walks].sort()).toEqual(scripts.sort());
  });

  it('are the matrix of the CI jobs', () => {
    const ci = readFileSync(new URL('../../../.github/workflows/ci.yml', import.meta.url), 'utf8');
    const list = ci.match(/walk: &walks\n((?:\s+- .+\n)+)/)?.[1];
    expect(
      list
        ?.split('\n')
        .filter(Boolean)
        .map((line) => line.replace(/^\s+- /, '')),
    ).toEqual(walks);
  });
});
