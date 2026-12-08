import { bindStage, skipStage } from '@questarc/engine';
import { planAnchor, taskAnchor } from '../../shared/plan';
import { t } from '../../shared/texts';
import { appState } from '../app-state';
import { h } from '../dom';
import { targetOf } from '../habit';
import { weekdayOfId } from '../journey/format';
import { pairField } from '../journey/pair';
import { reminderQuestion } from '../reminder';
import { hasEnded, hasUnusedRepeat, scheduleText, taskOfCfg } from '../repeat';
import type { Context, Screen } from '../screen';

/**
 * Flow B, set up the task (docs/decisions/recurring-task-setup.md): the
 * plugin cannot create a repeat, so it creates the task and opens it for
 * the user to set the repeat, or binds a recurring task the user already
 * has (offered only when one is not followed yet). A host that can create a repeat (`host.createHabit`) makes the
 * recurring task itself. It also handles a task that does not repeat yet, a repeat journeys
 * cannot follow, and a task that is gone. A stage the user already does
 * can be passed with "I Already Do This" (never the last one). The
 * optional "pair it with" field is asked here (design rule 7), and a
 * reminder on the task is suggested for the first weeks (rule 23). With
 * `runId` the task is for the habit a finished journey left, when its
 * repeat is gone (a habit brought back, flow F).
 */
export const setupScreen = (ctx: Context, runId?: string): Screen => {
  const { view, records } = ctx.state;
  const target = targetOf(ctx.state, runId);
  if (!target) return { title: t('ui.app.name'), body: h('p', {}, t('ui.error.gone')) };
  const { run, journey, index, stage } = target;
  const station = { state: target.state };
  if (station.state !== 'unbound' && station.state !== 'unsupported-repeat') {
    // Bound in the meantime (the repeat was set): back to where it shows.
    queueMicrotask(() => ctx.reset({ name: target.habit ? 'shelf' : 'journey' }));
  }

  const app = appState(ctx);
  const binding = records[`binding:${run.runId}:${stage.id}`] as
    { taskId?: string; repeatCfgId?: string } | undefined;
  const task = binding?.taskId ? app?.tasks[binding.taskId] : undefined;
  const suggested = scheduleText(stage.schedule, weekdayOfId);
  const prevStage = journey.stages[index - 1];
  const prevBinding = prevStage
    ? (records[`binding:${run.runId}:${prevStage.id}`] as
        { taskId?: string; repeatCfgId?: string } | undefined)
    : undefined;
  const prevTask =
    app && prevBinding?.repeatCfgId
      ? taskOfCfg(Object.values(app.tasks), prevBinding.repeatCfgId)
      : undefined;
  // The earlier station's task, which the set-up offers to take again.
  const offerEarlier = prevTask && !target.habit && station.state === 'unbound' && !task;

  const open = (taskId: string) => () => void ctx.host.selectTask(taskId);
  const create = async () => {
    const title = t('ui.setup.task-title', {
      anchor: taskAnchor(planAnchor(run.anchor), t(stage.plan.anchor)),
      action: t(stage.plan.action),
    });
    // A host that can create a repeat makes the recurring task, and the
    // stage is bound to it at once; the others leave the repeat to the user.
    const made = ctx.host.createHabit
      ? await ctx.host.createHabit({ title, schedule: stage.schedule })
      : { taskId: await ctx.host.addTask({ title }) };
    await ctx.write(
      bindStage({ runId: run.runId, stageId: stage.id, day: view.todayStr, ...made }),
    );
    await ctx.host.selectTask(made.taskId);
  };
  const btn = (label: string, onclick: () => void, primary = false) =>
    h(
      'button',
      {
        class: primary ? 'qa-btn qa-btn-primary' : 'qa-btn qa-btn-secondary',
        type: 'button',
        onclick,
      },
      label,
    );
  const pick = () => ctx.go({ name: 'pick-task', ...(runId ? { runId } : {}) });
  // The same screen then offers the next stage.
  const skip = skipStage(run, journey, view.todayStr);

  const plan = h('p', { class: 'qa-plan' });

  let message: string;
  let actions: Node[];
  if (station.state === 'unsupported-repeat') {
    message = t('ui.setup.unsupported');
    actions = [btn(t('ui.setup.other'), pick)];
    const cfgId = binding?.repeatCfgId ?? task?.repeatCfgId;
    const cfgTask = app && cfgId ? taskOfCfg(Object.values(app.tasks), cfgId) : undefined;
    if (cfgTask) actions.unshift(btn(t('ui.setup.open'), open(cfgTask.id), true));
  } else if (task && !task.repeatCfgId) {
    message = t('ui.setup.waiting', { schedule: suggested });
    actions = [btn(t('ui.setup.open'), open(task.id), true), btn(t('ui.setup.other'), pick)];
  } else {
    const ended = hasEnded(
      binding?.repeatCfgId ? app?.taskRepeatCfgs[binding.repeatCfgId] : undefined,
      view.todayStr,
    );
    // An existing task is offered only when there is one to use (#201),
    // the earlier station's among them.
    const existing =
      app !== undefined &&
      hasUnusedRepeat(app, records, offerEarlier ? prevBinding?.repeatCfgId : undefined);
    const key = ended
      ? 'ui.setup.ended'
      : binding && app && !task
        ? 'ui.setup.gone'
        : 'ui.setup.choose';
    message = t(existing ? key : `${key}-new`);
    actions = [
      btn(t('ui.setup.create'), () => void create(), true),
      ...(existing ? [btn(t('ui.setup.existing'), pick)] : []),
    ];
  }

  return {
    title: t('ui.setup.title'),
    body: h(
      'div',
      { class: 'qa-stack' },
      h(
        'section',
        { class: 'qa-card' },
        h('p', { class: 'qa-overline' }, t('ui.setup.plan')),
        plan,
        h('p', { class: 'qa-muted' }, t('ui.setup.suggested', { schedule: suggested })),
      ),
      h('p', {}, message),
      // The host's own reminder, for the first weeks (design rule 23).
      station.state === 'unbound'
        ? h('p', { class: 'qa-muted' }, reminderQuestion(run, 'ui.setup.reminder'))
        : null,
      pairField(ctx, run, stage, plan),
      offerEarlier
        ? h(
            'div',
            { class: 'qa-stack' },
            h('p', { class: 'qa-muted' }, t('ui.setup.earlier')),
            btn(t('ui.setup.open-earlier'), open(prevTask.id)),
          )
        : null,
      Object.keys(skip).length > 0
        ? h(
            'div',
            { class: 'qa-stack' },
            h('p', { class: 'qa-muted' }, t('ui.setup.skip')),
            btn(t('ui.action.skip-stage'), () => void ctx.write(skip)),
          )
        : null,
    ),
    actions,
  };
};
