/**
 * Keeps the growing card on the first screen (#197, docs/behaviour.md
 * screen 0, "Size"): the scene takes what the page leaves free above the
 * whole card, measured where the screen stands (header, action bar, the
 * app's tab bar and a message bar all take their part). Measured again
 * whenever the scrolling page or the card changes size, e.g. when the
 * view is shown or the window turns.
 */

import { rememberFocus, restoreFocus } from '../keep-focus';

/**
 * The scene's height in layout units (360 wide) that lets the card below
 * it end at the bottom of the scrolling page `main`; undefined where the
 * card stands beside the scene (640 px and wider), null while the page is
 * not shown (a hidden tab of the app).
 */
export const freeHeight = (
  main: HTMLElement,
  land: HTMLElement,
  card: HTMLElement,
): number | null | undefined => {
  const scene = land.querySelector<HTMLElement>('.qa-valley');
  const page = main.getBoundingClientRect();
  const box = land.getBoundingClientRect();
  const below = card.getBoundingClientRect();
  if (!scene || main.clientHeight === 0 || scene.clientWidth === 0) return null;
  if (below.top < box.bottom) return undefined;
  // From the page's top edge (its padding included) to the scene, and from the scene to the card's end.
  const above = box.top - page.top + main.scrollTop;
  const after = below.bottom - box.bottom;
  return ((main.clientHeight - above - after) * 360) / scene.clientWidth;
};

/**
 * Calls `fit` with the free height (or undefined) once the scene stands in
 * the page and whenever the page or the card changes size, until the scene
 * leaves the document. `land()` is the scene as drawn now (`fit` may swap it).
 */
export const watchFit = (
  main: HTMLElement,
  land: () => HTMLElement,
  card: HTMLElement,
  fit: (height: number | undefined) => void,
): void => {
  const observer = new ResizeObserver(() => {
    const now = land();
    if (!now.isConnected) {
      observer.disconnect();
      return;
    }
    const free = freeHeight(main, now, card);
    if (free !== null) fit(free);
  });
  observer.observe(main);
  observer.observe(card);
};

/**
 * Puts the scene `next` in the place of `drawn`: a focused place keeps the
 * keyboard (the message bar going away swaps the scene under it), and a
 * page scrolled down keeps the card where it stood on the screen.
 */
export const swapScene = (
  main: HTMLElement,
  drawn: HTMLElement,
  next: HTMLElement,
  card: HTMLElement,
): void => {
  const focus = rememberFocus(drawn);
  const top = card.getBoundingClientRect().top;
  drawn.replaceWith(next);
  restoreFocus(next, focus);
  if (main.scrollTop > 0) main.scrollTop += card.getBoundingClientRect().top - top;
};
