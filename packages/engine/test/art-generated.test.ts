import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// content/art/ is what scripts/draw-ladders.mjs writes, file for file
// (#207): a hand edit, or a field the script does not write, fails here
// instead of being lost the next time someone runs the script. `--check`
// writes nothing. `npm run journeys` runs this file.
const script = join(import.meta.dirname, '..', '..', '..', 'scripts', 'draw-ladders.mjs');

describe('the generated pictures', () => {
  it('content/art/ matches what draw-ladders.mjs writes', () => {
    expect(execFileSync('node', [script, '--check'], { encoding: 'utf8' })).toMatch(/matches/);
  }, 120_000);
});
