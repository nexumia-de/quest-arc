// Walks the journey screen after a week without ticks (#199): the
// station's card stands right under the build, and under it one notice
// at a time, by priority: the hard week (put aside with "Got It"), then
// the weekly look back, then "Try this", then the reminder question.
// A notice's button sits under its text. On a phone its first line
// stands in view: the place piece gives up height for it (#219). At 720 px and wider the card
// and the notice have the same width, and the build and the card stand
// centred. Run after `npm run build`.
//
//   node e2e/walk-notices.mjs [width height]
/* global document, innerWidth, requestAnimationFrame -- in functions the page runs */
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

const shot = (name) => page.screenshot({ path: join(OUT, `${width}-notices-${name}.png`) });
const journey = page.locator('.app-view').nth(1);
const notices = journey.locator('.qa-card-area .qa-banner');
const open = async (day) => {
  if (day) await page.clock.setSystemTime(new Date(`${day}T08:00:00`));
  await page.goto(site.url, { waitUntil: 'load' });
  await page.locator('.app-tabs').waitFor();
};
const openJourney = async () => {
  await page.locator('.app-tabs').getByRole('button', { name: 'Journey' }).click();
  // The tab keeps the journey screen open; else the place on the Valley opens it.
  const card = journey.locator('.qa-station-card');
  await card.or(journey.locator('.qa-growing')).first().waitFor();
  if ((await card.count()) === 0) await journey.locator('.qa-growing').first().click();
  await card.waitFor();
};
const layout = () =>
  page.evaluate(async () => {
    // The piece is fitted once the screen stands (#219): measure after the next frame.
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const view = document.querySelector('.app-view:not([hidden]) .qa-journey');
    const box = (el) => el?.getBoundingClientRect().toJSON();
    const area = view.querySelector('.qa-card-area');
    const notice = area.querySelector('.qa-banner');
    return {
      order: [...area.children].map((el) => (el.matches('.qa-station-card') ? 'card' : 'notice')),
      view: box(view),
      build: box(view.querySelector('.qa-build')),
      card: box(area.querySelector('.qa-station-card')),
      notice: box(notice),
      text: box(notice?.querySelector('p')),
      area: box(area),
      page: box(view.closest('.qa-main')),
      more: area.hasAttribute('data-more'),
      // The first line of the notice's text, and the piece's height (#219).
      line: (() => {
        const range = document.createRange();
        if (notice) range.selectNodeContents(notice.querySelector('p') ?? notice);
        return range.getClientRects()[0]?.toJSON();
      })(),
      piece: box(view.querySelector('.qa-place-piece')),
      scene: box(view.querySelector('.qa-place-piece .qa-valley')),
      buttons: [...(notice?.querySelectorAll('button') ?? [])].map(box),
      wide: document.documentElement.scrollWidth > innerWidth,
      small: [...document.querySelectorAll('.app-view:not([hidden]) :is(button, select, label)')]
        .map((el) => el.getBoundingClientRect())
        .filter((b) => b.width > 0 && (b.height < 44 || b.width < 44)).length,
    };
  });
const one = async (start, button, where) => {
  await notices.first().waitFor();
  const seen = await layout();
  const text = await notices.first().innerText();
  expect((await notices.count()) === 1, `${where}: one notice (${await notices.count()})`);
  expect(seen.order.join() === 'card,notice', `${where}: the card first, the notice under it`);
  expect(text.startsWith(start), `${where}: the notice is "${start} …" (${text})`);
  expect(
    seen.buttons.length > 0 && seen.buttons.every((b) => b.top >= seen.text.bottom),
    `${where}: its buttons stand under its text`,
  );
  expect(
    (await notices.first().getByRole('button', { name: button, exact: true }).count()) === 1,
    `${where}: it says ${button}`,
  );
  expect(!seen.wide && seen.small === 0, `${where}: no horizontal scrolling, targets 44 px`);
  if (width < 720) {
    // Above the fade at the end of the card area; else the piece has given up all it can.
    const view = seen.area.bottom - (seen.more ? 24 : 0);
    const least = Math.round((160 * seen.scene.width) / 360);
    expect(
      seen.line.bottom <= view + 0.5 || (Math.round(seen.piece.height) === least && seen.more),
      `${where}: the notice's first line is in view, or the piece is at its least and the end fades (${seen.line.bottom} / ${view}, piece ${seen.piece.height})`,
    );
    expect(
      seen.area.bottom <= seen.page.bottom + 0.5,
      `${where}: the card area ends where the page ends (${seen.area.bottom} / ${seen.page.bottom})`,
    );
  }
  if (width >= 720) {
    expect(
      Math.abs(seen.card.width - seen.notice.width) < 1 &&
        Math.abs(seen.card.left - seen.notice.left) < 1,
      `${where}: card and notice share one column (${seen.card.width} / ${seen.notice.width})`,
    );
    const left = seen.build.left - seen.view.left;
    const right = seen.view.right - seen.card.right;
    expect(
      Math.abs(left - right) < 2,
      `${where}: build and card stand centred (${left} / ${right})`,
    );
  }
  return seen;
};

try {
  await open();
  await page.getByRole('button', { name: 'Choose a Journey' }).click();
  await journey.getByRole('button', { name: /A gentle morning/ }).click();
  await journey.getByRole('button', { name: 'Start This Journey' }).click();
  await journey.locator('#qa-why').fill('Calmer mornings');
  await journey.getByRole('button', { name: 'Start', exact: true }).click();
  await journey.getByRole('button', { name: 'Create the Task' }).click();
  await page.locator('.app-view').first().getByRole('checkbox').first().waitFor();

  // A week later, nothing ticked: hard week, look back and nugget are due.
  await open('2026-03-09');
  await openJourney();
  const first = await one('A hard week?', 'Got It', 'after a week');
  if (width < 720) expect(first.card.top < height, 'the station card starts on the first screen');
  expect(
    (await journey.getByRole('button', { name: 'Good to Know' }).count()) === 0,
    'no "Good to Know"',
  );
  await shot('0-hard-week');

  await notices.first().getByRole('button', { name: 'Got It' }).click();
  await one('Weekly look back', 'Answer', 'after Got it');
  await shot('1-look-back');

  await notices.first().getByRole('button', { name: 'Answer' }).click();
  await journey.getByRole('button', { name: 'Skip This Week' }).click();
  await one('Try this:', 'Got It', 'after the look back');
  await shot('2-try-this');

  // Last, in the station's first weeks: the reminder, put aside with Not Now.
  await notices.first().getByRole('button', { name: 'Got It' }).click();
  await one('Would a reminder', 'Not Now', 'after Try this');
  await notices.first().getByRole('button', { name: 'Not Now' }).click();
  await notices.first().waitFor({ state: 'detached' });
  expect((await notices.count()) === 0, 'then no notice is left');
} catch (error) {
  await shot('failed');
  throw error;
} finally {
  await browser.close();
  await site.close();
}
