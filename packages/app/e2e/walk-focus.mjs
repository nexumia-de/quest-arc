// A redraw caused by a host hook keeps the keyboard where it was (#193).
// In the quick form a day change, which the app announces to the game
// with the hooks dayChange and dataChanged, makes the view draw the
// screen again while the user types; the new field gets the focus and the
// caret back, so the next key lands in it. Run after `npm run build`.
//
//   node e2e/walk-focus.mjs [width height]
/* global document */
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, launch, serve } from './serve.mjs';

const [width = 360, height = 720] = process.argv.slice(2).map(Number);
const OUT = resolve('dist', 'walk');
mkdirSync(OUT, { recursive: true });

const site = await serve();
const browser = await launch();
const page = await browser.newPage({ viewport: { width, height } });
// Shortly before midnight: fast-forwarding past it starts a new day.
await page.clock.install({ time: new Date('2026-03-01T23:59:30') });
page.on('pageerror', (error) => console.log('page error:', error.message));

const journey = page.locator('.app-view').nth(1);
const next = () => journey.getByRole('button', { name: 'Next', exact: true }).click();

/** Marks the focused field, starts the next day and waits until the field is drawn again. */
const redraw = async (selector) => {
  await page.evaluate(() => {
    document.activeElement.questarcBefore = true;
  });
  await page.clock.fastForward('24:00:00');
  await page.waitForFunction(
    (s) => !document.querySelectorAll('.app-view')[1]?.querySelector(s)?.questarcBefore,
    selector,
  );
};
const focused = () =>
  page.evaluate(() => {
    const el = document.activeElement;
    let start = null;
    try {
      start = el?.selectionStart ?? null;
    } catch {
      // a number field has no caret
    }
    return { tag: el?.tagName, type: el?.getAttribute('type'), start, value: el?.value };
  });

try {
  await page.goto(site.url, { waitUntil: 'load' });
  await page.locator('.app-tabs').waitFor();
  await page.getByRole('button', { name: 'Open the Journey' }).click();
  await journey.getByRole('button', { name: 'Choose a journey' }).click();
  await journey.getByRole('button', { name: 'Your Own Habit' }).click();

  // A text field: the caret in the middle of the answer stays there.
  const what = journey.locator('input[type=text]');
  await what.click();
  await page.keyboard.type('read pages');
  for (let i = 0; i < 6; i += 1) await page.keyboard.press('ArrowLeft');
  await redraw('input[type=text]');
  const text = await focused();
  expect(
    text.tag === 'INPUT' && text.type === 'text' && text.start === 4,
    `after the redraw the answer keeps the focus and the caret: ${JSON.stringify(text)}`,
  );
  await page.keyboard.type(' 5');
  const typed = await what.inputValue();
  expect(typed === 'read 5 pages', `the next keys land in the field: "${typed}"`);
  await next();
  await journey.locator('input[type=text]').fill('brushing my teeth');
  await next();

  // A number field: the first step being typed keeps the focus.
  await journey.getByText('In pages').click();
  const first = journey.locator('input[type=number]').nth(0);
  await first.click();
  await page.keyboard.type('5');
  await redraw('input[type=number]');
  const number = await focused();
  expect(
    number.tag === 'INPUT' && number.type === 'number' && number.value === '5',
    `after the redraw the first step keeps the focus: ${JSON.stringify(number)}`,
  );
  await page.keyboard.type('0');
  const amount = await first.inputValue();
  expect(amount === '50', `the next key lands in the first step: "${amount}"`);

  // An emptied number field stays empty: the draft still holds 50, which
  // must not come back under the user's keys.
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await redraw('input[type=number]');
  const emptied = await focused();
  expect(
    emptied.tag === 'INPUT' && emptied.type === 'number' && emptied.value === '',
    `after the redraw the emptied first step stays empty and focused: ${JSON.stringify(emptied)}`,
  );
  await page.keyboard.type('7');
  const retyped = await first.inputValue();
  expect(retyped === '7', `the next key starts a new number: "${retyped}"`);
  await page.screenshot({ path: join(OUT, `${width}-focus.png`) });
} catch (error) {
  await page.screenshot({ path: join(OUT, `${width}-focus-failed.png`) }).catch(() => {});
  throw error;
} finally {
  await browser.close();
  await site.close();
}
