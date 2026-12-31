import { withdraw, type RunView } from '@questarc/engine';

import { t } from '../shared/texts';
import { h } from './dom';
import { configOfStage, growingConfigs } from './growing-configs';
import { endsBy } from './repeat';
import type { Context } from './screen';

/**
 * The message after **End journey** (docs/behaviour.md, screen 4), on
 * the home and on a journey: **Undo** withdraws the one record ending
 * wrote. A host that keeps the tasks itself (`host.stopHabit`, the
 * standalone app) also offers **Stop the Task Too** for the task of the
 * station the journey stood at (#195); Undo then takes that back too.
 */

export interface Ended {
  readonly runId: string;
  readonly title: string;
  /** The repeat of the station's task, when the host can stop it. */
  readonly cfgId?: string;
  /** Set once the task was stopped: takes that back. */
  readonly undoStop?: () => Promise<void>;
}

/**
 * What to keep in the home's draft after ending `run`: the task's
 * repeat, if it can be stopped. Not when it is gone or ends anyway, nor
 * when another open journey grows the same repeat: only ending that one
 * stops it.
 */
export const endedDraft = async (
  ctx: Context,
  run: RunView,
  stageId: string | undefined,
  title: string,
): Promise<Ended> => {
  const { runId } = run;
  if (!ctx.host.stopHabit || stageId === undefined) return { runId, title };
  const { tasks, taskRepeatCfgs } = await ctx.host.getAppState();
  const cfgOfTask = (taskId: string) => tasks[taskId]?.repeatCfgId ?? undefined;
  const cfgId = configOfStage(ctx.state.records, cfgOfTask)(run, stageId);
  const cfg = cfgId ? taskRepeatCfgs[cfgId] : undefined;
  return cfgId &&
    cfg &&
    !endsBy(cfg, ctx.state.view.todayStr) &&
    !growingConfigs(ctx.state, cfgOfTask, runId).has(cfgId)
    ? { runId, title, cfgId }
    : { runId, title };
};

const button = (label: string, onclick: () => void, id?: string): Node =>
  h(
    'button',
    { class: 'qa-btn qa-btn-text', type: 'button', onclick, ...(id ? { id } : {}) },
    label,
  );

const UNDO_ID = 'qa-ended-undo';

export const endedBanner = (ctx: Context): HTMLElement | null => {
  const ended = ctx.draft.ended as Ended | undefined;
  // Removed on the shelf since (#259): there is no end to take back.
  if (!ended || !ctx.state.records[`run:${ended.runId}`]) return null;
  const { stopHabit } = ctx.host;
  const undo = () => {
    delete ctx.draft.ended;
    void ended.undoStop?.();
    void ctx.write(withdraw(`run-end:${ended.runId}`));
  };
  const stop = async () => {
    if (!stopHabit || !ended.cfgId) return;
    const undoStop = await stopHabit(ended.cfgId);
    ctx.draft.ended = { ...ended, undoStop };
    ctx.redraw();
    // The button is gone: the keyboard stays on the message, at its Undo.
    document.getElementById(UNDO_ID)?.focus();
  };
  return h(
    'div',
    { class: 'qa-banner', role: 'status' },
    h(
      'p',
      {},
      t(ended.undoStop ? 'ui.banner.ended-stopped' : 'ui.banner.ended', { title: ended.title }),
    ),
    button(t('ui.action.undo'), undo, UNDO_ID),
    stopHabit && ended.cfgId && !ended.undoStop
      ? button(t('ui.banner.stop-task'), () => void stop())
      : null,
  ) as HTMLElement;
};
