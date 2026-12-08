import { describe, expect, it } from 'vitest';

import { THEME } from '@questarc/ui/ui/theme';

import { APP_THEME, appThemeCss } from '../src/theme';

// WCAG 2.2 contrast (docs/behaviour.md, principles): 4.5 : 1 for the
// accent's texts in the app's light (#200) and dark (#217) theme.
type Rgb = [number, number, number];
const rgb = (colour: string): Rgb => {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(colour)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
    const at = (i: number): number => parseInt(full.slice(i, i + 2), 16);
    return [at(0), at(2), at(4)];
  }
  const parts = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(colour);
  if (!parts) throw new Error(`not a colour: ${colour}`);
  return [Number(parts[1]), Number(parts[2]), Number(parts[3])];
};
const channel = (c: number): number => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]: Rgb): number =>
  0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
const contrast = (a: Rgb, b: Rgb): number => {
  const [light, dark] = [
    Math.max(luminance(a), luminance(b)),
    Math.min(luminance(a), luminance(b)),
  ];
  return (light + 0.05) / (dark + 0.05);
};
/** `color-mix(in srgb, a share, b)`. */
const mix = (a: Rgb, share: number, b: Rgb): Rgb => [
  a[0] * share + b[0] * (1 - share),
  a[1] * share + b[1] * (1 - share),
  a[2] * share + b[2] * (1 - share),
];

describe('the app theme (#200, #217)', () => {
  for (const mode of ['light', 'dark'] as const) {
    it(`gives the accent 4.5 : 1 in ${mode} where it carries text`, () => {
      const theme = { ...THEME.shared, ...THEME[mode], ...APP_THEME[mode] };
      const accent = rgb(theme['--c-primary']);
      const notice = mix(accent, 0.14, rgb(theme['--bg-lighter'])); // .qa-banner
      const pairs: [string, Rgb, Rgb][] = [
        ['accent text on the background', accent, rgb(theme['--bg'])],
        ['accent text on a card', accent, rgb(theme['--bg-lighter'])],
        ['accent text on a notice', accent, notice],
        ['label on a main button', rgb(theme['--button-primary-label']), accent],
      ];
      for (const [what, fg, bg] of pairs)
        expect(contrast(fg, bg), what).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('writes each mode’s accent, ring and label into its own rule', () => {
    expect(appThemeCss('light')).toContain('--c-primary:#3563c9');
    expect(appThemeCss('light')).toContain('--focus-ring-color:#3563c9');
    expect(appThemeCss('light')).toContain('--button-primary-label:#fff');
    expect(appThemeCss('dark')).toContain('--c-primary:#8ab4f8');
    expect(appThemeCss('dark')).toContain('--focus-ring-color:#8ab4f8');
    expect(appThemeCss('dark')).toContain('--button-primary-label:#131314');
  });

  it('sets in each mode every variable the other overrides, so none leaks across', () => {
    // build.mjs keeps the light `:root` rule under the dark ones, and the
    // user's choice (`data-theme`) can put light over a dark system.
    for (const name of [...Object.keys(APP_THEME.light), ...Object.keys(APP_THEME.dark)]) {
      expect(appThemeCss('light'), name).toContain(`${name}:`);
      expect(appThemeCss('dark'), name).toContain(`${name}:`);
    }
  });
});
