import { describe, expect, it } from 'vitest';

import { freshDataset, type Dataset } from '../src/store/dataset';
import { memory, openStore } from '../src/store/store';

const note =
  (id: string, data: string) =>
  (dataset: Dataset): Dataset => ({
    ...dataset,
    pluginUserData: [...dataset.pluginUserData, { id, data }],
  });

describe('the app open in two windows (#230)', () => {
  it('keeps the changes of both', async () => {
    const kept = memory();
    const a = await openStore(kept, freshDataset);
    const b = await openStore(kept, freshDataset);
    await a.update(note('questarc:run:r', 'started in A'));
    await b.update(note('questarc:binding:r:s', 'ticked in B'));
    expect(kept.saved?.pluginUserData.map((e) => e.data)).toEqual(['started in A', 'ticked in B']);
    expect(b.data).toBe(kept.saved);
  });

  it('shows another window’s change after reading again', async () => {
    const kept = memory();
    const a = await openStore(kept, freshDataset);
    const b = await openStore(kept, freshDataset);
    await a.update(note('questarc:run:r', 'started in A'));
    expect(b.data.pluginUserData).toEqual([]);
    expect(await b.reload()).toBe(true);
    expect(b.data.pluginUserData).toEqual([{ id: 'questarc:run:r', data: 'started in A' }]);
    expect(await b.reload()).toBe(false);
  });

  it('applies changes made in quick succession in order', async () => {
    const kept = memory();
    const a = await openStore(kept, freshDataset);
    const first = a.update(note('one', '1'));
    const second = a.update(note('two', '2'));
    expect(a.data.pluginUserData.map((e) => e.id)).toEqual(['one', 'two']);
    expect(await Promise.all([first, second])).toEqual([true, true]);
    expect(kept.saved?.pluginUserData.map((e) => e.id)).toEqual(['one', 'two']);
    expect(await a.update((d) => d)).toBe(false);
  });
});
