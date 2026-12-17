import { withdraw } from '@questarc/engine';

import { t } from '../../shared/texts';
import { art } from '../art-store';
import { h } from '../dom';
import { habitBanners } from '../habit-banners';
import type { Context, Screen } from '../screen';
import { confirmCard, growingStep } from '../valley/growing';
import { placeCard, swapScene, watchFit } from '../valley/fit';
import { cardFirst, sceneHeight, valleyModel } from '../valley/model';
import { valleyScene } from '../valley/scene';
import { readOnlyScreen } from './read-only';

/** The free height last measured, so a home drawn again starts at it (valley/fit.ts). */
let lastFree: number | undefined;

/**
 * Screen 0, the home (docs/behaviour.md, #114): the Valley, the user's
 * moments as places along one path through the day, drawn from the
 * engine's `valley` view and layout. Below it, within thumb reach: the
 * growing step as a card that opens its journey, the banners, and the
 * main action **A New Moment**; the card stands above the scene where
 * the scene cannot shrink enough to leave the card in view (#213).
 * A place opens when tapped: the journey for the growing one, the moment
 * otherwise. Where no moment stands yet the land is plain, with the path.
 */
export const homeScreen = (ctx: Context): Screen => {
  const { view, journeys } = ctx.state;
  const readOnly = view.readOnly.find((r) => r.state === 'active');
  if (readOnly) return readOnlyScreen(ctx, readOnly);
  const ended = ctx.draft.ended as { runId: string; title: string } | undefined;
  // The scene is as wide as the page up to 440 px, from 640 px beside a card of at least
  // 240 px (style.css), and two thirds of the window high, less where the growing card
  // below it would not fit on the first screen (#197).
  // Read at every fit, as the window may have turned since the screen was drawn.
  const pixels = () => {
    const viewport = document.documentElement.clientWidth;
    const page = viewport - 32;
    return Math.min(440, Math.max(viewport >= 640 ? page - 24 - 240 : page, 1));
  };
  const heightFor = (free: number | undefined) =>
    sceneHeight(window.innerHeight, pixels(), view.valley.length, free);
  const draw = (height: number, again = false) =>
    valleyScene(
      valleyModel(view.valley, view.anchors, journeys, art(), { height }),
      ({ view: place }) =>
        ctx.go(place.growing ? { name: 'journey' } : { name: 'place', anchorId: place.anchorId }),
      t('ui.valley.label'),
      again,
    );
  const active = view.anchors.some((a) => a.growing) ? view.active : undefined;
  const growing = active ? growingStep(ctx, active) : null;
  let height = heightFor(growing ? lastFree : undefined);
  let scene = draw(height);
  const first = growing !== null && cardFirst(view.valley.length, lastFree);
  // The card is the first in the column below or beside the scene, or right above it (#213).
  const side = h(
    'div',
    { class: 'qa-home-side qa-stack' },
    growing,
    ...view.anchors.map((anchor) => confirmCard(ctx, anchor)),
    ended
      ? h(
          'div',
          { class: 'qa-banner', role: 'status' },
          h('p', {}, t('ui.banner.ended', { title: ended.title })),
          h(
            'button',
            {
              class: 'qa-btn qa-btn-text',
              type: 'button',
              onclick: () => {
                delete ctx.draft.ended;
                void ctx.write(withdraw(`run-end:${ended.runId}`));
              },
            },
            t('ui.action.undo'),
          ),
        )
      : null,
    ...habitBanners(ctx),
    view.anchors.length === 0
      ? h(
          'div',
          { class: 'qa-empty' },
          h('h2', { class: 'qa-heading' }, t('ui.home.empty.title')),
          h('p', { class: 'qa-muted' }, t('ui.home.empty.text')),
        )
      : null,
  );
  const body = h('div', { class: 'qa-home' }, scene.element, side);
  if (growing && first) placeCard(scene.element, side, growing, true);
  // Once the screen stands, the scene takes what is free above the card (valley/fit.ts).
  // The first fit comes before the scene was shown, so what grows in it grows in its swap.
  let shown = false;
  const onDrawn = (main: HTMLElement) => {
    if (!growing) return;
    watchFit(
      main,
      () => scene.element,
      growing,
      (free) => {
        const again = !shown;
        shown = true;
        lastFree = free;
        placeCard(scene.element, side, growing, cardFirst(view.valley.length, free), main);
        const next = heightFor(free);
        if (next === height) return;
        const drawn = scene.element;
        height = next;
        scene = draw(next, again);
        swapScene(main, drawn, scene.element, growing);
      },
    );
  };
  return {
    title: t('ui.app.name'),
    menu: [{ label: t('ui.shelf.title'), onSelect: () => ctx.go({ name: 'shelf' }) }],
    onDrawn,
    body,
    actions: [
      h(
        'button',
        {
          class: `qa-btn ${view.active ? 'qa-btn-secondary' : 'qa-btn-primary'}`,
          type: 'button',
          onclick: () => ctx.go({ name: 'choose' }),
        },
        t('ui.anchor.new'),
      ),
    ],
  };
};
