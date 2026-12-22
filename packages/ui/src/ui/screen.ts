import type { KeptJourney } from '@questarc/engine';

import type { QuickDraft, QuickForm, QuickResult } from '../adapter/brain';

import type { State } from '../shared/protocol';
import type { ViewHost } from './view-host';

/** What every screen gets and returns (docs/behaviour.md, screens). */

export type Route =
  | { readonly name: 'welcome' }
  | { readonly name: 'home' }
  | { readonly name: 'journey' }
  | { readonly name: 'place'; readonly anchorId: string }
  | { readonly name: 'moment'; readonly anchorId: string; readonly journeyId?: string }
  | { readonly name: 'choose'; readonly anchorId?: string }
  | { readonly name: 'preview'; readonly journeyId: string; readonly anchorId?: string }
  | {
      readonly name: 'import';
      readonly file: unknown;
      readonly kept: KeptJourney;
      readonly anchorId?: string;
    }
  | {
      readonly name: 'quick';
      readonly step: number;
      /**
       * The answers: one object for every question of this form, so going
       * back and forward keeps all of them (#198).
       */
      readonly form: QuickDraft;
      readonly anchorId?: string;
    }
  | { readonly name: 'settings' }
  | { readonly name: 'station'; readonly index: number }
  | {
      readonly name: 'start';
      readonly journeyId: string;
      readonly anchorId?: string;
      /** The quick form asked for the moment already: it stands as a line with Change (#202). */
      readonly momentGiven?: boolean;
    }
  | { readonly name: 'setup'; readonly runId?: string }
  | { readonly name: 'pick-task'; readonly runId?: string }
  | { readonly name: 'continue' }
  | { readonly name: 'smaller' }
  | { readonly name: 'finished'; readonly journeyId: string }
  | { readonly name: 'checkin'; readonly runId?: string }
  | { readonly name: 'graduate'; readonly runId: string }
  | { readonly name: 'still'; readonly runId: string }
  | { readonly name: 'shelf' }
  | { readonly name: 'motivates' }
  | { readonly name: 'build' }
  | { readonly name: 'plan-check' }
  | { readonly name: 'stations' };

export interface Context {
  readonly state: State;
  /**
   * Values a screen keeps while it is open (a typed reason, a chosen
   * option), so a redraw after a data change does not lose them.
   */
  readonly draft: Record<string, unknown>;
  go(route: Route): void;
  /** Goes back `times` screens (one by default), never past the first. */
  back(times?: number): void;
  /**
   * Replaces the whole navigation stack, e.g. after onboarding; `draft`
   * seeds the new screen's. The journey keeps the home under it, so back
   * leads to the moments.
   */
  reset(route: Route, draft?: Record<string, unknown>): void;
  /** Redraws the current screen, e.g. after it loaded data of its own. */
  redraw(): void;
  /** Writes choice records through plugin.js; the view redraws with the result. */
  write(records: Record<string, unknown>): Promise<void>;
  /** Checks a journey file of the user's before it is kept (#40). */
  checkJourney(journey: unknown): Promise<KeptJourney>;
  /** The journey of the quick form's answers, built and checked by the host (#89). */
  quick(answers: QuickForm): Promise<QuickResult>;
  /** Turns the side panel setting of this device on or off (plugin.js keeps it); only the plugin has one. */
  sidePanel?(on: boolean): Promise<void>;
  /** The host that shows the screens: tasks to list, show and create. */
  readonly host: ViewHost;
}

export interface MenuItem {
  readonly label: string;
  readonly onSelect: () => void;
}

export interface Screen {
  readonly title: string;
  readonly body: Node;
  /** Main actions in the bottom bar, within thumb reach. */
  readonly actions?: readonly Node[];
  /** Hides the settings button, e.g. on the settings screen itself. */
  readonly noSettings?: boolean;
  /** Items of the header menu; Settings is added. Without it, a settings button. */
  readonly menu?: readonly MenuItem[];
  /** `fill`: the screen manages its own scrolling (the journey). */
  readonly layout?: 'scroll' | 'fill';
  /** Called after the screen was opened (not after a redraw). */
  readonly onShow?: () => void;
  /** Called after every draw, with the screen's scrolling page in the document. */
  readonly onDrawn?: (main: HTMLElement) => void;
}
