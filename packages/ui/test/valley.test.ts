import { valleyLayout, valleyProblems } from '@questarc/engine';
import type { AnchorView, Journey, ValleyPlace } from '@questarc/engine';
import { describe, expect, it } from 'vitest';

import garden from '../../../content/art/garden.ladder.json';
import home from '../../../content/art/home.ladder.json';
import '../src/shared/languages';
import type { Ladder } from '../src/ui/ladder';
import { freeHeight } from '../src/ui/valley/fit';
import {
  cardFirst,
  grownSince,
  minSceneHeight,
  sceneHeight,
  valleyModel,
} from '../src/ui/valley/model';

// The Valley as the home (#129): what is drawn and said per place, from the
// engine's valley view and its layout. The DOM is walked in the real-app test.
const pack = { ladders: { home, garden } as unknown as Record<string, Ladder> };

const place = (id: string, over: Partial<ValleyPlace> = {}): ValleyPlace => ({
  anchorId: id,
  name: id,
  side: 'right',
  hue: 'meadow',
  marker: 'flowers',
  things: [],
  unbuilt: [],
  growing: false,
  chosen: {},
  ...over,
});
const thing = (version: number, ladder = 'home') =>
  ({
    runId: `run-${ladder}`,
    journeyId: 'j',
    state: 'growing',
    ladder,
    version,
    versions: 5,
    skipped: [],
    marker: 'lanterns',
    markerProgress: 0,
    ready: false,
  }) as unknown as ValleyPlace['things'][number];
const anchor = (id: string, words: string): AnchorView =>
  ({
    id,
    kind: 'routine',
    words,
    state: 'resting',
    growing: false,
    steps: [],
    resting: [],
  }) as unknown as AnchorView;
const journeys = [] as readonly Journey[];

describe('the Valley model', () => {
  const places = [
    place('a', { growing: true, things: [thing(3)] }),
    place('b', { side: 'left', things: [thing(2, 'garden')], sign: 'lantern' }),
    place('c'),
  ];
  const anchors = [anchor('a', 'getting up'), anchor('b', 'lunch'), anchor('c', 'dinner')];
  const model = valleyModel(places, anchors, journeys, pack);

  it('takes every number from the engine layout, in the order of the day', () => {
    expect(model.places).toHaveLength(3);
    expect(model.geometry.places.map((p) => p.side)).toEqual(['right', 'left', 'right']);
    model.places.forEach((p, i) => expect(p.piece).toBe(model.geometry.places[i]));
  });

  it('names a place as the moment is named: the user\'s words in "After …"', () => {
    expect(model.places.map((p) => p.title)).toEqual([
      'After getting up',
      'After lunch',
      'After dinner',
    ]);
  });

  it('draws the current version of the thing, and nothing on plain land', () => {
    expect(model.places[0]?.art).toBe(home.versions[2]?.art);
    expect(model.places[1]?.art).toBe(garden.versions[1]?.art);
    expect(model.places[2]?.art).toBeUndefined();
  });

  it('says every place in words: name, thing, version, growing and sign', () => {
    const [a, b, c] = model.places.map((p) => p.label);
    expect(a).toContain('After getting up');
    expect(a).toContain('version 3 of 5');
    expect(a).toContain('Growing here.');
    expect(a).not.toContain('lantern');
    expect(b).toContain('version 2 of 5');
    expect(b).toContain('The lantern is lit');
    expect(b).not.toContain('Growing here.');
    expect(c).toBe('After dinner: nothing stands here yet.');
  });

  it('gives every place a tap area of at least 44 × 44 inside the scene, edge to edge', () => {
    for (const { hit } of model.places) {
      expect(hit.height).toBeGreaterThanOrEqual(44);
      expect(hit.width).toBe(model.geometry.width);
      expect(hit.y).toBeGreaterThanOrEqual(0);
      expect(hit.y + hit.height).toBeLessThanOrEqual(model.geometry.height);
    }
  });

  it('tap areas of neighbours do not overlap, up to six places and beyond', () => {
    for (const n of [1, 3, 6, 9]) {
      const many = Array.from({ length: n }, (_, i) =>
        place(`p${i}`, { side: i % 2 === 0 ? 'right' : 'left', things: [thing(1)] }),
      );
      const m = valleyModel(many, [], journeys, pack);
      for (let i = 1; i < m.places.length; i += 1) {
        const above = m.places[i - 1]?.hit;
        const below = m.places[i]?.hit;
        expect((above?.y ?? 0) + (above?.height ?? 0)).toBeLessThanOrEqual(below?.y ?? 0);
      }
    }
  });

  it('fills 360 × 720 with six places and scrolls beyond; plain land is short', () => {
    const size = (n: number) => {
      const g = valleyModel(
        Array.from({ length: n }, (_, i) => place(`p${i}`, { side: i % 2 ? 'left' : 'right' })),
        [],
        journeys,
        pack,
      ).geometry;
      return [g.width, g.height];
    };
    expect(size(1)).toEqual([360, 720]);
    expect(size(6)).toEqual([360, 720]);
    expect(size(8)?.[1]).toBeGreaterThan(720);
    expect(size(0)?.[1]).toBeLessThan(720);
  });

  it('draws no thing where its ladder is not in the pack', () => {
    const bare = valleyModel([place('a', { things: [thing(1)] })], [], journeys, { ladders: {} });
    expect(bare.places[0]?.art).toBeUndefined();
    expect(bare.places[0]?.label).toBe('a: nothing stands here yet.');
  });
});

