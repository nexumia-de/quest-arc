// Walks stopping a habit in the built standalone app (#195): the habit
// a journey grows cannot be stopped on its page; after five ticked days
// **Continue** offers to replace the earlier task or keep both (Replace,
// its Undo, then Keep Both); the earlier habit's page stops it, with
// Undo; the next day Today lists only the new step. Then **End Journey**
// with **Stop the Task Too**: the day after, nothing is left on Today
// and nothing under "Not today". After each step it reads what the app
// stored. Run after `npm run build`.
//
//   node e2e/walk-stop.mjs [width height]
/* global document, innerWidth, indexedDB -- in functions the page runs */
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, launch, serve } from './serve.mjs';

const [width = 360, height = 720] = process.argv.slice(2).map(Number);
const OUT = resolve('dist', 'walk');
mkdirSync(OUT, { recursive: true });
const WATER = 'Getting up: drink a glass of water';
const STRETCH = 'Getting up: drink a glass of water and stretch for one minute';
const day = (n) => `2026-03-0${2 + n}`;

const site = await serve();
const browser = await launch();
const context = await browser.newContext({ viewport: { width, height } });
const page = await context.newPage();
await page.clock.install({ time: new Date(`${day(0)}T08:00:00`) });
page.on('pageerror', (error) => console.log('page error:', error.message));

const shot = (name) => page.screenshot({ path: join(OUT, `${width}-stop-${name}.png`) });
const tab = (name) => page.locator('.app-tabs').getByRole('button', { name, exact: true }).click();
const today = page.locator('.app-view').first();
const journey = page.locator('.app-view').nth(1);
const said = (text) => page.locator('.app-message:not([hidden])').getByText(text).waitFor();
const open = async (n) => {
  await page.clock.setSystemTime(new Date(`${day(n)}T08:00:00`));
  await page.goto(site.url, { waitUntil: 'load' });
  await page.locator('.app-tabs').waitFor();
};
const stored = () =>
  page.evaluate(
    () =>
      new Promise((done, failed) => {
        const request = indexedDB.open('questarc');
        request.onerror = () => failed(request.error);
        request.onsuccess = () => {
          const get = request.result.transaction('dataset').objectStore('dataset').get('current');
          get.onsuccess = () => done(get.result);
          get.onerror = () => failed(get.error);
        };
      }),
  );
const storedWhen = async (ready) => {
  let data;
  for (let i = 0; i < 30; i += 1) {
    data = await stored();
    if (ready(data)) return data;
    await page.waitForTimeout(100);
  }
  return data;
};
/** Whether the keyboard is on the element (after a choice its button is gone). */
const focused = (selector) =>
  page.evaluate((sel) => document.activeElement?.matches(sel) ?? false, selector);
const fits = async (where) => {
  const seen = await page.evaluate(() => ({
    wide: document.documentElement.scrollWidth > innerWidth,
    small: [
      ...document.querySelectorAll(
        '.app-view:not([hidden]) main :is(button, select, label:has(input[type=radio], input[type=checkbox]))',
      ),
    ]
      .filter((el) => {
        const box = el.getBoundingClientRect();
        return box.width > 0 && (box.height < 44 || box.width < 44);
      })
      .map((el) => el.textContent),
  }));
  expect(
    !seen.wide && seen.small.length === 0,
    `${where}: no horizontal scrolling, targets at least 44 px ${seen.small.join(' | ')}`,
  );
};
const openHabit = async (title) => {
  await today.getByRole('button', { name: `More about ${title}`, exact: true }).click();
  await today.getByRole('button', { name: 'About This Habit' }).click();
  await today.getByRole('heading', { name: title }).waitFor();
};
const back = () => today.getByRole('button', { name: 'Back', exact: true }).click();
const cards = () => today.getByRole('checkbox').count();
const openJourney = async () => {
  await tab('Journey');
  await journey.locator('.qa-growing, .qa-station-card').first().waitFor();
  if ((await journey.locator('.qa-growing').count()) > 0)
    await journey.locator('.qa-growing').click();
  await journey.locator('.qa-station-card').waitFor();
};

