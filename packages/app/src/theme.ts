import { THEME, themeCss } from '@questarc/ui/ui/theme';

/**
 * The standalone app's theme: Super Productivity's (the shared THEME) with
 * the app's own accent in both modes. Super Productivity's #6495ed has
 * 2.8 : 1 on the light background and 2.97 : 1 under white text (#200),
 * and in dark 4.25 : 1 on a card and 3.47 : 1 on a notice (#217). Light
 * takes the darker #3563c9 under white text, dark the lighter #8ab4f8
 * under a near-black label (phosh-toolkit design.md: white on dark
 * accents, near-black on light ones); both reach 4.5 : 1 for the label on
 * a main button, accent text on the background, on a card and on a notice
 * (docs/behaviour.md, principles; test/theme.test.ts measures it). The
 * focus ring follows the accent. The plugin keeps the variables Super
 * Productivity sets, so the user's theme there.
 *
 * Dark names every variable light overrides: the plain `:root` rule (light)
 * stays under the dark rules in app.css, so a variable dark leaves out
 * keeps light's value there (build.mjs).
 */
export const APP_THEME = {
  light: { '--c-primary': '#3563c9', '--focus-ring-color': '#3563c9' },
  dark: {
    '--c-primary': '#8ab4f8',
    '--focus-ring-color': '#8ab4f8',
    '--button-primary-label': THEME.dark['--bg'],
  },
} as const;

export const appThemeCss = (mode: 'light' | 'dark'): string => themeCss(mode, APP_THEME[mode]);
