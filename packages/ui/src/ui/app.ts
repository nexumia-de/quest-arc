import type { State } from '../shared/protocol';
import { addJourneyTexts, language, t } from '../shared/texts';
import type { Client } from './client';
import { h, icon, ICONS } from './dom';
import { rememberFocus, restoreFocus } from './keep-focus';
import type { Context, MenuItem, Route, Screen } from './screen';
import { screenFor } from './screens';
import type { ViewHost } from './view-host';

/**
 * The view's shell (issue #30): header with back, title and settings; the
 * screen in the middle, scrolling vertically; the main actions at the
 * bottom. A stack of routes gives back navigation (button, Escape, which
 * the shell listens for on the document).
 */
export const createApp = (root: HTMLElement, client: Client, host: ViewHost) => {
  let state: State | undefined;
  let stack: { route: Route; draft: Record<string, unknown> }[] = [];
  let error: { text: string; detail?: string } | undefined;
  let menuOpen = false;

  const setSidePanel = client.sidePanel?.bind(client);
  const entry = (route: Route) => ({ route, draft: {} });
  // A removed record stays in the state as an empty value until the
  // records are read again (adapter/brain.ts).
  const hasRecords = (s: State): boolean => Object.values(s.records).some((value) => value !== '');
  const firstRoute = (s: State): Route => (hasRecords(s) ? { name: 'home' } : { name: 'welcome' });

  const context = (s: State): Context => ({
    state: s,
    draft: stack.at(-1)?.draft ?? {},
    go: (route) => {
      menuOpen = false;
      stack = [...stack, entry(route)];
      render(true);
    },
    back: (times = 1) => {
      const n = Number.isInteger(times) && times > 0 ? times : 1;
      stack = stack.slice(0, Math.max(1, stack.length - n));
      render(true);
    },
    redraw: () => render(false),
    reset: (route, draft = {}) => {
      menuOpen = false;
      stack = [...(route.name === 'journey' ? [entry({ name: 'home' })] : []), { route, draft }];
      render(true);
    },
    write: async (records) => {
      try {
        update(await client.write(records));
      } catch {
        error = { text: t('ui.error.write') };
        render(false);
      }
    },
    checkJourney: (journey) => client.checkJourney(journey),
    quick: (answers) => client.quick(answers),
    ...(setSidePanel
      ? {
          sidePanel: async (on: boolean) => {
            try {
              update(await setSidePanel(on));
            } catch {
              error = { text: t('ui.error.write') };
              render(false);
            }
          },
        }
      : {}),
    host,
  });

  const settingsButton = (screen: Screen, ctx: Context): Node =>
    screen.noSettings || host.ownSettings
      ? h('span', { class: 'qa-header-spacer' })
      : h(
          'button',
          {
            class: 'qa-icon-btn',
            type: 'button',
            title: t('ui.settings.title'),
            'aria-label': t('ui.settings.title'),
            onclick: () => ctx.go({ name: 'settings' }),
          },
          icon(ICONS.settings),
        );

  // The screen's menu (e.g. Pause, End journey) plus Settings unless the
  // host shows them itself, as a list under the header; closed by
  // choosing, Escape or a tap elsewhere.
  const menuButton = (items: readonly MenuItem[], ctx: Context): Node => {
    const all = host.ownSettings
      ? items
      : [...items, { label: t('ui.settings.title'), onSelect: () => ctx.go({ name: 'settings' }) }];
    return h(
      'div',
      { class: 'qa-menu-wrap' },
      h(
        'button',
        {
          class: 'qa-icon-btn',
          type: 'button',
          title: t('ui.action.menu'),
          'aria-label': t('ui.action.menu'),
          'aria-haspopup': 'true',
          'aria-expanded': menuOpen ? 'true' : 'false',
          onclick: () => {
            menuOpen = !menuOpen;
            render(false);
          },
        },
        icon(ICONS.menu),
      ),
      menuOpen
        ? h(
            'ul',
            { class: 'qa-menu', role: 'menu' },
            ...all.map((item) =>
              h(
                'li',
                { role: 'none' },
                h(
                  'button',
                  {
                    type: 'button',
                    role: 'menuitem',
                    class: 'qa-menu-item',
                    onclick: () => {
                      menuOpen = false;
                      item.onSelect();
                      render(false);
                    },
                  },
                  item.label,
                ),
              ),
            ),
          )
        : null,
    );
  };

  const header = (screen: Screen, ctx: Context): HTMLElement =>
    h(
      'header',
      // Without a back button the title starts at the edge, as on the app's tabs (#202).
      { class: stack.length > 1 ? 'qa-header' : 'qa-header qa-header-root' },
      stack.length > 1
        ? h(
            'button',
            {
              class: 'qa-icon-btn',
              type: 'button',
              title: t('ui.action.back'),
              'aria-label': t('ui.action.back'),
              onclick: () => ctx.back(),
            },
            icon(ICONS.back),
          )
        : null,
      h('h1', { class: 'qa-title' }, screen.title),
      screen.menu ? menuButton(screen.menu, ctx) : settingsButton(screen, ctx),
    ) as HTMLElement;

  const callout = (e: { text: string; detail?: string }): Node =>
    h(
      'div',
      { class: 'qa-callout', role: 'alert' },
      h('p', {}, e.text),
      e.detail ? h('p', { class: 'qa-callout-detail qa-muted' }, e.detail) : null,
    );

  /** The stack entry on screen, whose focused field a redraw keeps. */
  let drawn: (typeof stack)[number] | undefined;
  const render = (navigated: boolean): void => {
    if (!state) return;
    if (stack.length === 0) stack = [entry(firstRoute(state))];
    const ctx = context(state);
    const current = stack.at(-1);
    if (!current) return;
    const screen = screenFor(current.route, ctx);
    // A redraw keeps the scroll positions of the page and of inner
    // scrolling parts (marked with data-scroll-key) and the field with the
    // keyboard focus and its caret (#193); navigation resets them.
    const kept = new Map<string, number>();
    // Only on the same screen: update() also swaps the stack (settings,
    // a message's Show, arrived records) and draws that as a redraw.
    const focus = navigated || current !== drawn ? undefined : rememberFocus(root);
    drawn = current;
    if (!navigated) {
      for (const el of root.querySelectorAll<HTMLElement>('.qa-main, [data-scroll-key]')) {
        kept.set(el.dataset.scrollKey ?? 'main', el.scrollTop);
      }
    }
    const main = h(
      'main',
      { class: screen.layout === 'fill' ? 'qa-main qa-main-fill' : 'qa-main' },
      screen.body,
    );
    // The message sits between header and screen, so it spans the full
    // width also on screens that fill the page (the journey).
    root.replaceChildren(
      header(screen, ctx),
      ...(error ? [h('div', { class: 'qa-alert-bar' }, callout(error))] : []),
      main,
      ...(screen.actions?.length ? [h('footer', { class: 'qa-actions' }, ...screen.actions)] : []),
    );
    for (const el of root.querySelectorAll<HTMLElement>('.qa-main, [data-scroll-key]')) {
      el.scrollTop = kept.get(el.dataset.scrollKey ?? 'main') ?? 0;
    }
    restoreFocus(root, focus);
    screen.onDrawn?.(main as HTMLElement);
    if (navigated) screen.onShow?.();
  };

  /** The language the screen was drawn in: another one draws it again (#39). */
  let drawnIn = language();
  const update = (next: State): void => {
    // the journeys' own texts come with the state (shared/texts.ts)
    if (next.journeys !== state?.journeys) addJourneyTexts(next.journeys);
    const first = !state;
    // A shown error goes as soon as an answer comes, even when the data
    // did not change in between.
    // The settings button of the plugin list (#67) opens the settings screen
    // on top of where the view is, so back leads there.
    const toSettings = next.openSettings === true && stack.at(-1)?.route.name !== 'settings';
    if (toSettings)
      stack = [
        ...(stack.length > 0 ? stack : [entry(firstRoute(next))]),
        entry({ name: 'settings' }),
      ];
    // A message's Show (flow A) opens the journey on top of the home.
    const toJourney = next.openJourney === true && next.view.active !== undefined;
    if (toJourney) stack = [entry({ name: 'home' }), entry({ name: 'journey' })];
    // Records that arrive while only the welcome is open (an imported
    // backup, a sync) lead home: the welcome is for a user without any.
    const arrived = stack.length === 1 && stack[0]?.route.name === 'welcome' && hasRecords(next);
    if (arrived) stack = [entry({ name: 'home' })];
    const changed =
      first ||
      arrived ||
      toSettings ||
      toJourney ||
      next.revision !== state?.revision ||
      error !== undefined ||
      drawnIn !== language();
    drawnIn = language();
    state = next;
    error = undefined;
    if (changed) render(first);
  };

  const app = {
    update,
    /** Opens the welcome, for a host that removed QuestArc's records itself (the app's Data tab, #201). */
    welcome: () => {
      menuOpen = false;
      stack = [entry({ name: 'welcome' })];
      render(true);
    },
    /** Opens the journey on top of the home, for a host that shows the view itself. */
    openJourney: () => {
      if (!state?.view.active) return;
      stack = [entry({ name: 'home' }), entry({ name: 'journey' })];
      render(true);
    },
    /**
     * Opens the list of journeys on top of the home (the app's empty
     * Today, #202); the running journey instead, should one have started.
     */
    chooseJourney: () => {
      if (!state) return;
      menuOpen = false;
      const next: Route = state.view.active ? { name: 'journey' } : { name: 'choose' };
      // Back leads where the journey view starts: the welcome while no record exists.
      stack = [entry(firstRoute(state)), entry(next)];
      render(true);
    },
    showError: (text: string, detail?: string) => {
      error = { text, ...(detail ? { detail } : {}) };
      if (state) render(false);
      else root.replaceChildren(callout(error));
    },
    back: () => {
      if (menuOpen) {
        menuOpen = false;
        render(false);
      } else if (state && stack.length > 1) context(state).back();
    },
    closeMenu: () => {
      if (!menuOpen) return;
      menuOpen = false;
      render(false);
    },
  };

  // Escape goes back; a tap outside the header menu closes it.
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') app.back();
  });
  document.addEventListener('click', (event) => {
    if (!(event.target as Element | null)?.closest('.qa-menu-wrap')) app.closeMenu();
  });

  return app;
};
