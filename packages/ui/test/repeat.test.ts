import type { PluginAppState } from '@super-productivity/plugin-api';
import { describe, expect, it } from 'vitest';

import { followable, hasUnusedRepeat } from '../src/ui/repeat';

// Only the fields `hasUnusedRepeat` reads; the rest of the app state does not matter here.
const appWith = (
  cfgs: Record<string, { isPaused?: boolean; repeatCycle?: string; repeatUntilDay?: string }>,
  tasks: Record<string, { repeatCfgId: string }> = {},
): PluginAppState =>
  ({
    taskRepeatCfgs: Object.fromEntries(
      Object.entries(cfgs).map(([id, cfg]) => [
        id,
        { id, isPaused: false, repeatCycle: 'DAILY', repeatEvery: 1, ...cfg },
      ]),
    ),
    tasks: Object.fromEntries(
      Object.entries(tasks).map(([id, task]) => [id, { id, isDone: false, ...task }]),
    ),
  }) as unknown as PluginAppState;

const TODAY = '2026-12-22';

describe('"Use an existing task" is offered (#201)', () => {
  it('not in a fresh app without recurring tasks', () => {
    expect(hasUnusedRepeat(appWith({}), {}, TODAY)).toBe(false);
  });

  it('not when every followable repeat belongs to a journey', () => {
    const records = {
      'binding:r1:water': { taskId: 't1', repeatCfgId: 'c1' },
      // a binding written before its task repeated names only the task
      'binding:r2:walk': { taskId: 't2' },
    };
    const app = appWith(
      { c1: {}, c2: {} },
      { t1: { repeatCfgId: 'c1' }, t2: { repeatCfgId: 'c2' } },
    );
    expect(hasUnusedRepeat(app, records, TODAY)).toBe(false);
  });

  it('not for paused or unsupported repeats', () => {
    expect(
      hasUnusedRepeat(
        appWith({ c1: { isPaused: true }, c2: { repeatCycle: 'YEARLY' } }),
        {},
        TODAY,
      ),
    ).toBe(false);
  });

  it('when a supported repeat is followed by no journey, e.g. after an import', () => {
    const records = { 'binding:r1:water': { taskId: 't1', repeatCfgId: 'c1' }, settings: '' };
    expect(hasUnusedRepeat(appWith({ c1: {}, c2: {} }), records, TODAY)).toBe(true);
  });

  it('not for a repeat that was stopped (#195), also not the earlier station’s', () => {
    const app = appWith({
      today: { repeatUntilDay: TODAY },
      earlier: { repeatUntilDay: '2026-12-21' },
    });
    expect(followable(app, TODAY)).toEqual([]);
    expect(hasUnusedRepeat(app, {}, TODAY, 'today')).toBe(false);
    const later = appWith({ c1: { repeatUntilDay: '2026-12-23' } });
    expect(hasUnusedRepeat(later, {}, TODAY)).toBe(true);
  });

  it("when its journey was ended, or it is the earlier station's task to take again", () => {
    const app = appWith({ c1: {} });
    const bound = { 'binding:r1:water': { taskId: 't1', repeatCfgId: 'c1' } };
    expect(hasUnusedRepeat(app, { ...bound, 'run-end:r1': { day: '2026-12-01' } }, TODAY)).toBe(
      true,
    );
    expect(hasUnusedRepeat(app, { ...bound, 'run-end:r1': '' }, TODAY)).toBe(false);
    expect(hasUnusedRepeat(app, bound, TODAY, 'c1')).toBe(true);
  });
});
