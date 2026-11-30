import { startJourney } from '@questarc/engine';
import { describe, expect, it } from 'vitest';

import { builtInJourneys } from '../src/shared/content';
import { startDayOf } from '../src/ui/journey/format';

const journey = builtInJourneys.find((j) => j.id === 'gentle-morning');
if (!journey) throw new Error('no built-in journey');
const today = '2026-11-10'; // a Tuesday

describe('the start day of a journey (screen 3, #182)', () => {
  it('a later date picked under "Pick a date" starts the journey on that day', () => {
    const startDay = startDayOf('date', '2026-11-11', today);
    const records = startJourney({ runId: 'r', journey, startDay, today, why: '' });
    expect(records['run:r']).toMatchObject({ startDay: '2026-11-11' });
    expect(records['stage:r:water']).toEqual({ acceptedDay: '2026-11-11' });
  });

  it('never starts before today', () => {
    expect(startDayOf('date', '2026-11-09', today)).toBe(today);
    expect(startDayOf('date', '', today)).toBe(today);
    expect(startDayOf('date', undefined, today)).toBe(today);
  });

  it('a picked date counts only while "Pick a date" is chosen', () => {
    expect(startDayOf('today', '2026-11-20', today)).toBe(today);
    expect(startDayOf('monday', '2026-11-20', today)).toBe('2026-11-16');
    expect(startDayOf('month', '2026-11-20', today)).toBe('2026-12-01');
  });
});
