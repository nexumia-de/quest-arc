// Tries the built plugin inside Super Productivity's web app, in a fresh
// browser profile with throwaway data (docs/development.md, real app):
// install and enable the ZIP, start "A gentle morning", create the task,
// make it recurring in Super Productivity's own dialog, tick it off, and
// check the message, the home with its moment and the journey. Screenshots go to
// dist/real-app/.
//
//   node e2e/real-app.mjs [width height]
//
// QUESTARC_SP_URL picks the app: by default the live web app; CI runs
// Super Productivity's Docker image at a pinned digest on localhost
// (.github/workflows/ci.yml). The live app goes through HTTPS_PROXY when
// it is set; a local app never does (e2e/sp.mjs).
import { BASE, expect, install, journey, makeRecurring, open, start, tick } from './sp.mjs';

const [width = 1200, height = 800] = process.argv.slice(2).map(Number);
const { browser, page, view, shot } = await open(width, height, {
  // A fixed morning: on the real clock a run could pass midnight (#256).
  clock: new Date('2026-11-16T08:00:00'),
});

try {
  const version = await start(page);
  const shown = await install(page);
  console.log('Super Productivity', version ?? shown);
  await shot('', '1-installed');

  // Start the journey and create the task.
  await page.goto(`${BASE}#/plugins/questarc/index`);
  await page.keyboard.press('Escape');
  await view().getByRole('button', { name: 'Choose a Journey' }).click();
  await view()
    .getByRole('button', { name: /A gentle morning/ })
    .click();
  await view().getByRole('button', { name: 'Start This Journey' }).click();
  await view().locator('#qa-why').fill('Calmer mornings');
  await view().getByRole('button', { name: 'Start', exact: true }).click();
  await view().getByRole('button', { name: 'Create the Task' }).click();
  await page.waitForTimeout(2500);
  await shot('', '2-created');
  // The way it names exists in the task's panel, open beside it: a row
  // "Repeat" from 20.4 on; before, "Schedule Task" with "Repeat" in its
  // dialog, or "Planned for" once the task has a day (#254).
  const panel = page.locator('task-detail-item');
  await panel.first().waitFor();
  const hasRepeat = (await panel.getByText('Repeat', { exact: true }).count()) > 0;
  const entry = hasRepeat ? 'choose Repeat' : 'first choose Schedule Task';
  const setup = await view().locator('main').innerText();
  expect(setup.includes(entry), `the view explains how to set the repeat: ${entry} (${setup})`);
  if (!hasRepeat) {
    const dialog = page.locator('mat-dialog-container');
    const planned = panel.getByText('Planned for', { exact: true });
    const unplanned = panel.getByText('Schedule Task', { exact: true });
    await unplanned.click({ force: true });
    await dialog.getByRole('button', { name: 'Today' }).first().click();
    // A click while the dialog still closes would open nothing.
    await dialog.waitFor({ state: 'detached' });
    await planned.waitFor();
    expect((await unplanned.count()) === 0, 'a planned task has no Schedule Task');
    expect(
      setup.includes('Schedule Task or Planned for'),
      'the view names the entry of a planned task',
    );
    await planned.click({ force: true });
    await dialog.getByText('Repeat', { exact: true }).waitFor();
    await dialog.getByRole('button', { name: /Unschedule/ }).click();
    await dialog.waitFor({ state: 'detached' });
    await unplanned.waitFor();
  }

  await makeRecurring(page);
  expect(
    (await view().locator('.qa-title').innerText()) === 'After getting up',
    'the journey picks up the repeat',
  );

  const messages = await tick(page, 'Getting up: drink a glass of water');
  expect(
    messages.some((m) => m.startsWith('Drink a glass of water: done. 1 of 5 days.')),
    `message after the completion (${messages.join(' | ')})`,
  );

  await page.goto(`${BASE}#/plugins/questarc/index`);
  await page.waitForTimeout(3000);
  // The home is the moments (#96); the growing step opens the journey.
  const moment = await view().locator('.qa-home').innerText();
  expect(
    moment.includes('After getting up') && moment.includes('1 of 5 days'),
    `the home shows the moment with its growing step (${moment})`,
  );
  await shot('', '3a-home');
  await journey(view);
  const card = await view().locator('.qa-station-card').innerText();
  expect(
    card.includes('1 of 5 days') && card.includes('Calmer mornings'),
    'the card counts the completion',
  );
  expect((await view().locator('.qa-build').count()) === 1, 'the journey shows its build');
  await shot('', '3-journey');
} catch (error) {
  await shot('failed-', 'page').catch(() => undefined);
  throw error;
} finally {
  await browser.close();
}