describe('a new version appears, the first draw animates nothing', () => {
  const at = (version: number) =>
    valleyValue([
      place('a', { things: [thing(version)] }),
      place('b', { things: [thing(2, 'garden')] }),
    ]);
  const valleyValue = (places: ValleyPlace[]) => valleyModel(places, [], journeys, pack);

  it('marks only the thing whose version grew', () => {
    const first = grownSince(undefined, at(2));
    expect(first.grown.size).toBe(0);
    const same = grownSince(first.versions, at(2));
    expect(same.grown.size).toBe(0);
    const next = grownSince(same.versions, at(3));
    expect([...next.grown]).toEqual(['a/run-home']);
  });

  it('does not animate a version that went down or a thing that is new', () => {
    const before = grownSince(undefined, at(3)).versions;
    expect(grownSince(before, at(2)).grown.size).toBe(0);
    expect(grownSince(new Map(), at(2)).grown.size).toBe(0);
  });
});

describe('the place piece is about the first thing, or the one of the journey whose page it is (#130)', () => {
  const two = [place('a', { things: [thing(3), { ...thing(1), runId: 'second' }] })];
  it('is about the first thing, and the one of a given run', () => {
    expect(valleyModel(two, [], journeys, pack).places[0]?.thing?.runId).toBe('run-home');
    const own = valleyModel(two, [], journeys, pack, { runId: 'second' }).places[0];
    expect(own?.thing?.runId).toBe('second');
    expect(own?.art).toBe(home.versions[0]?.art);
  });

  it('is about the first thing for a run that builds none', () => {
    const model = valleyModel(two, [], journeys, pack, { runId: 'unbuilt' });
    expect(model.places[0]?.thing?.runId).toBe('run-home');
  });
});

describe('a place draws every thing, the second and third behind the first (#151)', () => {
  const three = (state: 'growing' | 'finished' = 'finished') => [
    place('a', {
      growing: state === 'growing',
      things: [
        { ...thing(3), state: 'finished' },
        { ...thing(2), runId: 'second', state, markerProgress: 0.6 },
        { ...thing(1), runId: 'third', state: 'paused' },
      ],
    }),
  ];

  it('draws each thing in its own box of the layout, front to back', () => {
    const model = valleyModel(three(), [], journeys, pack);
    const [p] = model.places;
    expect(p?.things.map((each) => each.thing.runId)).toEqual(['run-home', 'second', 'third']);
    expect(p?.things.map((each) => each.box)).toEqual(model.geometry.places[0]?.things);
    expect(p?.things[0]?.box).toEqual(p?.piece.slot);
    expect(p?.things[1]?.art).toBe(home.versions[1]?.art);
  });

  it('stands the marker at the growing thing behind the first', () => {
    const p = valleyModel(three('growing'), [], journeys, pack, { marker: true }).places[0];
    const box = p?.things[1]?.box;
    expect(p?.markerRunId).toBe('second');
    expect(p?.marker?.length).toBeGreaterThan(0);
    for (const m of p?.marker ?? []) {
      if (m.art.includes('cord')) continue;
      expect(m.x).toBeGreaterThanOrEqual((box?.x ?? 0) - 0.01);
      expect(m.x + m.width).toBeLessThanOrEqual((box?.x ?? 0) + (box?.width ?? 0) + 0.01);
      expect(m.y + m.height).toBeLessThanOrEqual((box?.y ?? 0) + (box?.height ?? 0) + 0.01);
    }
  });

  it('reaches the tap area up to the things behind, not into the row above', () => {
    const model = valleyModel(
      [
        place('a', { things: [thing(3)] }),
        place('b', { side: 'left', things: [thing(1), thing(1), thing(1)] }),
      ],
      [],
      journeys,
      pack,
    );
    const [a, b] = model.places;
    const row = (p: typeof a) =>
      p ? Math.max(p.piece.slot.y + p.piece.slot.height, p.piece.name.y + p.piece.name.height) : 0;
    expect(b?.hit.y).toBeGreaterThanOrEqual(row(a) - 0.01);
    expect(b?.hit.y).toBeLessThanOrEqual(b?.piece.slot.y ?? 0);
  });
});

