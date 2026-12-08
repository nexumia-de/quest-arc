import { isSupported, toRepeatCfg, type HostRepeatCfg, type Schedule } from '@questarc/engine';
import type { PluginTaskRepeatCfg, Task } from '@super-productivity/plugin-api';

import { t } from '../shared/texts';

/**
 * Super Productivity's recurring tasks as the view needs them: which can be
 * bound to a stage (game rules §2, due days), their schedule in words, and
 * the task to open for a repeat config.
 */

const DAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;
const SHORT = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

export const supported = (cfg: PluginTaskRepeatCfg): boolean =>
  isSupported(toRepeatCfg(cfg as unknown as HostRepeatCfg));

/** The schedule of a supported config in story-format terms. */
export const scheduleOf = (cfg: PluginTaskRepeatCfg): Schedule | undefined => {
  if (!supported(cfg)) return undefined;
  if (cfg.repeatCycle === 'DAILY') {
    return cfg.repeatEvery === 1 ? { type: 'daily' } : { type: 'everyNDays', n: cfg.repeatEvery };
  }
  return {
    type: 'weekdays',
    days: SHORT.filter((_, i) => cfg[DAYS[i] as keyof PluginTaskRepeatCfg]),
  };
};

/** A live task of the config to open: an open one first, else the newest. */
export const taskOfCfg = (tasks: readonly Task[], cfgId: string): Task | undefined =>
  tasks
    .filter((task) => task.repeatCfgId === cfgId)
    .sort((a, b) => Number(a.isDone) - Number(b.isDone) || (b.created ?? 0) - (a.created ?? 0))[0];

/**
 * A live task of a binding's repeat to open. A binding written before
 * its task repeated names no config: the bound task's own is used, as
 * the engine does.
 */
export const taskOfBinding = (
  tasks: readonly Task[],
  binding: { taskId?: string; repeatCfgId?: string } | undefined,
): Task | undefined => {
  const cfgId =
    binding?.repeatCfgId ?? tasks.find((task) => task.id === binding?.taskId)?.repeatCfgId;
  return cfgId ? taskOfCfg(tasks, cfgId) : undefined;
};

/**
 * A repeat that has ended by its end date counts as gone for the earlier
 * task of a station walked again (game rules §4, stepping back).
 */
export const hasEnded = (cfg: PluginTaskRepeatCfg | undefined, today: string): boolean => {
  const until = endDay(cfg);
  return until !== undefined && until < today;
};

/** The repeat makes no task after today: it was stopped (#195) or its end date is today or past. */
export const endsBy = (cfg: PluginTaskRepeatCfg | undefined, today: string): boolean => {
  const until = endDay(cfg);
  return until !== undefined && until <= today;
};

const endDay = (cfg: PluginTaskRepeatCfg | undefined): string | undefined => {
  const until = (cfg as { repeatUntilDay?: string | null } | undefined)?.repeatUntilDay;
  return typeof until === 'string' && until !== '' ? until : undefined;
};

export const scheduleText = (schedule: Schedule, weekdayName: (d: string) => string): string => {
  if (schedule.type === 'daily') return t('ui.schedule.daily');
  if (schedule.type === 'everyNDays') return t('ui.schedule.every-n', { n: schedule.n });
  return t('ui.schedule.weekdays', { days: schedule.days.map(weekdayName).join(', ') });
};
