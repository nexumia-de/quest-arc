import { proposeSteps, QUICK_AMOUNT, type Weekday } from '@questarc/engine';

import type { QuickDraft, QuickForm } from '../../adapter/brain';
import { t } from '../../shared/texts';
import { h } from '../dom';
import { weekdayOfId } from '../journey/format';

/** The fields of the quick form's questions (screen 2a, #89). */

const MEASURES = ['minutes', 'pages', 'times', 'same'] as const;
const WEEKDAYS: readonly Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

const radio = (group: string, checked: boolean, label: string, onPick: () => void): Node =>
  h(
    'label',
    { class: 'qa-option' },
    h('input', { type: 'radio', name: group, checked, onchange: onPick }),
    h('span', { class: 'qa-option-text' }, h('span', { class: 'qa-option-title' }, label)),
  );

/**
 * A number answer. Every valid number goes into the draft as it is typed,
 * so a redraw in between (a hook of the host) keeps it; `onDone` runs when
 * the field is left.
 */
const amount = (
  label: string,
  value: number | undefined,
  onNumber: (n: number) => void,
  onDone: () => void,
): { readonly field: Node; readonly input: HTMLInputElement } => {
  const input = h('input', {
    class: 'qa-input',
    type: 'number',
    inputmode: 'numeric',
    min: QUICK_AMOUNT.min,
    max: QUICK_AMOUNT.max,
    value: value ?? '',
    oninput: () => {
      const n = Number(input.value);
      if (Number.isInteger(n) && n >= QUICK_AMOUNT.min) onNumber(n);
    },
    onchange: onDone,
  }) as HTMLInputElement;
  return {
    field: h(
      'label',
      { class: 'qa-field' },
      h('span', { class: 'qa-section-title' }, label),
      input,
    ),
    input,
  };
};

/** Shows a number in a field that is still there; the same value is left alone. */
const show = (input: HTMLInputElement, value: number | undefined) => {
  const text = value === undefined ? '' : String(value);
  if (input.value !== text) input.value = text;
};

/** A text answer: the field, its hint and, after an empty Next, what is missing. */
export const wordsField = (
  draft: QuickDraft,
  missing: boolean,
  field: 'action' | 'anchor' | 'name',
  limit: number,
  label: string,
  hint: string,
): Node[] => {
  const input = h('input', {
    class: 'qa-input',
    type: 'text',
    maxlength: limit,
    autocomplete: 'off',
    'aria-label': label,
    'aria-describedby': `qa-quick-${field}-hint`,
    oninput: () => {
      draft[field] = input.value;
    },
  }) as HTMLInputElement;
  input.value = draft[field] ?? '';
  return [
    input,
    h('p', { id: `qa-quick-${field}-hint`, class: 'qa-muted qa-small' }, hint),
    missing ? h('p', { class: 'qa-callout', role: 'alert' }, t('ui.quick.missing')) : null,
  ].filter((node): node is HTMLElement => node !== null);
};

/**
 * How it grows: the measure, then a first and a last step; the steps
 * between are proposed (engine `proposeSteps`) and each can be changed.
 * Leaving a number field updates the other fields in place, never by a
 * redraw: the field the user taps next must still be there when the tap
 * lands (#198).
 */