describe('the place piece drawn large (#130)', () => {
  const growing = (progress: number, ready = false) =>
    valleyModel(
      [place('a', { growing: true, things: [{ ...thing(2), markerProgress: progress, ready }] })],
      [],
      journeys,
      pack,
      { height: 300, own: true, marker: true },
    ).places[0];

  it('is as high as asked, one place filling it', () => {
    const model = valleyModel([place('a')], [], journeys, pack, { height: 300, own: true });
    expect(model.geometry.height).toBe(300);
  });

  it('draws the marker only where asked and only while its journey grows', () => {
    const plain = valleyModel([place('a', { things: [thing(2)] })], [], journeys, pack);
    expect(plain.places[0]?.marker).toBeUndefined();
    const resting = valleyModel(
      [place('a', { things: [{ ...thing(2), state: 'finished' }] })],
      [],
      journeys,
      pack,
      { marker: true },
    );
    expect(resting.places[0]?.marker).toBeUndefined();
    expect(growing(0.5)?.marker?.length).toBeGreaterThan(0);
  });

  it('stands the marker in front of the thing, inside its slot and never across the path', () => {
    const piece = growing(1, true);
    const slot = piece?.piece.slot;
    expect(slot).toBeDefined();
    for (const m of piece?.marker ?? []) {
      if (m.art.includes('cord')) continue;
      expect(m.x).toBeGreaterThanOrEqual((slot?.x ?? 0) - 0.01);
      expect(m.x + m.width).toBeLessThanOrEqual((slot?.x ?? 0) + (slot?.width ?? 0) + 0.01);
      expect(m.y + m.height).toBeLessThanOrEqual((slot?.y ?? 0) + (slot?.height ?? 0) + 0.01);
    }
  });

  it('shows more elements as the stage progresses and none beyond its order', () => {
    const few = growing(0.2)?.marker ?? [];
    const all = growing(1)?.marker ?? [];
    expect(all.length).toBeGreaterThan(few.length);
    expect(Math.max(...few.map((m) => m.order))).toBeLessThan(Math.max(...all.map((m) => m.order)));
  });

  it('passes the layout checks alone at the place page height, from either side', () => {
    for (const side of ['left', 'right'] as const)
      expect(valleyProblems(valleyLayout({ sides: [side], height: 230 }))).toEqual([]);
  });
});

