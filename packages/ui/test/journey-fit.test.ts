import { describe, expect, it } from 'vitest';

import { pieceHeight } from '../src/ui/journey/fit';
import { PIECE_HEIGHT, PIECE_MIN_HEIGHT } from '../src/ui/valley/place';

describe('the place piece gives way to the notice (#219)', () => {
  it('keeps its own height while the first line is in view', () => {
    expect(pieceHeight(PIECE_HEIGHT, -40, 360)).toBe(PIECE_HEIGHT);
    expect(pieceHeight(PIECE_HEIGHT, 0, 360)).toBe(PIECE_HEIGHT);
  });

  it('gives up as many units as the line stands below, scaled to its width', () => {
    expect(pieceHeight(PIECE_HEIGHT, 41, 360)).toBe(189);
    // 720 px wide: one pixel is half a unit; rounded down, so the line is in view.
    expect(pieceHeight(PIECE_HEIGHT, 41, 720)).toBe(209);
    expect(pieceHeight(PIECE_HEIGHT, 0.4, 360)).toBe(229);
  });

  it('never goes below the least for one place, nor above its own', () => {
    expect(PIECE_MIN_HEIGHT).toBe(160);
    expect(pieceHeight(PIECE_HEIGHT, 200, 360)).toBe(PIECE_MIN_HEIGHT);
    expect(pieceHeight(170, -500, 360)).toBe(PIECE_HEIGHT);
  });

  it('grows back when the line has room again, and stays where it fits', () => {
    expect(pieceHeight(189, -20, 360)).toBe(209);
    expect(pieceHeight(189, -0.5, 360)).toBe(189);
  });
});
