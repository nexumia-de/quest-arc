import { t } from '../../shared/texts';
import { h } from '../dom';
import { removeDataControl } from '../remove-data';
import type { Context, Screen } from '../screen';

/** Screen 8: the side panel, what motivates, and what QuestArc stores. */
export const settingsScreen = (ctx: Context): Screen => ({
  title: t('ui.settings.title'),
  noSettings: true,
  body: h(
    'div',
    { class: 'qa-stack' },
    ctx.sidePanel && ctx.state.sidePanel !== undefined
      ? h(
          'label',
          { class: 'qa-card qa-switch-row' },
          h('input', {
            type: 'checkbox',
            role: 'switch',
            checked: ctx.state.sidePanel,
            onchange: (event: Event) =>
              void ctx.sidePanel?.((event.target as HTMLInputElement).checked),
          }),
          h(
            'span',
            { class: 'qa-option-text' },
            h('span', { class: 'qa-section-title' }, t('ui.settings.panel')),
            h('span', { class: 'qa-muted' }, t('ui.settings.panel.text')),
          ),
        )
      : null,
    h(
      'button',
      {
        class: 'qa-card qa-card-button',
        type: 'button',
        onclick: () => ctx.go({ name: 'motivates' }),
      },
      h('span', { class: 'qa-section-title' }, t('ui.settings.motivates')),
      h('span', { class: 'qa-muted' }, t('ui.settings.motivates.text')),
    ),
    h(
      'section',
      { class: 'qa-card' },
      h('h2', { class: 'qa-section-title' }, t('ui.settings.data.title')),
      h('p', { class: 'qa-muted' }, t('ui.settings.data.text')),
      removeData(ctx),
    ),
  ),
});

/** Removes QuestArc's own records, never tasks, after asking (remove-data.ts). */
const removeData = (ctx: Context): Node => {
  // A removed record stays as an empty value until the records are read again.
  const keys = Object.keys(ctx.state.records).filter((key) => ctx.state.records[key] !== '');
  return removeDataControl({
    count: keys.length,
    confirming: ctx.draft.confirmRemove === true,
    setConfirming: (on) => {
      ctx.draft.confirmRemove = on;
      ctx.redraw();
    },
    remove: () =>
      void ctx
        .write(Object.fromEntries(keys.map((key) => [key, ''])))
        .then(() => ctx.reset({ name: 'welcome' })),
  });
};
