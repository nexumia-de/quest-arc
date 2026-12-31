// Walks removing a journey that was ended early in the built standalone
// app (#259): a journey is started and ended, the shelf's **Remove This
// Journey** takes it away at once with Undo in its row's place, Undo
// brings back every record, and after removing it again the home has no
// Undo of the end any more; the moment and the task stay. After each
// step it reads what the app stored. Run after `npm run build`.
//
//   node e2e/walk-remove.mjs [width height]
/* global document, innerWidth, indexedDB -- in functions the page runs */
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, launch, serve } from './serve.mjs';

const [width = 360, height = 720] = process.argv.slice(2).map(Number);
const OUT = resolve('dist', 'walk');
mkdirSync(OUT, { recursive: true });

const site = await serve();
const browser = await launch();
const context = await browser.newContext({ viewport: { width, height } });
const page = await context.newPage();
await page.clock.install({ time: new Date('2026-03-02T08:00:00') });
page.on('pageerror', (error) => console.log('page error:', error.message));

const shot = (name) => page.screenshot({ path: join(OUT, `${width}-remove-${name}.png`) });
const tab = (name) => page.locator('.app-tabs').getByRole('button', { name, exact: true }).click();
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
/** The records that stand, by key without the plugin's prefix. */
const records = (data) =>
  Object.fromEntries(
    data.pluginUserData
      .filter((e) => e.data !== '')
      .map((e) => [e.id.slice(e.id.indexOf(':') + 1), e.data])
      .sort(([a], [b]) => a.localeCompare(b)),
  );
const ofRuns = (data) =>
  Object.keys(records(data)).filter((key) => !/^(anchor|place|journey):/.test(key));
const storedWhen = async (ready) => {
  let data;
  for (let i = 0; i < 30; i += 1) {
    data = await stored();
    if (ready(data)) return data;
    await page.waitForTimeout(100);
  }
  return data;
};
const focusedText = () => page.evaluate(() => document.activeElement?.textContent ?? '');
const fits = async (where) => {
  const seen = await page.evaluate(() => ({
    wide: document.documentElement.scrollWidth > innerWidth,
    small: [...document.querySelectorAll('.app-view:not([hidden]) main button')]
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
const remove = journey.getByRole('button', { name: 'Remove This Journey' });
const undo = journey.getByRole('button', { name: 'Undo' });
const removed = journey.getByText('"A gentle morning" is removed.');

try {
  await page.goto(site.url, { waitUntil: 'load' });
  await page.locator('.app-tabs').waitFor();
  await page.getByRole('button', { name: 'Choose a Journey' }).click();
  await journey.getByRole('button', { name: /A gentle morning/ }).click();
  await journey.getByRole('button', { name: 'Start This Journey' }).click();
  await journey.getByRole('button', { name: 'Start', exact: true }).click();
  await journey.getByRole('button', { name: 'Create the Task' }).click();
  await page.getByRole('checkbox').first().waitFor();

  await tab('Journey');
  await journey.locator('.qa-growing, .qa-station-card').first().waitFor();
  if ((await journey.locator('.qa-growing').count()) > 0)
    await journey.locator('.qa-growing').click();
  await journey.locator('.qa-station-card').waitFor();
  await journey.getByRole('button', { name: 'Menu' }).click();
  await journey.getByRole('menuitem', { name: 'End Journey' }).click();
  await undo.waitFor();
  const before = await storedWhen((d) => ofRuns(d).some((key) => key.startsWith('run-end:')));

  await journey.getByRole('button', { name: 'Menu' }).click();
  await journey.getByRole('menuitem', { name: 'Shelf' }).click();
  await journey.getByText(/ended early/).waitFor();
  await fits('the shelf with a journey ended early');
  await shot('1-shelf');

  await remove.click();
  await removed.waitFor();
  let data = await storedWhen((d) => ofRuns(d).length === 0);
  expect(ofRuns(data).length === 0, `no record of the run stands ${ofRuns(data).join(' ')}`);
  expect(
    Object.keys(records(data)).some((key) => key.startsWith('anchor:')) &&
      data.task.ids.join() === before.task.ids.join() &&
      JSON.stringify(data.taskRepeatCfg) === JSON.stringify(before.taskRepeatCfg),
    'the moment, the task and its repeat stay',
  );
  expect((await remove.count()) === 0, 'the row is gone');
  expect((await focusedText()) === 'Undo', 'the keyboard is on Undo');
  await fits('the shelf after removing');
  await shot('2-removed');

  await undo.click();
  await remove.waitFor();
  const same = JSON.stringify(records(before));
  data = await storedWhen((d) => JSON.stringify(records(d)) === same);
  expect(JSON.stringify(records(data)) === same, 'Undo writes every record back as it was');
  expect((await removed.count()) === 0, 'the message is gone after Undo');
  expect((await focusedText()) === 'Remove This Journey', 'the keyboard is on the row again');

  await remove.click();
  await removed.waitFor();
  await journey.getByRole('button', { name: 'Back', exact: true }).click();
  await journey.getByRole('button', { name: 'A New Moment' }).waitFor();
  expect((await undo.count()) === 0, 'the home offers no Undo for the end of a removed journey');
  await fits('the home after removing');
  await shot('3-home');
  await journey.getByRole('button', { name: 'Menu' }).click();
  await journey.getByRole('menuitem', { name: 'Shelf' }).click();
  await journey.getByText(/Nothing on the shelf yet/).waitFor();
  expect((await undo.count()) === 0, 'the shelf opened again is empty');
} catch (error) {
  await shot('failed').catch(() => undefined);
  throw error;
} finally {
  await browser.close();
  await site.close();
}
