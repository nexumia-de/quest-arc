// Walks Today after missed days (#196): a habit left open on Monday
// and Tuesday stands on Friday as one card, today's. Its page says
// "Also open from earlier days: 2" and finishes them as "won't do",
// with Undo. A day without a task of its own (left out ahead) shows
// the newest open task once, with its day in words; ticked off, no
// older one takes its place. Run after
// `npm run build`.
//
//   node e2e/walk-missed.mjs [width height]
/* global document, innerWidth, indexedDB -- in functions the page runs */
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, launch, serve } from './serve.mjs';

const [width = 360, height = 720] = process.argv.slice(2).map(Number);
const OUT = resolve('dist', 'walk');
mkdirSync(OUT, { recursive: true });
const TASK = 'Getting up: drink a glass of water';

const site = await serve();
const browser = await launch();
const context = await browser.newContext({ viewport: { width, height } });
const page = await context.newPage();
await page.clock.install({ time: new Date('2026-03-02T08:00:00') });
page.on('pageerror', (error) => console.log('page error:', error.message));

const shot = (name) => page.screenshot({ path: join(OUT, `${width}-missed-${name}.png`) });
const today = page.locator('.app-view').first();
const journey = page.locator('.app-view').nth(1);
const cards = () => today.getByRole('checkbox', { name: new RegExp(TASK) });
const said = (text) => page.locator('.app-message:not([hidden])').getByText(text).waitFor();
const open = async (day) => {
  if (day) await page.clock.setSystemTime(new Date(`${day}T08:00:00`));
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
const fits = async (where) => {
  const seen = await page.evaluate(() => ({
    wide: document.documentElement.scrollWidth > innerWidth,
    small: [...document.querySelectorAll('.app-view:not([hidden]) :is(button, select, label)')]
      .map((el) => el.getBoundingClientRect())
      .filter((box) => box.width > 0 && (box.height < 44 || box.width < 44)).length,
  }));
  expect(
    !seen.wide && seen.small === 0,
    `${where}: no horizontal scrolling, targets at least 44 px`,
  );
};
const openPage = async () => {
  await today.getByRole('button', { name: `More about ${TASK}` }).click();
  await today.getByRole('button', { name: 'About This Habit' }).click();
  await today.getByRole('heading', { name: TASK }).waitFor();
};

try {
  await open();
  await page.getByRole('button', { name: 'Open the Journey' }).click();
  await journey.getByRole('button', { name: 'Choose a journey' }).click();
  await journey.getByRole('button', { name: /A gentle morning/ }).click();
  await journey.getByRole('button', { name: 'Start this journey' }).click();
  await journey.locator('#qa-why').fill('Calmer mornings');
  await journey.getByRole('button', { name: 'Start', exact: true }).click();
  await journey.getByRole('button', { name: 'Create the task' }).click();
  await cards().waitFor();
  const [cfgId] = (await stored()).taskRepeatCfg.ids;
  const id = (day) => `rpt_${cfgId}_${day}`;

  // Opened on Tuesday and Friday, never ticked.
  await open('2026-03-03');
  await today.locator(`#app-task-${id('2026-03-03')}`).waitFor();
  await open('2026-03-06');
  await today.locator(`#app-task-${id('2026-03-06')}`).waitFor();
  let data = await stored();
  const open3 = ['2026-03-06', '2026-03-03', '2026-03-02'].map(id);
  expect(
    open3.every((each) => data.task.entities[each] && !data.task.entities[each].isDone),
    'three open tasks of the habit are stored: Monday, Tuesday, Friday',
  );
  await page.waitForTimeout(300);
  const list = await today.locator('.qa-main').innerText();
  expect((await cards().count()) === 1, 'Today shows the habit once, with today’s task');
  expect(
    (list.match(/Growing here/gi) ?? []).length === 1 && !/\d{4}-\d{2}-\d{2}|from /.test(list),
    '"Growing here" stands once; no earlier day is named',
  );
  await fits('Today after missed days');
  await shot('0-today');

  // The habit's page: the two earlier ones, won't do and undo.
  await openPage();
  await today.getByRole('heading', { name: 'Also open from earlier days: 2' }).waitFor();
  await fits('the habit’s page with earlier days');
  await shot('1-page');
  await today.getByRole('button', { name: 'Won’t Do', exact: true }).click();
  await said('Earlier days left out.');
  const left = (d, day) => d.task.entities[id(day)];
  const wont = (task) => task.isDone && task.wontDoOn === task.doneOn;
  data = await storedWhen((d) => wont(left(d, '2026-03-02')) && wont(left(d, '2026-03-03')));
  expect(
    wont(left(data, '2026-03-02')) &&
      wont(left(data, '2026-03-03')) &&
      !left(data, '2026-03-06').isDone &&
      data.task.ids.length === 3,
    'won’t do finishes the earlier two as Super Productivity does; today’s stays open, none is removed',
  );
  await today.getByRole('heading', { name: /Also open from earlier days/ }).waitFor({
    state: 'detached',
  });
  expect(
    await page.evaluate(() => document.activeElement?.id === 'app-habit-back'),
    'the keyboard stays on the page',
  );
  await page.locator('.app-message').getByRole('button', { name: 'Undo' }).click();
  data = await storedWhen((d) => !left(d, '2026-03-02').isDone);
  expect(
    !left(data, '2026-03-02').isDone && !left(data, '2026-03-03').isDone,
    'undo opens both again',
  );
  await today.getByRole('heading', { name: 'Also open from earlier days: 2' }).waitFor();

  // Saturday left out ahead: Friday's task stands, said in words.
  await today.getByRole('button', { name: 'Leave Out That Day' }).click();
  await today.getByText(/^Left out: Saturday/).waitFor();
  await open('2026-03-07');
  await cards().first().waitFor();
  await page.waitForTimeout(300);
  const saturday = await today.locator('.qa-main').innerText();
  expect(
    (await cards().count()) === 1 &&
      saturday.includes('from Friday') &&
      !/\d{4}-\d{2}-\d{2}/.test(saturday),
    'without a task today the newest open one stands once, "from Friday"',
  );
  await fits('Today with a task from an earlier day');
  await shot('2-from-friday');

  // Ticking Friday's off does not bring Tuesday's back in its place.
  await cards().first().click();
  data = await storedWhen((d) => left(d, '2026-03-06').isDone);
  expect(left(data, '2026-03-06').isDone, 'Friday’s task is ticked off');
  await today.locator('.app-resting').filter({ hasText: TASK }).waitFor();
  await page.waitForTimeout(300);
  const ticked = await today.locator('.qa-main').innerText();
  expect(
    (await cards().count()) === 0 && !ticked.includes('from '),
    'an older open task does not take the ticked one’s place; the habit is under "Not today"',
  );
  await today.locator('.app-resting').filter({ hasText: TASK }).click();
  await today.getByRole('heading', { name: 'Also open from earlier days: 2' }).waitFor();
  await shot('3-ticked');
} catch (error) {
  await shot('failed').catch(() => undefined);
  throw error;
} finally {
  await browser.close();
  await site.close();
}
