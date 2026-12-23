import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { loadVectors, mismatches } from './vector-support';

/**
 * Runs every vector through the built gjs wrapper (dist/engine-cli.mjs), the
 * way Pensum uses the engine. QUESTARC_GJS names the gjs command
 * (scripts/check.sh sets it, see docs/development.md). Without it the test
 * is skipped and says so; it fails if the variable is set but gjs does not
 * work.
 */
const gjs = process.env.QUESTARC_GJS;
const cli = join(import.meta.dirname, '..', 'dist', 'engine-cli.mjs');
const vectors = loadVectors();

describe.skipIf(!gjs)('test vectors in gjs', () => {
  it('has the built wrapper', () => {
    expect(existsSync(cli)).toBe(true);
  });

  it('gives the expected answer for every vector', () => {
    const batch = vectors.map((v) =>
      v.kind === 'diff' ? { evaluate: v.before } : { evaluate: v.input },
    );
    // diff vectors: evaluate both snapshots, then diff the two views in gjs
    const views = JSON.parse(
      execFileSync(gjs as string, ['-m', cli], {
        input: JSON.stringify({
          batch: [
            ...batch,
            ...vectors.filter((v) => v.kind === 'diff').map((v) => ({ evaluate: v.after })),
          ],
        }),
        encoding: 'utf8',
      }),
    ) as unknown[];
    const afterViews = views.slice(vectors.length);
    // second round in gjs: diff the two views, or guard each write with the view
    let k = 0;
    const second = vectors.map((v, i) =>
      v.kind === 'diff'
        ? [{ diff: { before: views[i], after: afterViews[k++] } }]
        : v.kind === 'guard'
          ? v.writes.map((changes) => ({ guardWrite: { view: views[i], changes } }))
          : [],
    );
    const answers = JSON.parse(
      execFileSync(gjs as string, ['-m', cli], {
        input: JSON.stringify({ batch: second.flat() }),
        encoding: 'utf8',
      }),
    ) as unknown[];

    let a = 0;
    const failures = vectors.flatMap((v, i) => {
      const own = answers.slice(a, (a += second[i]?.length ?? 0));
      const actual = v.kind === 'diff' ? own[0] : v.kind === 'guard' ? own : views[i];
      return mismatches(v.expect, actual).map((m) => `${v.file} ${m}`);
    });
    expect(failures).toEqual([]);
  });

  it('answers actions by name, the way Pensum writes records', () => {
    const answer = JSON.parse(
      execFileSync(gjs as string, ['-m', cli], {
        input: JSON.stringify({
          batch: [
            { action: { name: 'endJourney', args: ['r', '2026-11-06'] } },
            { action: { name: 'nope', args: [] } },
          ],
        }),
        encoding: 'utf8',
      }),
    ) as unknown[];
    expect(answer).toEqual([
      { 'run-end:r': { day: '2026-11-06', reason: 'abandoned' } },
      { error: 'unknown action nope' },
    ]);
  });

  it('answers the place actions of #158 by name', () => {
    const view = { valley: [{ anchorId: 'm1', chosen: {}, things: [{ runId: 'r1' }] }] };
    const answer = JSON.parse(
      execFileSync(gjs as string, ['-m', cli], {
        input: JSON.stringify({
          batch: [
            { action: { name: 'choosePlaceKind', args: [view, 'm1', 'well'] } },
            { action: { name: 'choosePlaceMarker', args: [view, 'm1', 'flowers'] } },
            { action: { name: 'withdrawPlaceKind', args: [view, 'm1'] } },
          ],
        }),
        encoding: 'utf8',
      }),
    ) as unknown[];
    expect(answer).toEqual([
      { 'place:m1': { ladder: 'well' } },
      { 'place:m1': { marker: 'flowers' } },
      { 'place:m1': '', 'build:r1': '' },
    ]);
  });

  it('evaluates raw Super Productivity objects, the way Pensum passes them', () => {
    const view = JSON.parse(
      execFileSync(gjs as string, ['-m', cli], {
        input: JSON.stringify({
          evaluateHost: {
            day: { todayStr: '2026-11-06', startOfNextDayDiffMs: 0, timeZone: 'UTC' },
            live: [{ id: 't', isDone: false, title: 'ignored', subTaskIds: [] }],
            archived: [],
            repeatCfgs: [],
            records: {},
            journeys: [],
          },
        }),
        encoding: 'utf8',
      }),
    ) as { todayStr?: string };
    expect(view.todayStr).toBe('2026-11-06');
  });
});
