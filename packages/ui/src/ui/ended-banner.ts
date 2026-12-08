import { withdraw } from '@questarc/engine';

import { t } from '../shared/texts';
import { h } from './dom';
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

/** What to keep in the home's draft after ending `runId`: the task's repeat, if it can be stopped. */
export const endedDraft = async (
  ctx: Context,
  runId: string,
  stageId: string | undefined,
  title: string,
): Promise<Ended> => {
  if (!ctx.host.stopHabit || stageId === undefined) return { runId, title };
  const binding = ctx.state.records[`binding:${runId}:${stageId}`] as
    { taskId?: string; repeatCfgId?: string } | undefined;
  // A binding written before its task repeated names no config: the task's own is used.
  const cfgId =
    binding?.repeatCfgId ??
    (binding?.taskId
      ? (await ctx.host.getAppState()).tasks[binding.taskId]?.repeatCfgId
      : undefined);
  return cfgId ? { runId, title, cfgId } : { runId, title };
};

const button = (label: string, onclick: () => void): Node =>
  h('button', { class: 'qa-btn qa-btn-text', type: 'button', onclick }, label);

export const endedBanner = (ctx: Context): HTMLElement | null => {
  const ended = ctx.draft.ended as Ended | undefined;
  if (!ended) return null;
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
  };
  return h(
    'div',
    { class: 'qa-banner', role: 'status' },
    h(
      'p',
      {},
      t(ended.undoStop ? 'ui.banner.ended-stopped' : 'ui.banner.ended', { title: ended.title }),
    ),
    button(t('ui.action.undo'), undo),
    stopHabit && ended.cfgId && !ended.undoStop
      ? button(t('ui.banner.stop-task'), () => void stop())
      : null,
  ) as HTMLElement;
};
