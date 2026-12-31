import { removeRun, type RecordChanges, type RunView } from '@questarc/engine';

import { t } from '../../shared/texts';
import { h } from '../dom';
import { shortDate } from '../journey/format';
import type { Context } from '../screen';

/**
 * The shelf's finished journeys (docs/behaviour.md, screen 7): title,
 * start and end day. One that was ended early can be removed (#259), at
 * once with **Undo** in the place of its row: it withdraws the run's
 * records, and Undo writes them back. Tasks and the moment stay.
 */

/** The journey removed last, kept while the shelf is open. */
interface Removed {
  readonly runId: string;
  readonly title: string;
  /** Its row's place in the list. */
  readonly at: number;
  /** The records as they were, in the order Undo writes them. */
  readonly undo: RecordChanges;
}

const UNDO_ID = 'qa-removed-undo';
const removeId = (runId: string): string => `qa-remove-${runId}`;

/** What was there before `changes`, last change first (`removeRun`: the run's own record comes back after the others). */
export const undoOf = (
  records: Readonly<Record<string, unknown>>,
  changes: RecordChanges,
): RecordChanges =>
  Object.fromEntries(
    Object.keys(changes)
      .reverse()
      .map((key) => [key, records[key] ?? '']),
  );

/** Writes, then moves the keyboard on: the button that was pressed is gone. */
const writeThenFocus = async (ctx: Context, changes: RecordChanges, id: string): Promise<void> => {
  await ctx.write(changes);
  document.getElementById(id)?.focus();
};

const removedRow = (ctx: Context, removed: Removed): Node =>
  h(
    'li',
    {},
    h(
      'div',
      { class: 'qa-banner', role: 'status' },
      h('p', {}, t('ui.preview.removed', { title: removed.title })),
      h(
        'button',
        {
          class: 'qa-btn qa-btn-text',
          type: 'button',
          id: UNDO_ID,
          onclick: () => void writeThenFocus(ctx, removed.undo, removeId(removed.runId)),
        },
        t('ui.action.undo'),
      ),
    ),
  );

const finishedRow = (ctx: Context, run: RunView, title: string, at: number): Node => {
  const { view, records } = ctx.state;
  const end = records[`run-end:${run.runId}`] as { day?: string; reason?: string } | undefined;
  const changes = removeRun(view, records, run.runId);
  const remove = () => {
    // Undo, not confirm (AGENTS.md).
    ctx.draft.removed = { runId: run.runId, title, at, undo: undoOf(records, changes) };
    void writeThenFocus(ctx, changes, UNDO_ID);
  };
  return h(
    'li',
    { class: 'qa-card' },
    h('p', { class: 'qa-plan' }, title),
    h(
      'p',
      { class: 'qa-muted qa-small' },
      t(end?.reason === 'abandoned' ? 'ui.shelf.ended' : 'ui.shelf.finished', {
        start: shortDate(run.startDay),
        end: end?.day ? shortDate(end.day) : '',
      }),
    ),
    Object.keys(changes).length > 0
      ? h(
          'button',
          {
            class: 'qa-btn qa-btn-secondary',
            type: 'button',
            id: removeId(run.runId),
            onclick: remove,
          },
          t('ui.preview.remove'),
        )
      : null,
  );
};

export const finishedCards = (ctx: Context): Node[] => {
  const { view, journeys } = ctx.state;
  const rows = view.finished
    .flatMap((run) => {
      const journey = journeys.find((j) => j.id === run.journeyId);
      return journey ? [{ run, title: t(journey.title) }] : [];
    })
    .map(({ run, title }, at) => finishedRow(ctx, run, title, at));
  const removed = ctx.draft.removed as Removed | undefined;
  // Not while the run still stands: before the write is done, when it failed, after Undo.
  if (removed && !view.finished.some((run) => run.runId === removed.runId))
    rows.splice(removed.at, 0, removedRow(ctx, removed));
  return rows;
};
