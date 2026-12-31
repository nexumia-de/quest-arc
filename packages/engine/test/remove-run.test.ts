import { describe, expect, it } from 'vitest';

import { evaluate, guardWrite, removeRun } from '../src';
import type { Snapshot } from '../src';
import { loadVectors } from './vector-support';

/**
 * Removing a journey that was ended early (#259): which records go, what
 * stays, and what the view says after the changes are written and after
 * Undo. Two journeys at one moment come from the Valley's vector.
 */

type Records = Record<string, unknown>;

const snapshot = (file: string, changes: Records = {}): Snapshot => {
  const vector = loadVectors().find((v) => v.file === file);
  if (!vector || vector.kind === 'diff') throw new Error(file);
  const input = vector.input as Snapshot;
  return { ...input, choices: { ...input.choices, ...changes } };
};
const TWO = 'valley-first-ended-early-second-skips.json';
const ENDED = { 'run-end:r1': { day: '2026-08-20', reason: 'abandoned' } };
const removed = (at: Snapshot, runId: string) => removeRun(evaluate(at), at.choices, runId);
const after = (at: Snapshot, changes: Records) =>
  evaluate({ ...at, choices: { ...at.choices, ...changes } });

describe('removeRun', () => {
  const two = snapshot(TWO, ENDED);

  it("withdraws every record of the run, `run` before `run-end`, and keeps the place's kind", () => {
    const changes = removed(two, 'r1');
    expect(changes).toEqual({
      'place:m1': { ladder: evaluate(two).valley[0]?.things[0]?.ladder },
      'run:r1': '',
      'run-anchor:r1': '',
      'run-end:r1': '',
      'stage-done:r1:a': '',
      'stage:r1:a': '',
      'stage:r1:b': '',
    });
    const keys = Object.keys(changes);
    expect(keys.indexOf('run:r1')).toBeLessThan(keys.indexOf('run-end:r1'));
    expect(guardWrite(evaluate(two), changes).refused).toEqual([]);
  });

  it('leaves the other journey and its thing as they were', () => {
    const before = evaluate(two);
    const view = after(two, removed(two, 'r1'));
    expect(view.finished).toEqual([]);
    expect(view.active).toEqual(before.active);
    expect(view.valley[0]?.things).toEqual(before.valley[0]?.things.slice(1));
    expect(view.problems).toEqual([]);
    // without the place's kind the thing would change into another one
    const only = { ...removed(two, 'r1'), 'place:m1': '' };
    expect(after(two, only).valley[0]?.things[0]?.ladder).not.toBe(
      before.valley[0]?.things[1]?.ladder,
    );
  });

  it('never opens the journey again when the writes stop half way, nor does Undo', () => {
    const changes = Object.entries(removed(two, 'r1'));
    const undo = changes.map(([key]) => [key, two.choices[key] ?? ''] as const).reverse();
    const gone = { ...two, choices: { ...two.choices, ...Object.fromEntries(changes) } };
    for (let n = 0; n <= changes.length; n += 1) {
      const there = after(two, Object.fromEntries(changes.slice(0, n)));
      const back = after(gone, Object.fromEntries(undo.slice(0, n)));
      for (const view of [there, back]) {
        expect(view.active?.runId).toBe('r2');
        expect(view.paused).toEqual([]);
        expect(view.problems).toEqual([]);
      }
    }
    expect(after(gone, Object.fromEntries(undo))).toEqual(evaluate(two));
  });

  it('writes no kind when the user chose one, nor for a thing that is not the first', () => {
    const chosen = snapshot(TWO, { ...ENDED, 'place:m1': { ladder: 'garden', side: 'left' } });
    expect(removed(chosen, 'r1')).not.toHaveProperty('place:m1');
    const second = snapshot(TWO, { 'run-end:r2': { day: '2026-09-09', reason: 'abandoned' } });
    expect(removed(second, 'r2')).toEqual({
      'run:r2': '',
      'run-anchor:r2': '',
      'run-end:r2': '',
      'skip:r2:a': '',
      'stage:r2:a': '',
      'stage:r2:b': '',
    });
  });

  it("keeps the place's other choices beside the kind, and the moment of a journey that stood alone", () => {
    const side = snapshot(TWO, { ...ENDED, 'place:m1': { side: 'left' } });
    expect(removed(side, 'r1')['place:m1']).toMatchObject({ side: 'left' });
    const alone = snapshot(
      TWO,
      Object.fromEntries([
        ...Object.keys(two.choices)
          .filter((key) => key.split(':')[1] === 'r2')
          .map((key) => [key, '']),
        ...Object.entries(ENDED),
      ]),
    );
    expect(removed(alone, 'r1')).not.toHaveProperty('place:m1');
    expect(after(alone, removed(alone, 'r1')).valley).toMatchObject([
      { anchorId: 'm1', things: [] },
    ]);
  });

  it('leaves withdrawn records, other runs and kinds of a newer engine alone', () => {
    const more = snapshot(TWO, {
      ...ENDED,
      'build:r1': '',
      'note:r1:a': { text: 'from a newer QuestArc' },
      'pair:r10:a': { text: 'another run' },
    });
    const keys = Object.keys(removed(more, 'r1'));
    for (const key of ['build:r1', 'note:r1:a', 'pair:r10:a']) expect(keys).not.toContain(key);
  });

  it('writes nothing for a run that was not ended early', () => {
    // growing, unknown
    expect(removed(two, 'r2')).toEqual({});
    expect(removed(two, 'nobody')).toEqual({});
    // waiting
    const waits = snapshot(TWO, { 'run-end:r1': '' });
    expect(evaluate(waits).paused.map((run) => run.runId)).toEqual(['r1']);
    expect(removed(waits, 'r1')).toEqual({});
    // finished: with its habit, and where a later version of the journey added a station
    const last = { 'stage-done:r1:c': { day: '2026-08-20', dataFormat: 2 } };
    const finished = { 'run-end:r1': { day: '2026-08-20', reason: 'finished' } };
    expect(removed(snapshot(TWO, { ...last, ...ENDED }), 'r1')).toEqual({});
    expect(removed(snapshot(TWO, { ...last, ...finished }), 'r1')).toEqual({});
    expect(removed(snapshot(TWO, finished), 'r1')).toEqual({});
    // read-only: written by a newer QuestArc
    const newer = snapshot(TWO, { ...ENDED, 'pair:r1:a': { text: 'x', dataFormat: 99 } });
    expect(evaluate(newer).readOnly.map((run) => run.runId)).toEqual(['r1']);
    expect(removed(newer, 'r1')).toEqual({});
  });
});
