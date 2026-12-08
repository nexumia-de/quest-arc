// The app speaks for itself, not for Super Productivity (#201): in a
// fresh profile the welcome says that QuestArc makes the tasks, set-up
// offers no existing task when there is none to use and suggests an
// alarm instead of a reminder on the task, the journey's menu has no
// Settings, and the Data tab holds "How QuestArc motivates you" and
// removing QuestArc's data "on this device". After the removal the task
// is still there, so the next set-up offers it. Run after `npm run build`.
// Screenshots go to dist/walk/<width>-own-*.png.
//
//   node e2e/walk-own-texts.mjs [width height]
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
await page.clock.install({ time: new Date('2026-03-02T08:00:00') });
page.on('pageerror', (error) => console.log('page error:', error.message));

const shot = (name) => page.screenshot({ path: join(OUT, `${width}-own-${name}.png`) });
const tab = (name) => page.locator('.app-tabs').getByRole('button', { name, exact: true }).click();
const journey = page.locator('.app-view').nth(1);
const data = page.locator('.app-view').nth(2);
const settings = () => journey.getByRole('button', { name: 'Settings' }).count();
const toSetUp = async () => {
  await journey.getByRole('button', { name: 'Choose a Journey' }).click();
  await journey.getByRole('button', { name: /A gentle morning/ }).click();
  await journey.getByRole('button', { name: 'Start This Journey' }).click();
  await journey.getByRole('button', { name: 'Start', exact: true }).click();
  await journey.getByRole('button', { name: 'Create the Task' }).waitFor();
};
const existing = () => journey.getByRole('button', { name: 'Use an Existing Task' });

try {
  await page.goto(site.url, { waitUntil: 'load' });
  await page.locator('.app-tabs').waitFor();

  await tab('Journey');
  await journey.getByRole('heading', { name: 'Welcome to QuestArc' }).waitFor();
  const welcome = await journey.locator('.qa-main').innerText();
  expect(
    welcome.includes('QuestArc makes one small recurring task for each step') &&
      !welcome.includes('normal tasks'),
    'the welcome says that QuestArc makes the tasks',
  );
  expect((await settings()) === 0, 'the welcome has no Settings button');

  await toSetUp();
  // The tasks arrive after the screen is drawn; let them.
  await page.waitForTimeout(300);
  const setUp = await journey.locator('.qa-main').innerText();
  expect((await existing().count()) === 0, 'a fresh app offers no existing task');
  expect(
    setUp.includes('You could create it now.') && !setUp.includes('you already have'),
    'the set-up text names only creating the task',
  );
  expect(
    setUp.includes('set an alarm on your phone') && !setUp.includes("task's repeat"),
    'set-up suggests an alarm, not a reminder on the task',
  );
  await shot('1-setup');

  await journey.getByRole('button', { name: 'Create the Task' }).click();
  await page.getByRole('checkbox', { name: /drink a glass of water/ }).waitFor();
  await tab('Journey');
  await journey.locator('.qa-growing, .qa-station-card').first().waitFor();
  if ((await journey.locator('.qa-growing').count()) > 0)
    await journey.locator('.qa-growing').click();
  await journey.locator('.qa-station-card').waitFor();
  await journey.getByRole('button', { name: 'Menu' }).click();
  const menu = await journey.locator('.qa-menu').innerText();
  expect(
    menu.includes('End Journey') && !menu.includes('Settings'),
    `the journey menu has no Settings (${menu.replace(/\n/g, ', ')})`,
  );
  await shot('2-menu');
  await page.keyboard.press('Escape');

  await tab('Data');
  await data.getByRole('button', { name: /How QuestArc motivates you/ }).click();
  const motivates = await data.locator('.qa-main').innerText();
  expect(
    motivates.includes('an alarm on your phone') && !motivates.includes('you set it there'),
    'the motivates page opens on Data and speaks of an alarm',
  );
  expect(
    await page.evaluate(() => document.activeElement?.id === 'app-data-back'),
    'the keyboard is on Back',
  );
  await shot('3-motivates');
  await data.getByRole('button', { name: 'Back' }).click();
  expect(
    await page.evaluate(() => document.activeElement?.id === 'app-motivates'),
    'back on Data, the keyboard is on the card',
  );

  await data.getByRole('button', { name: "Remove QuestArc's Data" }).click();
  const confirm = await data.getByRole('alert').innerText();
  expect(
    confirm.includes('on this device') && !confirm.includes('all your devices'),
    `the confirmation says "on this device" (${confirm})`,
  );
  await data.getByRole('button', { name: 'Remove Now' }).scrollIntoViewIfNeeded();
  await shot('4-remove');
  await data.getByRole('button', { name: 'Remove Now' }).click();
  await journey.getByRole('heading', { name: 'Welcome to QuestArc' }).waitFor();
  expect(await journey.isVisible(), 'after the removal the Journey tab shows the welcome');
  expect(
    (await data.innerText()).includes('QuestArc has stored nothing yet'),
    'Data says nothing is stored',
  );
  await tab('Today');
  expect(
    (await page.getByRole('checkbox', { name: /drink a glass of water/ }).count()) === 1,
    'the task stays',
  );

  // Now a recurring task exists that no journey follows: it is offered.
  await tab('Journey');
  await toSetUp();
  await existing().waitFor();
  expect(
    (await journey.locator('.qa-main').innerText()).includes('you already have'),
    'with a task to use, set-up offers it',
  );
  await shot('5-setup-existing');
} finally {
  await browser.close();
  site.close();
}
