import type { Dataset } from './dataset';
import type { Persistence } from './store';

/**
 * The dataset in the browser's IndexedDB: one database, one object
 * store, the whole dataset under one key. A habit dataset is small (one
 * task per habit and day), so writing it whole after each change is
 * enough. A change reads and writes in one transaction, so a second
 * window's write cannot land between the two (#230).
 */

const NAME = 'questarc';
const STORE = 'dataset';
const KEY = 'current';

const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('QuestArc: IndexedDB failed'));
  });

export const indexedDbPersistence = (factory: IDBFactory = indexedDB): Persistence => {
  const open = factory.open(NAME, 1);
  open.onupgradeneeded = () => open.result.createObjectStore(STORE);
  const db = done(open);
  const store = async (mode: IDBTransactionMode) =>
    (await db).transaction(STORE, mode).objectStore(STORE);
  return {
    load: async () => done<Dataset | undefined>((await store('readonly')).get(KEY)),
    modify: async (change) => {
      const kept = await store('readwrite');
      // The change runs inside the transaction: no await between get and put.
      return new Promise<Dataset | undefined>((resolve, reject) => {
        const failed = () =>
          reject(kept.transaction.error ?? new Error('QuestArc: IndexedDB failed'));
        // An abort at commit (a full disk) fires no request's onerror.
        kept.transaction.onabort = failed;
        const read = kept.get(KEY);
        read.onerror = failed;
        read.onsuccess = () => {
          const before = read.result as Dataset | undefined;
          let after: Dataset | undefined;
          try {
            after = change(before);
          } catch (error) {
            kept.transaction.abort();
            reject(error);
            return;
          }
          if (after === before || after === undefined) {
            resolve(before);
            return;
          }
          const write = kept.put(after, KEY);
          write.onerror = failed;
          kept.transaction.oncomplete = () => resolve(after);
        };
      });
    },
  };
};
