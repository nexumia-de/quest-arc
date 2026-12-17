// The contrast of an element's text in the running app (#200): its
// computed colour against the background it stands on, the element's own
// and its ancestors' backgrounds laid over each other (WCAG 2.2).
/* global document, getComputedStyle -- in functions the page runs */

/** Contrast ratio of the locator's text, e.g. 4.5 for 4.5 : 1. */
export const contrastOf = (locator) =>
  locator.evaluate((element) => {
    // The browser turns any CSS colour (color-mix, color(srgb …)) into RGBA.
    const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const rgba = (css) => {
      pen.clearRect(0, 0, 1, 1);
      pen.fillStyle = css;
      pen.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const over = ([r, g, b, a], under) => [
      r * a + under[0] * (1 - a),
      g * a + under[1] * (1 - a),
      b * a + under[2] * (1 - a),
    ];
    const layers = [];
    for (let at = element; at; at = at.parentElement)
      layers.push(rgba(getComputedStyle(at).backgroundColor));
    const back = layers.reverse().reduce((under, layer) => over(layer, under), [255, 255, 255]);
    const text = over(rgba(getComputedStyle(element).color), back);
    const luminance = (colour) => {
      const [r, g, b] = colour.map((c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const [light, dark] = [luminance(text), luminance(back)].sort((x, y) => y - x);
    return (light + 0.05) / (dark + 0.05);
  });
