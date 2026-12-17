/**
 * Keeps the first line of the journey screen's one notice on the first
 * screen on a phone (#219, docs/behaviour.md screen 4): the card area
 * takes what the page leaves under the build and scrolls, and while a
 * notice stands the place piece gives up height, down to the least for
 * one place, until the notice's first line stands in the card area's
 * view, above the fade. Measured again whenever the page or the card area
 * changes size, e.g. when the view is shown or the window turns; beside
 * the build (720 px and wider) the piece keeps its own height. Where more
 * of the card area is below its view, its end fades out (`data-more`,
 * style.css), also where the least height is not enough.
 */

import { swapScene } from '../valley/fit';
import { PIECE_HEIGHT, PIECE_MIN_HEIGHT } from '../valley/place';

/** The height of the fade at the card area's end in pixels (style.css, `.qa-card-area[data-more]`). */
const FADE = 24;

/**
 * The piece's height in layout units (360 wide, the scene `pixels` wide on the page)
 * when it is drawn `drawn` high and the notice's first line ends `short`
 * pixels below the card area's view (less than 0: above it). Rounded
 * down, so the line never ends a fraction of a pixel below the view.
 */
export const pieceHeight = (drawn: number, short: number, pixels: number): number =>
  Math.min(
    PIECE_HEIGHT,
    Math.max(PIECE_MIN_HEIGHT, Math.floor(drawn - (short * 360) / Math.max(pixels, 1))),
  );

/** Where the first line of `notice`'s text ends, the card area `area` scrolled to its top. */
const firstLineBottom = (area: HTMLElement, notice: HTMLElement): number => {
  const text = notice.querySelector('p, h2, h3') ?? notice;
  const range = document.createRange();
  range.selectNodeContents(text);
  const line = range.getClientRects()[0] ?? text.getBoundingClientRect();
  return line.bottom + area.scrollTop;
};

/** Marks the card area `data-more` while more of it is below its view. */
const markMore = (area: HTMLElement): void => {
  area.toggleAttribute('data-more', area.scrollTop + area.clientHeight < area.scrollHeight - 1);
};

/**
 * Watches the journey screen in `main` until `build` leaves the
 * document: marks the card area while more is below, and draws the piece
 * again with `draw(height, again)` where the notice (the card area's
 * second child) needs another height.
 */
export const fitCardArea = (
  main: HTMLElement,
  build: HTMLElement,
  area: HTMLElement,
  draw: (height: number, again: boolean) => HTMLElement,
): void => {
  let height = PIECE_HEIGHT;
  let again = true;
  area.addEventListener('scroll', () => markMore(area), { passive: true });
  const observer = new ResizeObserver(() => {
    if (!build.isConnected) {
      observer.disconnect();
      return;
    }
    markMore(area);
    const piece = build.querySelector<HTMLElement>('.qa-place-piece');
    const notice = area.children[1];
    if (!piece || !(notice instanceof HTMLElement)) return;
    // The scene's width, not the piece's: the scene stops at 440 px (style.css, `.qa-valley`).
    const scene = piece.querySelector<HTMLElement>('.qa-valley');
    if (!scene || main.clientHeight === 0 || scene.clientWidth === 0) return;
    const below = area.getBoundingClientRect().top >= build.getBoundingClientRect().bottom - 1;
    const short = firstLineBottom(area, notice) - (area.getBoundingClientRect().bottom - FADE);
    const next = below ? pieceHeight(height, short, scene.clientWidth) : PIECE_HEIGHT;
    // Only the first measure comes before the piece was shown, so what grows in it grows again.
    const first = again;
    again = false;
    if (next === height) return;
    height = next;
    swapScene(main, piece, draw(next, first), area);
  });
  observer.observe(main);
  observer.observe(area);
};