describe('the scene is about two thirds of the window high', () => {
  it('is 480 units on a 360 × 720 phone with six places', () => {
    expect(sceneHeight(720, 360, 6)).toBe(480);
    expect(sceneHeight(900, 360, 6)).toBe(600);
  });

  it("is scaled to the scene's width, and never below the least for its places", () => {
    expect(sceneHeight(700, 440, 6)).toBe(480);
    expect(sceneHeight(300, 360, 6)).toBe(480);
    expect(sceneHeight(300, 360, 1)).toBe(200);
    expect(sceneHeight(100, 360, 1)).toBe(160);
  });

  it('leaves the growing card on the first screen where it would not fit (#197)', () => {
    expect(sceneHeight(720, 360, 1, 301.6)).toBe(301);
    expect(sceneHeight(720, 360, 3, 301.6)).toBe(301);
    expect(sceneHeight(720, 360, 3, 100)).toBe(240);
    expect(sceneHeight(720, 360, 8, 100)).toBe(480);
    // never more than two thirds of the window, nor where the card stands beside (undefined)
    expect(sceneHeight(720, 360, 1, 900)).toBe(480);
    expect(sceneHeight(720, 360, 1, undefined)).toBe(480);
  });

  it('puts the card above the scene where the scene cannot shrink enough (#213)', () => {
    // 360 × 720: about 395 units are free in the plugin, about 260 in the app under a message
    expect([1, 3, 4, 5, 6, 9].map((n) => cardFirst(n, 395))).toEqual([
      false,
      false,
      false,
      true,
      true,
      true,
    ]);
    expect([1, 3, 4, 5].map((n) => cardFirst(n, 260))).toEqual([false, false, true, true]);
    expect(cardFirst(5, 400.4)).toBe(false);
    expect(cardFirst(5, 399.9)).toBe(true);
    // beside the scene (640 px and wider) or not yet measured
    expect(cardFirst(6, undefined)).toBe(false);
  });

  it('is 80 units per place at least, 160 to 480', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 12].map(minSceneHeight)).toEqual([
      160, 160, 240, 320, 400, 480, 480, 480,
    ]);
  });

  it('passes the layout checks at the least height, for every choice of sides and 1 to 3 things in every turn', () => {
    const kinds = [1, 2, 3, 'mixed'] as const;
    for (let n = 1; n <= 6; n += 1)
      for (let m = 0; m < 2 ** n; m += 1) {
        const sides = Array.from({ length: n }, (_, i) =>
          (m >> i) & 1 ? ('left' as const) : ('right' as const),
        );
        for (const k of kinds)
          for (const from of k === 'mixed' ? [0, 1, 2] : [0]) {
            const things = sides.map((_, i) => (k === 'mixed' ? ((i + from) % 3) + 1 : k));
            const layout = valleyLayout({ sides, things, height: minSceneHeight(n) });
            expect(valleyProblems(layout), `${sides.join(' ')} ${k} ${from}`).toEqual([]);
          }
      }
    for (const n of [7, 12]) {
      const sides = Array.from(
        { length: n },
        (_, i) => (i % 2 ? 'left' : 'right') as 'right' | 'left',
      );
      expect(valleyProblems(valleyLayout({ sides, height: minSceneHeight(n) }))).toEqual([]);
    }
  }, 60_000);

  it('is the height of the layout, longer beyond six places', () => {
    const six = Array.from({ length: 6 }, (_, i) =>
      place(`p${i}`, { side: i % 2 ? 'left' : 'right' }),
    );
    const eight = [...six, place('p6'), place('p7', { side: 'left' })];
    expect(valleyModel(six, [], journeys, pack, { height: 480 }).geometry.height).toBe(480);
    expect(valleyModel(eight, [], journeys, pack, { height: 480 }).geometry.height).toBe(640);
    expect(valleyModel(six, [], journeys, pack, { height: 300 }).geometry.height).toBe(480);
  });
});

describe('the free height above the growing card (#197)', () => {
  const box = (top: number, bottom: number, left = 16, right = 344) => ({
    getBoundingClientRect: () => ({ top, bottom, left, right }),
  });
  const page = (clientHeight: number, scrollTop = 0) =>
    ({ ...box(56, 56 + clientHeight), clientHeight, scrollTop }) as unknown as HTMLElement;
  const land = (top: number, bottom: number, width = 328, left = 16) =>
    ({
      ...box(top, bottom, left, left + width),
      querySelector: () => ({ clientWidth: width }),
    }) as unknown as HTMLElement;
  const card = (top: number, bottom: number, left = 16, right = 344) =>
    box(top, bottom, left, right) as unknown as HTMLElement;

  it('lets the card end where the page ends, in scene units', () => {
    // page 56–590, scene from 72 (16 padding), card 16 below the scene and 150 high
    const free = freeHeight(page(534), land(72, 509), card(525, 675));
    expect(free).toBeCloseTo(((534 - 16 - 16 - 150) * 360) / 328);
  });

  it('reads the same while the page is scrolled', () => {
    const free = freeHeight(page(534, 100), land(-28, 409), card(425, 575));
    expect(free).toBeCloseTo(((534 - 16 - 16 - 150) * 360) / 328);
  });

  it('reads the same with the card right above the scene (#213)', () => {
    // card 72–222, the scene 16 below it
    const free = freeHeight(page(534), land(238, 675), card(72, 222));
    expect(free).toBeCloseTo(((534 - 16 - 16 - 150) * 360) / 328);
  });

  it('has nothing to say where the card stands beside the scene or nothing is shown', () => {
    expect(freeHeight(page(534), land(72, 509, 400), card(72, 222, 440, 700))).toBeUndefined();
    // beside, but in the first column (just turned from a phone with the card above)
    expect(freeHeight(page(534), land(72, 509, 400, 300), card(72, 222, 16, 280))).toBeUndefined();
    expect(freeHeight(page(0), land(72, 509), card(525, 675))).toBeNull();
    expect(freeHeight(page(534), land(72, 509, 0), card(525, 675))).toBeNull();
  });
});
