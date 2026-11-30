// Walks screen 3 of the built standalone app with a self-chosen start day
// (#182): Pick a date, a later day in the date field, Start, and the
// stored run and first stage carry that day, not today. Picking a date
// does not redraw the screen, so this guards what Start reads. Run after
// `npm run build`.
//
//   node e2e/walk-start-date.mjs [width height]
/* global indexedDB -- in functions the page runs */
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, launch, serve } from './serve.mjs';

const [width = 360, height = 720] = process.argv.slice(2).map(Number);
const OUT = resolve('dist', 'walk');
mkdirSync(OUT, { recursive: true });
const TODAY = '2026-03-02';
const PICKED = '2026-03-05';

const site = await serve();
const browser = await launch();
const context = await browser.newContext({ viewport: { width, height } });
const page = await context.newPage();
await page.clock.install({ time: new Date(`${TODAY}T08:00:00`) });
page.on('pageerror', (error) => console.log('page error:', error.message));

const journey = page.locator('.app-view').nth(1);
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
const record = (data, prefix) => {
  const entry = data.pluginUserData.find((e) => e.id.startsWith(`questarc:${prefix}`));
  return entry && (typeof entry.data === 'string' ? JSON.parse(entry.data) : entry.data);
};

try {
  await page.goto(site.url, { waitUntil: 'load' });
  await page.locator('.app-tabs').waitFor();
  await page.getByRole('button', { name: 'Open the Journey' }).click();
  await journey.getByRole('button', { name: 'Choose a journey' }).click();
  await journey.getByRole('button', { name: /A gentle morning/ }).click();
  await journey.getByRole('button', { name: 'Start this journey' }).click();
  await journey.getByText('Pick a date', { exact: true }).click();
  const field = journey.locator('input[type=date]');
  expect((await field.inputValue()) === TODAY, 'the date field opens on today');
  await field.fill(PICKED);
  await journey.getByRole('button', { name: 'Start', exact: true }).click();
  await journey.getByRole('button', { name: 'Create the task' }).waitFor();

  const data = await stored();
  const run = record(data, 'run:');
  const stage = record(data, 'stage:');
  expect(run?.startDay === PICKED, `the run starts on the picked day: ${run?.startDay}`);
  expect(
    stage?.acceptedDay === PICKED,
    `the first stage is accepted on the picked day: ${stage?.acceptedDay}`,
  );
} catch (error) {
  await page.screenshot({ path: join(OUT, `${width}-start-date-failed.png`) }).catch(() => {});
  throw error;
} finally {
  await browser.close();
  await site.close();
}
