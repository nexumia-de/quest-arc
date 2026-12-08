import {
  checkPlan,
  chooseBuild,
  startJourney,
  THINGS_PER_PLACE,
  type BuildChoice,
} from '@questarc/engine';

import { newRunId } from '../../shared/run-id';
import { t } from '../../shared/texts';
import { h } from '../dom';
import { buildChooser, buildSummary, firstVersion } from '../journey/build-choice';
import { shortDate, startChoices, startDayOf, type StartChoice } from '../journey/format';
import { chosenMoment, momentPart } from '../journey/moment';
import { planCheckFields } from '../journey/plan-check';
import type { Context, Screen } from '../screen';

/**
 * Screen 3, start a journey (issue #52): the moment it starts from, one
 * of the user's or a new one in their words (design rule 2, #96), the
 * user's own reason, optional
 * and never focused on open (design rule 5), a self-chosen start day, the
 * optional plan check, collapsed (design rule 6), and what the journey
 * builds (screen 3a in place, #100).
 */

export const startScreen = (
  ctx: Context,
  journeyId: string,
  anchorId?: string,
  momentGiven = false,
): Screen => {
  const { view, journeys } = ctx.state;
  const journey = journeys.find((j) => j.id === journeyId);
  if (!journey) return { title: t('ui.app.name'), body: h('p', {}, t('ui.error.gone')) };
  const today = view.todayStr;
  const offered = startChoices(today);
  // A choice the list no longer offers (Tomorrow, after midnight) falls back to Today.
  const chosenDay = (): StartChoice => {
    const when = (ctx.draft.when as StartChoice | undefined) ?? 'today';
    return offered.includes(when) ? when : 'today';
  };
  const choice = chosenDay();
  // Read from the draft when asked: picking a date does not redraw the screen (#182).
  const dayOf = (value: StartChoice) =>
    startDayOf(value, ctx.draft.date as string | undefined, today);
  const active = view.active && journeys.find((j) => j.id === view.active?.journeyId);

  const option = (value: StartChoice, label: string) =>
    h(
      'label',
      { class: 'qa-option' },
      h('input', {
        type: 'radio',
        name: 'qa-when',
        value,
        checked: value === choice,
        onchange: () => {
          ctx.draft.when = value;
          ctx.redraw();
        },
      }),
      h('span', { class: 'qa-option-title' }, label),
    );

  // A further journey at a moment that has its thing builds another thing of the same kind here: nothing to choose.
  const here = () =>
    view.valley.find((p) => p.anchorId === ((ctx.draft.anchor as string | undefined) ?? anchorId));
  const further = () => (here()?.things.length ?? 0) > 0;
  const full = () => (here()?.things.length ?? 0) >= THINGS_PER_PLACE;
  const build = (ctx.draft.build as BuildChoice | undefined) ?? {};
  const check = (ctx.draft.check ??= {}) as Record<string, string | undefined>;

  const start = async () => {
    const moment = chosenMoment(ctx, anchorId);
    if (!moment) return;
    const runId = newRunId();
    const chosen = Object.keys(build).length > 0 && !further() ? chooseBuild(runId, build) : {};
    const planned = checkPlan(runId, check);
    await ctx.write({
      ...moment.records,
      ...startJourney({
        runId,
        journey,
        startDay: dayOf(chosenDay()),
        today,
        why: (ctx.draft.why as string | undefined) ?? '',
        ...(view.active ? { activeRunId: view.active.runId } : {}),
        anchor: moment.anchor,
      }),
      ...chosen,
      ...(Object.values(planned)[0] ? planned : {}),
    });
    ctx.reset({ name: 'journey' });
    ctx.go({ name: 'setup' });
  };

  const why = h('textarea', {
    id: 'qa-why',
    class: 'qa-textarea',
    rows: 3,
    oninput: (event: Event) => {
      ctx.draft.why = (event.target as HTMLTextAreaElement).value;
    },
  }) as HTMLTextAreaElement;
  why.value = (ctx.draft.why as string | undefined) ?? '';

  return {
    title: t(journey.title),
    body: h(
      'div',
      { class: 'qa-stack' },
      momentPart(ctx, journey, anchorId, momentGiven),
      h(
        'div',
        { class: 'qa-field' },
        h('label', { for: 'qa-why', class: 'qa-section-title' }, t('ui.start.why')),
        journey.why ? h('p', { class: 'qa-muted' }, t(journey.why)) : null,
        why,
        h('p', { class: 'qa-muted qa-small' }, t('ui.start.why.private')),
      ),
      h(
        'fieldset',
        { class: 'qa-fieldset' },
        h('legend', { class: 'qa-section-title' }, t('ui.start.when')),
        option('today', t('ui.start.today')),
        offered.includes('tomorrow')
          ? option('tomorrow', t('ui.start.tomorrow', { date: shortDate(dayOf('tomorrow')) }))
          : null,
        option('monday', t('ui.start.monday', { date: shortDate(dayOf('monday')) })),
        option('month', t('ui.start.month', { date: shortDate(dayOf('month')) })),
        option('date', t('ui.start.date')),
        choice === 'date'
          ? h('input', {
              type: 'date',
              class: 'qa-input',
              'aria-label': t('ui.start.date'),
              min: today,
              value: dayOf('date'),
              onchange: (event: Event) => {
                ctx.draft.date = (event.target as HTMLInputElement).value;
              },
            })
          : null,
      ),
      h(
        'details',
        {
          class: 'qa-details',
          open: !!ctx.draft.checkOpen,
          ontoggle: (event: Event) => {
            ctx.draft.checkOpen = (event.target as HTMLDetailsElement).open;
          },
        },
        h('summary', { class: 'qa-section-title' }, t('ui.check.summary')),
        h('div', { class: 'qa-stack' }, ...planCheckFields(check)),
      ),
      further()
        ? h(
            'section',
            { class: 'qa-fieldset' },
            h('h2', { class: 'qa-section-title' }, t('ui.build.title')),
            h('p', { class: 'qa-muted' }, t(full() ? 'ui.start.full' : 'ui.start.grows-on')),
          )
        : buildPart(ctx, journey, build),
      active
        ? h('p', { class: 'qa-callout' }, t('ui.start.pauses', { title: t(active.title) }))
        : null,
    ),
    actions: [
      h(
        'button',
        { class: 'qa-btn qa-btn-primary', type: 'button', onclick: start },
        t(active ? 'ui.start.pause-and-start' : 'ui.start.start'),
      ),
    ],
  };
};

/** What you build: the first version, the choice in words, Change in place. */
const buildPart = (ctx: Context, journey: Parameters<typeof buildSummary>[0], build: BuildChoice) =>
  h(
    'section',
    { class: 'qa-fieldset' },
    h('h2', { class: 'qa-section-title' }, t('ui.build.title')),
    h(
      'div',
      { class: 'qa-build-pick' },
      firstVersion(journey, build),
      h('p', {}, t('ui.build.start', { summary: buildSummary(journey, build) })),
    ),
    ctx.draft.buildOpen
      ? buildChooser(journey, build, (next) => {
          ctx.draft.build = next;
          ctx.redraw();
        })
      : h(
          'button',
          {
            class: 'qa-btn qa-btn-secondary',
            type: 'button',
            onclick: () => {
              ctx.draft.buildOpen = true;
              ctx.redraw();
            },
          },
          t('ui.build.change'),
        ),
  );
