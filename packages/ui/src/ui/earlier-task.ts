import type { PluginAppState, Task } from '@super-productivity/plugin-api';

import { t } from '../shared/texts';
import { h } from './dom';
import { growingConfigs } from './growing-configs';
import { endsBy } from './repeat';
import type { Context } from './screen';

/**
 * Flow C, step 4 (docs/behaviour.md): the task of the station before,
 * when the next one gets its own. Super Productivity's user ends or
 * changes it there, so the plugin leads to it. A host that keeps the
 * tasks itself (`host.stopHabit`, the standalone app) offers two equal
 * choices instead (#195): **Replace the Earlier Task** stops its repeat
 * with today, with Undo; **Keep Both** writes nothing. The choice stays
 * in the screen's draft. A repeat another open journey grows is not
 * offered, the screen says why: only ending that journey stops it.
 */
export const earlierTask = (ctx: Context, task: Task, app: PluginAppState): Node => {
  const btn = (id: string, label: string, onclick: () => void) =>
    h('button', { id, class: 'qa-btn qa-btn-secondary', type: 'button', onclick }, label);
  const { draft, host } = ctx;
  const stopHabit = host.stopHabit;
  const cfgId = task.repeatCfgId;
  const grownElsewhere =
    !!cfgId &&
    growingConfigs(ctx.state, (taskId) => app.tasks[taskId]?.repeatCfgId ?? undefined).has(cfgId);
  if (stopHabit && grownElsewhere)
    return h('p', { class: 'qa-muted' }, t('ui.setup.earlier-grown'));
  if (!stopHabit || !cfgId)
    return h(
      'div',
      { class: 'qa-stack' },
      h('p', { class: 'qa-muted' }, t('ui.setup.earlier')),
      btn('qa-earlier-open', t('ui.setup.open-earlier'), () => void host.selectTask(task.id)),
    );

  // After a choice the keyboard stays on what took the button's place.
  const redrawAt = (id: string) => {
    ctx.redraw();
    document.getElementById(id)?.focus();
  };
  const undo = draft.earlierUndo as (() => Promise<void>) | undefined;
  if (undo || endsBy(app.taskRepeatCfgs[cfgId], ctx.state.view.todayStr))
    return h(
      'div',
      { class: 'qa-stack' },
      h('p', { id: 'qa-earlier-done', class: 'qa-muted', tabindex: -1 }, t('ui.setup.replaced')),
      undo
        ? btn('qa-earlier-undo', t('ui.action.undo'), () => {
            delete draft.earlierUndo;
            void undo().then(() => redrawAt('qa-earlier-replace'));
          })
        : null,
    );
  if (draft.earlierKept)
    return h('p', { id: 'qa-earlier-kept', class: 'qa-muted', tabindex: -1 }, t('ui.setup.kept'));
  return h(
    'div',
    { class: 'qa-stack' },
    h('p', { class: 'qa-muted' }, t('ui.setup.replace-text', { title: task.title })),
    btn('qa-earlier-replace', t('ui.setup.replace'), () => {
      void stopHabit(cfgId).then((undoStop) => {
        draft.earlierUndo = undoStop;
        redrawAt('qa-earlier-undo');
      });
    }),
    btn('qa-earlier-keep', t('ui.setup.keep-both'), () => {
      draft.earlierKept = true;
      redrawAt('qa-earlier-kept');
    }),
  );
};
