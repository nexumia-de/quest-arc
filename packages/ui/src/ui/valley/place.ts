import { MARKERS, type RunView, type ValleyPlace } from '@questarc/engine';

import { t } from '../../shared/texts';
import { art } from '../art-store';
import { h, icon, ICONS } from '../dom';
import { buildState, hueOf, versionRow } from '../journey/build';
import { buildWords } from '../ladder';
import type { Context } from '../screen';
import { minSceneHeight, valleyModel, type PlaceModel } from './model';
import { valleyScene } from './scene';

/**
 * The place piece drawn large (docs/behaviour.md, the place and the journey,
 * docs/journey-design.md "The place piece"): one place of the Valley's
 * layout as the setting of its pages, in the place's hue, the thing in its
 * version with the marker in front while its journey grows.
 */

/** The scene's height: one place fills it. */
export const PIECE_HEIGHT = 230;
/**
 * The least height the piece gives way to on the journey screen (#219,
 * journey/fit.ts): the Valley's least for one place (`minSceneHeight`).
 */
export const PIECE_MIN_HEIGHT = minSceneHeight(1);

/**
 * The place a run stands at: the place of its anchor, or, for a run from
 * before anchors, one made from its own build (nothing is stored for it).
 */
export const placeOfRun = (ctx: Context, run: RunView): ValleyPlace => {
  const { valley } = ctx.state.view;
  const found =
    valley.find((p) => p.things.some((each) => each.runId === run.runId)) ??
    valley.find((p) => p.anchorId === run.anchor?.id);
  if (found) return found;
  const { build } = run;
  return {
    anchorId: run.anchor?.id ?? '',
    name: '',
    side: 'right',
    hue: art().ladders[build.ladder]?.hue ?? '',
    marker: MARKERS.defaultMarker,
    things: [{ ...build, runId: run.runId, journeyId: run.journeyId, state: 'growing' }],
    unbuilt: [],
    growing: true,
    chosen: {},
  };
};

/**
 * The large piece of one place; `label` names it for screen readers (else the place in words).
 * `again`: the same piece drawn at another height, so what grows in it still grows.
 */
export const placePiece = (
  ctx: Context,
  place: ValleyPlace,
  label?: string,
  runId?: string,
  height = PIECE_HEIGHT,
  again = false,
): HTMLElement => {
  const { anchors } = ctx.state.view;
  const model = valleyModel([place], anchors, ctx.state.journeys, art(), {
    height,
    own: true,
    marker: true,
    ...(runId ? { runId } : {}),
  });
  const only: PlaceModel | undefined = model.places[0];
  const scene = valleyScene(model, undefined, label ?? only?.label ?? t('ui.valley.label'), again);
  // The pencil opens "Change this moment"; a run from before anchors has no moment yet.
  return h(
    'div',
    { class: 'qa-place-piece' },
    scene.element,
    place.anchorId
      ? h(
          'button',
          {
            class: 'qa-icon-btn qa-place-edit',
            'data-free': place.side === 'right' ? 'left' : 'right',
            type: 'button',
            title: t('ui.moment.change'),
            'aria-label': t('ui.moment.change'),
            onclick: () => ctx.go({ name: 'moment', anchorId: place.anchorId }),
          },
          icon(ICONS.edit),
        )
      : null,
  ) as HTMLElement;
};

/**
 * The upper part of a place's pages: the piece, and for the journey that
 * builds the place's thing (or at rest) the row of versions that stand and
 * one line of state. A journey beyond the place's things shows the piece only.
 */
export const placeSection = (
  ctx: Context,
  place: ValleyPlace,
  label?: string,
  runId?: string,
): HTMLElement => {
  // A journey's page: its own thing, or none (beyond the place's things). At rest: every thing.
  const shown = runId ? place.things.filter((each) => each.runId === runId) : place.things;
  const rows = shown.flatMap((thing) => {
    const ladder = art().ladders[thing.ladder];
    const journey = ctx.state.journeys.find((j) => j.id === thing.journeyId);
    if (!ladder) return [];
    const state = buildState({ ...thing, hue: '' }, journey);
    return [
      // Which journey grows which thing, where the place holds more than one.
      !runId && place.things.length > 1 && journey
        ? h('p', { class: 'qa-muted qa-small qa-build-state' }, t(journey.title))
        : null,
      // One version is the scene itself: the line under it is its caption (#202).
      thing.version > 1
        ? versionRow(ladder, thing.version, state, hueOf(place.hue, ladder), thing.skipped)
        : null,
      h('p', { class: 'qa-build-state' }, buildWords(ladder, thing.version, state)),
    ];
  });
  return h(
    'section',
    { class: 'qa-build', 'aria-label': t('ui.build.title') },
    h('div', { class: 'qa-build-scene' }, placePiece(ctx, place, label, runId)),
    ...rows,
  ) as HTMLElement;
};