try {
  await open(0);
  await page.getByRole('button', { name: 'Choose a Journey' }).click();
  await journey.getByRole('button', { name: /A gentle morning/ }).click();
  await journey.getByRole('button', { name: 'Start This Journey' }).click();
  await journey.getByRole('button', { name: 'Start', exact: true }).click();
  await journey.getByRole('button', { name: 'Create the Task' }).click();
  await page.getByRole('checkbox', { name: WATER }).waitFor();
  const [water] = (await stored()).taskRepeatCfg.ids;
  const cfg = (data, id) => data.taskRepeatCfg.entities[id];

  // The growing step: ending the journey stops it, not its page.
  await openHabit(WATER);
  await today.getByText(/A journey grows this step/).waitFor();
  expect(
    (await today.getByRole('button', { name: 'Stop This Habit' }).count()) === 0,
    'the habit a journey grows has no Stop on its page',
  );
  await today.getByText('The journey then looks at its days').waitFor();
  await back();

  // Five mornings ticked off.
  for (let n = 0; n < 5; n += 1) {
    if (n > 0) await open(n);
    await tab('Today');
    await page.getByRole('checkbox', { name: WATER }).click();
    await page.locator('.app-habit[aria-checked=true]').waitFor();
  }
  await openJourney();
  await journey.getByRole('button', { name: 'Continue', exact: true }).click();
  await journey.getByRole('button', { name: 'Stay Here a While' }).waitFor();
  await journey.getByRole('button', { name: 'Continue', exact: true }).click();
  await journey.getByRole('button', { name: 'Create the Task' }).waitFor();

  // Replace or keep both.
  const setupText = await journey.locator('.qa-main').innerText();
  expect(
    setupText.includes(`Your earlier task "${WATER}" still repeats`) &&
      !setupText.includes('Super Productivity') &&
      (await journey.getByRole('button', { name: 'Open the Earlier Task' }).count()) === 0,
    'the set-up names the earlier task, not Super Productivity',
  );
  await fits('set up with the earlier task');
  await journey.getByRole('button', { name: 'Keep Both' }).scrollIntoViewIfNeeded();
  await shot('0-replace-or-keep');
  await journey.getByRole('button', { name: 'Replace the Earlier Task' }).click();
  await journey.getByText('Your earlier task makes no new tasks.', { exact: false }).waitFor();
  let data = await storedWhen((d) => cfg(d, water).repeatUntilDay === day(4));
  expect(cfg(data, water).repeatUntilDay === day(4), 'replace ends the earlier repeat with today');
  expect(await focused('#qa-earlier-undo'), 'after Replace the keyboard is on its Undo');
  await journey.getByRole('button', { name: 'Undo' }).scrollIntoViewIfNeeded();
  await shot('1-replaced');
  await journey.getByRole('button', { name: 'Undo' }).click();
  data = await storedWhen((d) => !('repeatUntilDay' in cfg(d, water)));
  expect(!('repeatUntilDay' in cfg(data, water)), 'undo takes the end date back');
  await journey.getByRole('button', { name: 'Keep Both' }).click();
  await journey.getByText('You keep both tasks.').waitFor();
  expect(await focused('#qa-earlier-kept'), 'after Keep Both the keyboard is on its text');
  await journey.getByRole('button', { name: 'Create the Task' }).click();
  await page.getByRole('checkbox', { name: STRETCH }).waitFor();
  data = await stored();
  const stretch = data.taskRepeatCfg.ids.find((id) => id !== water);
  expect(
    data.taskRepeatCfg.ids.length === 2 && !('repeatUntilDay' in cfg(data, water)),
    'keep both writes nothing: both repeats go on',
  );

  // The earlier habit's page stops it.
  await tab('Today');
  await openHabit(WATER);
  await today.getByText('No new tasks are made. What you did stays counted.').waitFor();
  expect(
    (await today.getByText('The journey then looks at its days').count()) === 0,
    'the earlier habit’s schedule no longer speaks of the journey',
  );
  await fits('the earlier habit’s page');
  await today.getByRole('button', { name: 'Stop This Habit' }).scrollIntoViewIfNeeded();
  await shot('2-page-stop');
  await today.getByRole('button', { name: 'Stop This Habit' }).click();
  await said('Stopped.');
  data = await storedWhen((d) => cfg(d, water).repeatUntilDay === day(4));
  expect(
    cfg(data, water).repeatUntilDay === day(4) && data.task.ids.length === 6,
    'stop writes the end date; no task is removed',
  );
  await today.getByText(/^Stopped\. No new tasks are made/).waitFor();
  expect(
    (await today.getByRole('button', { name: 'Pause', exact: true }).count()) === 0,
    'a stopped habit shows only that it is stopped',
  );
  await shot('3-stopped');
  await page.locator('.app-message').getByRole('button', { name: 'Undo' }).click();
  data = await storedWhen((d) => !('repeatUntilDay' in cfg(d, water)));
  expect(!('repeatUntilDay' in cfg(data, water)), 'undo lets the habit go on');
  await today.getByRole('button', { name: 'Stop This Habit' }).click();
  await storedWhen((d) => cfg(d, water).repeatUntilDay === day(4));
  await back();

  await page.getByRole('checkbox', { name: STRETCH }).click();
  await page.getByRole('checkbox', { name: STRETCH, checked: true }).waitFor();

  // The next day only the growing step is on Today.
  await open(5);
  await page.getByRole('checkbox', { name: STRETCH }).waitFor();
  data = await stored();
  expect(
    (await cards()) === 1 &&
      !data.task.ids.includes(`rpt_${water}_${day(5)}`) &&
      !(await today.locator('.qa-main').innerText()).includes('Not today'),
    'the next day: one card, no task of the stopped habit, nothing under "Not today"',
  );
  await fits('Today after a stop');
  await shot('4-today-after-stop');

  // End the journey and stop its task too.
  await openJourney();
  await journey.getByRole('button', { name: 'Menu' }).click();
  await journey.getByRole('menuitem', { name: 'End Journey' }).click();
  await journey.getByRole('button', { name: 'Stop the Task Too' }).waitFor();
  await fits('the home after ending a journey');
  await journey.getByRole('button', { name: 'Stop the Task Too' }).scrollIntoViewIfNeeded();
  await shot('5-ended');
  await journey.getByRole('button', { name: 'Stop the Task Too' }).click();
  await journey.getByText(/and stopped its task/).waitFor();
  data = await storedWhen((d) => cfg(d, stretch).repeatUntilDay === day(5));
  expect(cfg(data, stretch).repeatUntilDay === day(5), 'Stop the Task Too ends its repeat');
  expect(await focused('#qa-ended-undo'), 'after Stop the Task Too the keyboard is on Undo');
  await journey.getByText(/and stopped its task/).scrollIntoViewIfNeeded();
  await shot('6-ended-stopped');
  await journey.getByRole('button', { name: 'Undo' }).click();
  await journey.locator('.qa-growing').waitFor();
  data = await storedWhen((d) => !('repeatUntilDay' in cfg(d, stretch)));
  expect(
    !('repeatUntilDay' in cfg(data, stretch)) &&
      !data.pluginUserData.some((e) => e.id.includes('run-end') && e.data !== ''),
    'undo takes back the end and the stop',
  );
  await openJourney();
  await journey.getByRole('button', { name: 'Menu' }).click();
  await journey.getByRole('menuitem', { name: 'End Journey' }).click();
  await journey.getByRole('button', { name: 'Stop the Task Too' }).click();
  await storedWhen((d) => cfg(d, stretch).repeatUntilDay === day(5));

  // The day after, nothing is left on Today.
  await open(6);
  await tab('Today');
  await today.getByRole('button', { name: 'Choose a Journey' }).waitFor();
  const list = await today.locator('.qa-main').innerText();
  expect(
    (await cards()) === 0 &&
      !list.includes('Not today') &&
      list.includes('Start with one small habit'),
    'after the journey ended with its task: nothing on Today, and it leads to the journeys',
  );
  await fits('Today after ending');
  await shot('7-today-after-end');
} catch (error) {
  await shot('failed').catch(() => undefined);
  throw error;
} finally {
  await browser.close();
  await site.close();
}
