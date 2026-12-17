import type { Dataset } from './dataset';

/**
 * Holds the dataset in memory and writes every change through to where
 * it is kept (IndexedDB in the browser, memory in tests).
 *
 * The app may be open in several windows or tabs at once. Each change is
 * therefore applied to the dataset as it is kept now, not to this
 * window's copy, so one window never writes over another's changes
 * (#230).
 */

export interface Persistence {
  load(): Promise<Dataset | undefined>;
  /**
   * Reads the kept dataset, applies `change` and keeps what it returns,
   * as one step that no other window's write can land in. Keeps nothing
   * when `change` returns its argument. Resolves with the dataset now kept.
   */
  modify(change: (kept: Dataset | undefined) => Dataset | undefined): Promise<Dataset | undefined>;
}

export interface Store {
  readonly data: Dataset;
  /** Applies a change; resolves, when it is kept, with whether anything changed. */
  update(change: (data: Dataset) => Dataset): Promise<boolean>;
  /** Reads the kept dataset again; resolves with whether it differed from this copy. */
  reload(): Promise<boolean>;
}

export const memory = (initial?: Dataset): Persistence & { saved: Dataset | undefined } => {
  const kept: Persistence & { saved: Dataset | undefined } = {
    saved: initial,
    load: async () => kept.saved,
    modify: async (change) => {
      kept.saved = change(kept.saved);
      return kept.saved;
    },
  };
  return kept;
};

export const openStore = async (kept: Persistence, fresh: () => Dataset): Promise<Store> => {
  let data = (await kept.load()) ?? fresh();
  // The dataset as last kept (or the fresh one before the first write).
  let confirmed = data;
  let writing: Promise<unknown> = Promise.resolve();
  let pending = 0;
  // Changes run one after another, each on the dataset the one before kept.
  const queue = <T>(step: () => Promise<T>): Promise<T> => {
    const run = writing.then(step);
    writing = run.catch(() => undefined);
    return run;
  };
  return {
    get data() {
      return data;
    },
    update(change) {
      // This window shows the change at once; the kept dataset decides.
      data = change(data);
      pending += 1;
      return queue(async () => {
        let changed = false;
        let now: Dataset | undefined;
        try {
          now = await kept.modify((stored) => {
            const base = stored ?? confirmed;
            const next = change(base);
            changed = next !== base;
            return changed ? next : stored;
          });
        } finally {
          pending -= 1;
        }
        if (now) confirmed = now;
        // Later changes still waiting stay shown until they are kept too.
        if (now && pending === 0) data = now;
        return changed;
      });
    },
    reload: () =>
      queue(async () => {
        const now = await kept.load();
        if (!now || JSON.stringify(now) === JSON.stringify(data)) return false;
        data = confirmed = now;
        return true;
      }),
  };
};
