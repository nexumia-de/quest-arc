import type { RunView } from '@questarc/engine';

import type { State } from '../shared/protocol';

type Binding = { taskId?: string; repeatCfgId?: string } | undefined;

/**
 * The repeat config a run's stage is bound to. A binding written before
 * its task repeated names no config: the bound task's own is used, as the
 * engine does.
 */
export const configOfStage =
  (records: State['records'], cfgOfTask: (taskId: string) => string | undefined) =>
  (run: RunView, stageId: string): string | undefined => {
    const binding = records[`binding:${run.runId}:${stageId}`] as Binding;
    return binding?.repeatCfgId ?? (binding?.taskId ? cfgOfTask(binding.taskId) : undefined);
  };

/**
 * The repeat configs of the current stage of every open journey, active
 * or paused, but `exceptRunId` (#195): the step a journey grows, which
 * only ending that journey stops. The standalone app offers no stop for
 * them, also not when another journey ends or moves on.
 */
export const growingConfigs = (
  { view, records }: Pick<State, 'view' | 'records'>,
  cfgOfTask: (taskId: string) => string | undefined,
  exceptRunId?: string,
): Set<string> => {
  const cfgOf = configOfStage(records, cfgOfTask);
  return new Set(
    [...view.paused, ...(view.active ? [view.active] : [])]
      .filter((run) => run.runId !== exceptRunId)
      .flatMap((run) => {
        const stageId = run.stations[run.position.stage]?.stageId;
        const cfgId = stageId === undefined ? undefined : cfgOf(run, stageId);
        return cfgId ? [cfgId] : [];
      }),
  );
};
