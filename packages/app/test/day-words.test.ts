import { describe, expect, it } from 'vitest';

import { earlierDayInWords } from '../src/screens/day-words';

// Where Today names an earlier day (#196): in words, never an ISO date.
describe('an earlier day in words', () => {
  const TUESDAY = '2026-12-22';

  it('names a day of the last six by its weekday', () => {
    expect(earlierDayInWords('2026-12-21', TUESDAY)).toBe('Monday');
    expect(earlierDayInWords('2026-12-19', TUESDAY)).toBe('Saturday');
    expect(earlierDayInWords('2026-12-16', TUESDAY)).toBe('Wednesday');
  });

  it('names an older day by its date, with the year only when it is another one', () => {
    expect(earlierDayInWords('2026-12-15', TUESDAY)).toMatch(/^(December 15|15 December)$/);
    expect(earlierDayInWords('2025-12-30', '2026-01-02')).toBe('Tuesday');
    expect(earlierDayInWords('2025-12-12', '2026-01-02')).toMatch(/2025/);
    expect(earlierDayInWords('2026-12-15', TUESDAY)).not.toMatch(/2026|-/);
  });
});
