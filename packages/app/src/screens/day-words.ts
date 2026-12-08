import { language } from '@questarc/ui/shared/texts';

const locale = (): string => {
  const device = typeof navigator === 'undefined' ? '' : navigator.language;
  return language() === 'de' ? 'de-DE' : device.startsWith('en') ? device : 'en';
};

const noon = (day: string): Date => new Date(`${day}T12:00:00`);

/**
 * A day (`YYYY-MM-DD`) in words, in the app's language: "Wednesday,
 * March 4". English keeps the device's own English (day before month or
 * after) and is plain English on a device of another language.
 */
export const dayInWords = (day: string): string =>
  noon(day).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });

/**
 * An earlier day in words, as short as is still clear (#196): its
 * weekday within the last six days ("Saturday"), else its date
 * ("December 12"), with the year when it is another one.
 */
export const earlierDayInWords = (day: string, today: string): string => {
  const then = noon(day);
  const now = noon(today);
  const days = Math.round((now.getTime() - then.getTime()) / 86_400_000);
  if (days > 0 && days < 7) return then.toLocaleDateString(locale(), { weekday: 'long' });
  return then.toLocaleDateString(locale(), {
    day: 'numeric',
    month: 'long',
    ...(then.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
};
