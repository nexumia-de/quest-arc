/**
 * Keeps the growing card on the first screen (#197, docs/behaviour.md
 * screen 0, "Size"): the scene takes what the page leaves free above the
 * whole card, measured where the screen stands (header, action bar, the
 * app's tab bar and a message bar all take their part). Measured again
 * whenever the scrolling page or the card changes size, e.g. when the
 * view is shown or the window turns. Where the scene cannot shrink that
 * far (five or six places at 360 × 720), the card stands above it (#213).
 */

import { rememberFocus, restoreFocus } from '../keep-focus';

/**
 * The scene's height in layout units (360 wide) that lets the whole card
 * stand on the first screen together with the scene above it: the page's
 * height less what stands above the scene and card, the gap between them
 * and the card itself. The same whichever of the two stands first (#213),
 * so moving the card does not change it. Undefined where the card stands
 * beside the scene (640 px and wider), null while the page is not shown
 * (a hidden tab of the app).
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
  // Beside it in the wide layout, in either column.
  if (below.left >= box.right || below.right <= box.left) return undefined;
  const cardFirst = below.bottom <= box.top;
  // From the page's top edge (its padding included) to the first of the two, and from
  // there the gap between them and the card.
  const above = Math.min(box.top, below.top) - page.top + main.scrollTop;
  const after = cardFirst ? box.top - below.top : below.bottom - box.bottom;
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

/**
 * Puts the growing card right above the scene `land` (#213), where the
 * scene cannot shrink far enough to leave it on the first screen, or back
 * as the first in its column `side` below or beside the scene. The
 * banners stay in the column, so the scene still starts on the first
 * screen. The order is the page's, so the keyboard follows what is seen;
 * a focused card keeps the keyboard, and a page `main` scrolled down keeps
 * the card where it stood.
 */
export const placeCard = (
  land: Element,
  side: Element,
  card: Element,
  first: boolean,
  main?: HTMLElement,
): void => {
  if ((card.parentElement !== side) === first) return;
  const focused = document.activeElement;
  const top = card.getBoundingClientRect().top;
  if (first) land.before(card);
  else side.prepend(card);
  if (focused instanceof HTMLElement && focused !== document.activeElement)
    focused.focus({ preventScroll: true });
  if (main && main.scrollTop > 0) main.scrollTop += card.getBoundingClientRect().top - top;
};
