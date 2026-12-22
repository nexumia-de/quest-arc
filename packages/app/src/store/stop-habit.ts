import type { Dataset, StoredRepeatCfg } from './dataset';

/**
 * Stopping a habit (#195; design rule 24): the app ends the repeat the
 * user asks it to end, the way Super Productivity's repeat dialog does
 * with its end date: `repeatUntilDay` (inclusive) is today, so no task
 * is made after today. Nothing else is written: every task stays as it
 * is, done ones keep counting and an open one stays open
 * (docs/super-productivity-facts.md §5). Undo takes the end date back.
 */

/** The repeat's end date; an empty one in an imported backup is none, as in the engine. */
const endDay = (cfg: StoredRepeatCfg | undefined): string | undefined =>
  cfg?.repeatUntilDay || undefined;

/** Whether the habit makes no task after today: stopped today or earlier. */
export const isStopped = (cfg: StoredRepeatCfg, today: string): boolean => {
  const until = endDay(cfg);
  return until !== undefined && until <= today;
};

/** The habit has ended before today: its open tasks of earlier days are not Today's. */
export const hasEndedBefore = (cfg: StoredRepeatCfg | undefined, today: string): boolean => {
  const until = endDay(cfg);
  return until !== undefined && until < today;
};

const withCfg = (data: Dataset, cfg: StoredRepeatCfg): Dataset => ({
  ...data,
  taskRepeatCfg: {
    ...data.taskRepeatCfg,
    entities: { ...data.taskRepeatCfg.entities, [cfg.id]: cfg },
  },
});

/** Ends the repeat with today; one that is stopped already stays as it is. */
export const stopHabit = (data: Dataset, cfgId: string, today: string): Dataset => {
  const cfg = data.taskRepeatCfg.entities[cfgId];
  if (!cfg || isStopped(cfg, today)) return data;
  return withCfg(data, { ...cfg, repeatUntilDay: today });
};

/**
 * Undoes `stopHabit` of `day`: the end date it wrote goes, and the one
 * the repeat had before (a later day) comes back. Without a stop of that
 * day nothing changes.
 */
export const undoStop = (
  data: Dataset,
  cfgId: string,
  day: string,
  before: string | undefined,
): Dataset => {
  const cfg = data.taskRepeatCfg.entities[cfgId];
  if (!cfg || cfg.repeatUntilDay !== day) return data;
  const next: StoredRepeatCfg = { ...cfg };
  delete (next as { repeatUntilDay?: unknown }).repeatUntilDay;
  return withCfg(data, before ? { ...next, repeatUntilDay: before } : next);
};
