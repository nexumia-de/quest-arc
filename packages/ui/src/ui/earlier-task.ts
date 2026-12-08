import type { PluginTaskRepeatCfg, Task } from '@super-productivity/plugin-api';

import { t } from '../shared/texts';
import { h } from './dom';
import { endsBy } from './repeat';
import type { Context } from './screen';

/**
 * Flow C, step 4 (docs/behaviour.md): the task of the station before,
 * when the next one gets its own. Super Productivity's user ends or
 * changes it there, so the plugin leads to it. A host that keeps the
 * tasks itself (`host.stopHabit`, the standalone app) offers two equal
 * choices instead (#195): **Replace the Earlier Task** stops its repeat
 * with today, with Undo; **Keep Both** writes nothing. The choice stays
 * in the screen's draft.
 */
export const earlierTask = (
  ctx: Context,
  task: Task,
  cfg: PluginTaskRepeatCfg | undefined,
): Node => {
  const btn = (label: string, onclick: () => void) =>
    h('button', { class: 'qa-btn qa-btn-secondary', type: 'button', onclick }, label);
  const { draft, host } = ctx;
  const stopHabit = host.stopHabit;
  const cfgId = task.repeatCfgId;
  if (!stopHabit || !cfgId)
    return h(
      'div',
      { class: 'qa-stack' },
      h('p', { class: 'qa-muted' }, t('ui.setup.earlier')),
      btn(t('ui.setup.open-earlier'), () => void host.selectTask(task.id)),
    );

  const undo = draft.earlierUndo as (() => Promise<void>) | undefined;
  if (undo || endsBy(cfg, ctx.state.view.todayStr))
    return h(
      'div',
      { class: 'qa-stack' },
      h('p', { class: 'qa-muted' }, t('ui.setup.replaced')),
      undo
        ? btn(t('ui.action.undo'), () => {
            delete draft.earlierUndo;
            void undo().then(() => ctx.redraw());
          })
        : null,
    );
  if (draft.earlierKept) return h('p', { class: 'qa-muted' }, t('ui.setup.kept'));
  return h(
    'div',
    { class: 'qa-stack' },
    h('p', { class: 'qa-muted' }, t('ui.setup.replace-text', { title: task.title })),
    btn(t('ui.setup.replace'), () => {
      void stopHabit(cfgId).then((undoStop) => {
        draft.earlierUndo = undoStop;
        ctx.redraw();
      });
    }),
    btn(t('ui.setup.keep-both'), () => {
      draft.earlierKept = true;
      ctx.redraw();
    }),
  );
};
