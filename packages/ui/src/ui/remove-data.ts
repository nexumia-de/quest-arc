import { t } from '../shared/texts';
import { h } from './dom';

/**
 * **Remove QuestArc's data** (issue #32): withdraws QuestArc's own
 * records, never tasks. It cannot be undone, so it asks first, in place
 * (AGENTS.md: ask only when undo is impossible). The settings screen and
 * the standalone app's Data tab (#201) both show it.
 */
export interface RemoveData {
  /** How many records QuestArc has; none, and nothing is offered. */
  readonly count: number;
  /** Whether the question is open. */
  readonly confirming: boolean;
  readonly setConfirming: (on: boolean) => void;
  readonly remove: () => void;
}

export const removeDataControl = (props: RemoveData): Node => {
  if (props.count === 0) return h('p', { class: 'qa-muted qa-small' }, t('ui.settings.data.none'));
  const button = (label: string, kind: string, onclick: () => void) =>
    h('button', { class: `qa-btn ${kind}`, type: 'button', onclick }, label);
  if (!props.confirming)
    return button(t('ui.settings.data.remove'), 'qa-btn-secondary', () =>
      props.setConfirming(true),
    );
  return h(
    'div',
    { class: 'qa-stack' },
    h('p', { role: 'alert' }, t('ui.settings.data.confirm')),
    button(t('ui.settings.data.remove-now'), 'qa-btn-danger', props.remove),
    button(t('ui.action.cancel'), 'qa-btn-text', () => props.setConfirming(false)),
  );
};
