import { endJourney, removeRun } from '@questarc/engine';
import { describe, expect, it } from 'vitest';

import { createBrain } from '../src/adapter/brain';
import { builtInJourneys } from '../src/shared/content';
import { createFakeHost, dailyHabit } from '../src/testing/fake-host';
import { undoOf } from '../src/ui/screens/shelf-finished';

/**
 * Remove This Journey on the shelf and its Undo (#259), written through
 * the adapter: what the host stores, not how the row looks (the app's
 * walk `e2e/walk-remove.mjs` does that).
 */
const RUN = 'run-1';

describe('removing a journey that was ended early', () => {
  it('withdraws its records, keeps the task and the moment, and Undo stores them as they were', async () => {
    const { host, api } = createFakeHost();
    const habit = dailyHabit('cfg1', '2026-10-26', ['2026-10-26', '2026-10-27']);
    host.repeatCfgs.cfg1 = habit.cfg;
    for (const task of habit.tasks) host.tasks[task.id] = task;
    const records = {
      'anchor:m1': { kind: 'routine', words: 'getting up' },
      [`run:${RUN}`]: { journeyId: 'gentle-morning', journeyVersion: 1, startDay: '2026-10-26' },
      [`run-anchor:${RUN}`]: { anchorId: 'm1' },
      [`stage:${RUN}:water`]: { acceptedDay: '2026-10-26' },
      [`binding:${RUN}:water`]: {
        taskId: habit.tasks[0]?.id,
        repeatCfgId: 'cfg1',
        day: '2026-10-26',
      },
      [`pair:${RUN}:water`]: { text: 'my morning playlist' },
    };
    for (const [key, value] of Object.entries(records)) host.data[key] = JSON.stringify(value);
    const brain = createBrain({ api, journeys: builtInJourneys, onEvents: () => undefined });
    const ended = await brain.write(endJourney(RUN, host.today));
    const stored = { ...host.data };
    const tasks = structuredClone([host.tasks, host.repeatCfgs]);

    const changes = removeRun(ended.view, ended.records, RUN);
    const gone = await brain.write(changes);
    expect(gone.view.finished).toEqual([]);
    expect(gone.view.valley).toMatchObject([{ anchorId: 'm1', things: [] }]);
    expect(Object.keys(host.data).filter((key) => host.data[key] !== '')).toEqual(['anchor:m1']);
    expect([host.tasks, host.repeatCfgs]).toEqual(tasks);

    const back = await brain.write(undoOf(ended.records, changes));
    expect(host.data).toEqual(stored);
    expect(back.view).toEqual(ended.view);
    brain.stop();
  });
});