export const measureFields = (draft: QuickDraft, redraw: () => void): Node[] => {
  const measures = MEASURES.map((measure) =>
    radio('qa-quick-measure', draft.measure === measure, t(`ui.quick.measure.${measure}`), () => {
      draft.measure = measure;
      redraw();
    }),
  );
  if (draft.measure === 'same') return [h('fieldset', { class: 'qa-fieldset' }, ...measures)];
  const steps = () => draft.steps ?? [];
  const inputs: HTMLInputElement[] = [];
  const list = h(
    'fieldset',
    { class: 'qa-fieldset' },
    h('legend', { class: 'qa-section-title' }, t('ui.quick.steps')),
    h('p', { class: 'qa-muted qa-small' }, t('ui.quick.steps.text')),
  );
  /** Every field shows the draft; the list keeps the fields it has and adds or drops the rest. */
  const sync = () => {
    const now = steps();
    show(first.input, now[0]);
    // A first step alone leaves "Last step" empty, so the digits typed
    // there are the last step, not appended to the first one.
    show(last.input, now.length > 1 || last.input.value !== '' ? now.at(-1) : undefined);
    now.forEach((value, i) => {
      const kept = inputs[i];
      if (kept) return show(kept, value);
      const step = amount(
        t('ui.quick.step', { n: i + 1 }),
        value,
        (n) => {
          const next = [...steps()];
          next[i] = n;
          draft.steps = next;
        },
        sync,
      );
      inputs.push(step.input);
      list.append(step.field);
    });
    for (const gone of inputs.splice(now.length)) gone.closest('label')?.remove();
    // One step has nothing between: the list is shown from two on.
    if (now.length < 2) list.remove();
    else if (!list.isConnected) last.field.parentNode?.insertBefore(list, last.field.nextSibling);
  };
  const first = amount(
    t('ui.quick.first'),
    steps()[0],
    (n) => {
      // Up to the last step the field shows, or the first alone.
      const to = Number(last.input.value);
      draft.steps = proposeSteps(n, last.input.value !== '' && Number.isInteger(to) ? to : n);
    },
    sync,
  );
  const last = amount(
    t('ui.quick.last'),
    steps().length > 1 ? steps().at(-1) : undefined,
    (n) => {
      draft.steps = proposeSteps(steps()[0] ?? 1, n);
    },
    sync,
  );
  sync();
  return [
    h('fieldset', { class: 'qa-fieldset' }, ...measures),
    first.field,
    last.field,
    ...(steps().length > 1 ? [list] : []),
  ];
};

/** How often: the three schedules journeys follow (game rules §2). */
export const scheduleFields = (draft: QuickDraft, redraw: () => void): Node[] => {
  const schedule = draft.schedule ?? { type: 'daily' };
  const set = (next: QuickForm['schedule']) => {
    draft.schedule = next;
    redraw();
  };
  const days = schedule.type === 'weekdays' ? schedule.days : [];
  return [
    h(
      'fieldset',
      { class: 'qa-fieldset' },
      radio('qa-quick-often', schedule.type === 'daily', t('ui.schedule.daily'), () =>
        set({ type: 'daily' }),
      ),
      radio('qa-quick-often', schedule.type === 'everyNDays', t('ui.quick.every-few'), () =>
        set({ type: 'everyNDays', n: 2 }),
      ),
      radio('qa-quick-often', schedule.type === 'weekdays', t('ui.quick.chosen-days'), () =>
        set({ type: 'weekdays', days: ['mon', 'wed', 'fri'] }),
      ),
    ),
    schedule.type === 'everyNDays'
      ? h(
          'label',
          { class: 'qa-field' },
          h('span', { class: 'qa-section-title' }, t('ui.quick.every-n')),
          h(
            'select',
            {
              class: 'qa-input',
              onchange: (event: Event) =>
                set({ type: 'everyNDays', n: Number((event.target as HTMLSelectElement).value) }),
            },
            ...[2, 3, 4, 5, 6, 7].map((n) =>
              h(
                'option',
                { value: n, selected: n === schedule.n },
                t('ui.schedule.every-n', { n }),
              ),
            ),
          ),
        )
      : null,
    schedule.type === 'weekdays'
      ? h(
          'fieldset',
          { class: 'qa-fieldset' },
          ...WEEKDAYS.map((day) =>
            h(
              'label',
              { class: 'qa-option' },
              h('input', {
                type: 'checkbox',
                checked: days.includes(day),
                onchange: (event: Event) => {
                  const on = (event.target as HTMLInputElement).checked;
                  const chosen = WEEKDAYS.filter((d) => (d === day ? on : days.includes(d)));
                  // At least one day: unticking the last one keeps it.
                  set({ type: 'weekdays', days: chosen.length > 0 ? chosen : [day] });
                },
              }),
              h(
                'span',
                { class: 'qa-option-text' },
                h('span', { class: 'qa-option-title' }, weekdayOfId(day)),
              ),
            ),
          ),
        )
      : null,
  ].filter((node): node is HTMLElement => node !== null);
};
