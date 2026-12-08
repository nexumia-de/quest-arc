import { THEME, themeCss } from '@questarc/ui/ui/theme';

/**
 * The standalone app's theme: Super Productivity's (the shared THEME) with
 * the app's own accent in light (#200). Super Productivity's #6495ed has
 * 2.8 : 1 on the light background and 2.97 : 1 under white text; #3563c9
 * reaches 4.5 : 1 for text on it, accent text and accent text on a notice
 * (docs/behaviour.md, principles; test/theme.test.ts measures it). The
 * focus ring follows the accent. Dark keeps #6495ed. The plugin keeps the
 * variables Super Productivity sets, so the user's theme there.
 *
 * Dark names every variable light overrides: the plain `:root` rule (light)
 * stays under the dark rules in app.css, so a variable dark leaves out
 * keeps light's value there (build.mjs).
 */
export const APP_THEME = {
  light: { '--c-primary': '#3563c9', '--focus-ring-color': '#3563c9' },
  dark: { '--focus-ring-color': THEME.shared['--c-primary'] },
} as const;

export const appThemeCss = (mode: 'light' | 'dark'): string => themeCss(mode, APP_THEME[mode]);
