import type { GameView } from '@questarc/engine';
import { describe, expect, it } from 'vitest';

import { bindingRepeatChanges } from '../src/adapter/binding-repeat';
import { createBrain } from '../src/adapter/brain';
import { builtInJourneys } from '../src/shared/content';
import { createFakeHost, noon } from '../src/testing/fake-host';

// A binding is written before the user sets the repeat (create and hand
// over); the repeat is added to it as soon as the host sees it, since the
// created task may be gone the next day (#256).

describe('the repeat of a bound task', () => {
  const view = (over: object = {}): GameView =>
    ({
      active: { runId: 'r1' },
      paused: [{ runId: 'r2' }],
      finished: [{ runId: 'r3' }],
      readOnly: [{ runId: 'r4' }],
      ...over,
    }) as unknown as GameView;
  const data = (tasks: Record<string, string | undefined>, cfgIds: readonly string[]) =>
    ({
      tasks: Object.entries(tasks).map(([id, repeatCfgId]) => ({ id, repeatCfgId })),
      repeatCfgs: cfgIds.map((id) => ({ id })),
    }) as unknown as Parameters<typeof bindingRepeatChanges>[2];

  it('is added to the bindings of open and finished journeys, the rest of the record kept', () => {
    const binding = { taskId: 't', day: '2026-11-16', later: 'field' };
    expect(
      bindingRepeatChanges(
        view(),
        { 'binding:r1:a': binding, 'binding:r2:a': binding, 'binding:r3:a': binding },
        data({ t: 'c' }, ['c']),
      ),
    ).toEqual({
      'binding:r1:a': { ...binding, repeatCfgId: 'c' },
      'binding:r2:a': { ...binding, repeatCfgId: 'c' },
      'binding:r3:a': { ...binding, repeatCfgId: 'c' },
    });
  });

  it('replaces a repeat that was deleted when the task has a new one', () => {
    const records = { 'binding:r1:a': { taskId: 't', repeatCfgId: 'old', day: '2026-11-16' } };
    expect(bindingRepeatChanges(view(), records, data({ t: 'new' }, ['new']))).toEqual({
      'binding:r1:a': { taskId: 't', repeatCfgId: 'new', day: '2026-11-16' },
    });
    // While the recorded repeat exists it stays, as the engine follows it.
    expect(bindingRepeatChanges(view(), records, data({ t: 'new' }, ['old', 'new']))).toEqual({});
  });

  it('is not written while there is none, nor for a run this version cannot read', () => {
    const binding = { taskId: 't', day: '2026-11-16' };
    const records = { 'binding:r1:a': binding };
    expect(bindingRepeatChanges(view(), records, data({ t: undefined }, []))).toEqual({});
    expect(bindingRepeatChanges(view(), records, data({}, ['c']))).toEqual({});
    // The task names a repeat whose config is not there.
    expect(bindingRepeatChanges(view(), records, data({ t: 'c' }, []))).toEqual({});
    expect(
      bindingRepeatChanges(
        view(),
        { 'binding:r4:a': binding, 'binding:gone:a': binding, 'binding:r1:b': '' },
        data({ t: 'c' }, ['c']),
      ),
    ).toEqual({});
  });
});

describe('a journey whose first day is not ticked off (#256)', () => {
  const RUN = 'run-1';
  const KEY = `binding:${RUN}:water`;
  const cfg = {
    id: 'cfg1',
    isPaused: false,
    repeatCycle: 'DAILY',
    repeatEvery: 1,
    startDate: '2026-11-16',
  };

  it('keeps its task when the next day brings a new instance and removes the created task', async () => {
    const { api, host } = createFakeHost();
    host.today = '2026-11-16';
    Object.assign(host.data, {
      [`run:${RUN}`]: JSON.stringify({
        journeyId: 'gentle-morning',
        journeyVersion: 1,
        startDay: '2026-11-16',
      }),
      [`stage:${RUN}:water`]: JSON.stringify({ acceptedDay: '2026-11-16' }),
      [KEY]: JSON.stringify({ taskId: 'created', day: '2026-11-16' }),
    });
    host.tasks.created = { id: 'created', isDone: false, repeatCfgId: null, dueDay: '2026-11-16' };
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    const options = { api, journeys: builtInJourneys, onEvents: () => undefined, debounceMs: 10 };
    const brain = createBrain(options);
    expect((await brain.state()).view.active?.stations[0]?.state).toBe('unbound');
    expect(JSON.parse(host.data[KEY] ?? '')).not.toHaveProperty('repeatCfgId');

    // The user sets the repeat and does not tick the task off.
    host.repeatCfgs.cfg1 = cfg;
    host.tasks.created.repeatCfgId = 'cfg1';
    brain.refresh('tasks');
    await settle();
    expect((await brain.state()).view.active?.stations[0]?.state).toBe('current');
    brain.stop();

    // The next day, after a restart: only the day's own instance is left.
    host.today = '2026-11-17';
    delete host.tasks.created;
    const id = 'rpt_cfg1_2026-11-17';
    host.tasks[id] = { id, isDone: false, repeatCfgId: 'cfg1', dueDay: '2026-11-17' };
    const next = createBrain(options);
    expect((await next.state()).view.active?.stations[0]?.state).toBe('current');

    Object.assign(host.tasks[id], { isDone: true, doneOn: noon('2026-11-17') });
    next.refresh('tasks');
    await settle();
    expect((await next.state()).view.active?.stations[0]?.completions).toBe(1);
  });
});
