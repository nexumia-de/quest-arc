// The first day not ticked off, in the real app (#256): start "A gentle
// morning" in the evening, create the task and make it recurring, leave
// it open, and come back the next morning. Super Productivity has
// replaced the created task with that day's instance by then; the
// journey still follows it, and its tick counts. The night passes with
// Playwright's clock and a reload. Screenshots go to
// dist/real-app/next-day-*.
//
//   node e2e/real-app-next-day.mjs [width height]
import { BASE, expect, install, makeRecurring, open, reopen, start, tick } from './sp.mjs';

const [width = 1200, height = 800] = process.argv.slice(2).map(Number);
const { browser, page, view, shot } = await open(width, height, {
  clock: new Date('2026-11-16T20:00:00'),
});
const name = (n) => shot('next-day-', n);
const TASK = 'Getting up: drink a glass of water';
const home = () => view().locator('.qa-home').innerText();
/** The id of the only task with the journey's title in Today. */
const taskId = async () => {
  await page.goto(`${BASE}#/tag/TODAY/tasks`);
  const row = page.locator('task').filter({ hasText: TASK });
  await row.first().waitFor();
  await page.waitForTimeout(1500);
  expect((await row.count()) === 1, 'Today has the task once');
  return row.first().getAttribute('id');
};

try {
  const version = await start(page);
  console.log('Super Productivity', version ?? (await install(page)));
  if (version) await install(page);

  // Day 1, evening: the task is created and repeats, and stays open.
  await page.goto(`${BASE}#/plugins/questarc/index`);
  await page.keyboard.press('Escape');
  await view().getByRole('button', { name: 'Choose a Journey' }).click();
  await view()
    .getByRole('button', { name: /A gentle morning/ })
    .click();
  await view().getByRole('button', { name: 'Start This Journey' }).click();
  await view().getByRole('button', { name: 'Start', exact: true }).click();
  await view().getByRole('button', { name: 'Create the Task' }).click();
  await page.waitForTimeout(2500);
  await makeRecurring(page);
  const created = await taskId();

  // Day 2, morning: another task stands in Today, the journey follows it.
  await page.clock.setSystemTime(new Date('2026-11-17T08:00:00'));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(3000);
  const instance = await taskId();
  expect(
    instance !== created && /rpt_.+_2026-11-17$/.test(instance ?? ''),
    `the day's own instance took the place of the created task (${created} → ${instance})`,
  );
  await reopen(page, view);
  const text = await home();
  await name('1-morning');
  expect(
    !text.includes('This station needs a recurring task.'),
    `the journey still has its task (${text})`,
  );

  const messages = await tick(page, TASK);
  expect(
    messages.some((m) => m.startsWith('Drink a glass of water: done. 1 of 5 days.')),
    `message after the first completion (${messages.join(' | ')})`,
  );
  await reopen(page, view);
  expect((await home()).includes('1 of 5 days'), 'the home counts the completion');
  await name('2-done');
} catch (error) {
  await shot('failed-next-day-', 'page').catch(() => undefined);
  throw error;
} finally {
  await browser.close();
}
