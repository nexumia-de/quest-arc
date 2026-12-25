import type { GameView, Snapshot } from '@questarc/engine';

import type { Records } from './records';

/**
 * A stage's task is created first and the user sets its repeat afterwards
 * (docs/decisions/recurring-task-setup.md), so its binding names only the
 * task. Super Productivity may delete that task on the next day, when it
 * was not ticked off, and make the day's own instance instead: only the
 * repeat leads from one to the other (#256). So once the host sees the
 * bound task repeat, it adds the repeat to the binding, also in place of
 * one that was deleted. A recorded repeat that still exists stays, as the
 * engine follows it. Runs the engine cannot read are left alone.
 */
export const bindingRepeatChanges = (
  view: GameView,
  records: Records,
  { tasks, repeatCfgs }: Pick<Snapshot, 'tasks' | 'repeatCfgs'>,
): Records => {
  const runs = new Set(
    [...(view.active ? [view.active] : []), ...view.paused, ...view.finished].map(
      (run) => run.runId,
    ),
  );
  const cfgIds = new Set(repeatCfgs.map((cfg) => cfg.id));
  const cfgOfTask = new Map(tasks.map((task) => [task.id, task.repeatCfgId]));
  const changes: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(records)) {
    const [kind, runId = ''] = key.split(':');
    if (kind !== 'binding' || !runs.has(runId) || typeof value !== 'object' || value === null)
      continue;
    const binding = value as { taskId?: string; repeatCfgId?: string };
    if (binding.repeatCfgId && cfgIds.has(binding.repeatCfgId)) continue;
    const repeatCfgId = cfgOfTask.get(binding.taskId ?? '');
    if (repeatCfgId && cfgIds.has(repeatCfgId)) changes[key] = { ...binding, repeatCfgId };
  }
  return changes;
};
