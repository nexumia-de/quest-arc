---
type: Concept
title: Development
description: Repository layout, commands, how the plugin is built and packed, running the engine in gjs locally, and the hosts the cloud environment needs.
tags: [development, build, workspace, gjs, environment]
generated: { by: claude-code/2.1.318, at: 2026-11-05 }
---

# Development

## Layout

| Path                      | Job                                                                                                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/engine`         | Pure game engine: snapshot in, game view out; builds `engine.mjs` and the gjs wrapper `engine-cli.mjs`                                              |
| `packages/engine/vectors` | Test vectors (JSON input → expected output), run in Node and later in gjs                                                                           |
| `packages/plugin`         | Super Productivity plugin: host entry `plugin.ts`, adapter `adapter/`, view `ui/`, shared `shared/`, preview `preview/`                             |
| `packages/app`            | Standalone web app (#91): the shared adapter and screens on its own store, a PWA on Cloudflare ([standalone app](#standalone-app-spike))            |
| `content/`                | Journeys (`journeys/`, one self-contained file each, CC BY-SA 4.0 in `LICENSE`), pictures (`art/`), UI and message texts (`i18n/`), schema, example |
| `scripts/`                | Maintenance scripts                                                                                                                                 |
| `tools/wrangler/`         | The pinned wrangler the CI job `deploy` installs to put the app on Cloudflare ([PWA release](pwa-release.md)); not a workspace                      |

## Commands

Node 22.12 or newer.

```sh
scripts/check.sh
```

Run it before every push: CI's job `check` calls the same script. It
installs Ubuntu's `gjs` when it is missing, runs `npm ci` and `npm run
check` with the engine's vectors in gjs, and ends with `check: passed.`
A package name runs only that package's tests, further arguments go to
Vitest:

```sh
scripts/check.sh engine test/vectors.test.ts
```

It does not cover the jobs that need Docker and a browser
([in the real app](#in-the-real-app), [standalone app](#standalone-app))
or an arm64 runner (`speed-aarch64`).

`npm run check` runs, in this order: `format:check` (Prettier), `lint` (ESLint;
the engine has extra rules: no clock, no `Math.random`, no console, no
host globals), `typecheck`, `test` (Vitest: engine, then the plugin's
adapter against a fake plugin API in `packages/plugin/test/`, then the
standalone app's store and host), `build`.

`npm run journeys` runs only the journey files' schema check and the
journey checker ([story format](story-format.md#the-journey-checker)).

## CI and releases

- `.github/workflows/ci.yml` runs `scripts/check.sh` on every
  pull request and push to `main` (job `check`, the required check in
  `.github/rulesets/main.json`; the owner imports the ruleset) and keeps
  the plugin ZIP as an artifact. The jobs `real-app (<walk>)` try the
  ZIP in Super Productivity ([in the real app](#in-the-real-app)) at the
  oldest supported version, one job per walk at the same time (in one
  job they took 38 minutes); job `real-app`, also required, is green
  when all of them passed. The jobs `real-app-newest (<walk>)` (not
  required, #102) do the same at the newest release
  (`packages/plugin/e2e/newest/Dockerfile`) on pushes to `main`, on
  Dependabot's pull requests for a Dockerfile and when the workflow is
  started by hand, not on other pull requests. A newer push to a pull
  request cancels its running checks. Job
  `standalone-app` (not required) walks the spike of the standalone app
  and imports its export into the same Super Productivity
  ([standalone app](#standalone-app-spike)).
- `.github/workflows/release.yml` runs on tags `v<version>`: it runs the
  checks and attaches the ZIP, the engine archive for Pensum
  (`questarc-engine-<version>.tar.gz`) and `SHA256SUMS` to the GitHub
  release (a tag with `-` makes a pre-release). The tag sets the version:
  when `packages/plugin/src/manifest.json` says another one, the build
  writes the tag's version into it and the run shows a warning, also
  when `CHANGELOG.md` has no section for it. It used to stop there
  without building anything, so v4.4.0 and v4.5.1, made on the release
  page from a `main` that still said 4.5.0, got no files (#192);
  v4.5.1 has had them since a run by hand (#194). Only
  the firm (GitHub account `identical7`) makes tags: merge the pull
  request that sets the version and adds its `CHANGELOG.md` section, then
  tag the merge commit on `main`
  (`git tag v3.0.0 && git push origin v3.0.0`) or publish a release for
  it on the release page. A release that already exists keeps its text;
  only a release the workflow creates for a pushed tag gets generated
  notes. To build the files of a published release again (a failed run;
  rerunning that run would use the old workflow), start the workflow by
  hand with its tag; it checks out the tag and attaches the files, and
  refuses a tag without a release, with a draft, or with a release that
  has all its files (Pensum pins the engine archive's SHA-256):
  `gh workflow run release.yml -f tag=v<version>`. The README's install
  steps link to the latest release.
- Dependabot opens weekly pull requests for npm packages and GitHub
  Actions; actions are pinned to a commit SHA with the release as a
  comment.
- Node is pinned in `.nvmrc`.

## Plugin build

`packages/plugin/build.mjs` uses esbuild:

- Journeys come from the module `virtual:questarc-journeys`, which
  `packages/ui/journeys.mjs` builds from every file in
  `content/journeys/` (for esbuild in `build.mjs` and `preview.mjs`, for
  Vitest in `vitest.config.ts`).

- `plugin.js` as a classic script (IIFE): Super Productivity runs it with
  `new Function`, so it must not contain `import`.
- `index.html` with the view's script and `start.css` inlined: iframe
  plugins get no other files from the ZIP. Both are built without
  whitespace, with shorter syntax and with shortened names
  (`minifyWhitespace`, `minifySyntax`, `minifyIdentifiers`), because
  Super Productivity 19.3 installs an `index.html` of at most 100 KB; the
  build fails above it. `plugin.js` stays as it is (limit 5 MB). Names in
  the view are not readable any more: to debug, build without the name
  shortening (`QUESTARC_READABLE=1 npm run build`, the size limit still
  applies, so a failing size message is expected there) or read the
  sources, which the screens' class names (`qa-…`) and texts map to.
- What is data and not code is not in `index.html`: the UI texts
  (`content/i18n/en.json`), the screens' style (`src/ui/style.css`) and
  the ladders' pictures are in `plugin.js` and reach the view once by
  message ([plugin adapter](plugin-adapter.md), "What the view carries").
  `packages/plugin/view-content.mjs` builds two modules for this (esbuild
  and Vitest): `virtual:questarc-style`, the style without whitespace as
  a text for `plugin.js`, and `virtual:questarc-start-texts`, the four
  texts the view shows before `plugin.js` answers. The build fails when
  it finds other UI texts in `index.html`. Measured on 2026-11-14:
  `index.html` 64,127 of 102,400 bytes (89,774 before, #102); a new text
  or style rule no longer adds to it.
- `dist/questarc-<version>.zip` with `manifest.json`, `plugin.js`,
  and `index.html`, packed with fflate. No `icon.svg`: the manifest's
  `"icon": "route"` is a Material icon name.

Install it in Super Productivity: Settings → Plugins → Choose Plugin File.
Use test data, not real tasks.

The plugin's files, one job each:

| Path            | Job                                                                                                                                                                                                                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/plugin.ts` | Wiring in plugin.js: brain, hooks, messages, header button                                                                                                                                                                                                                                                    |
| `src/adapter/`  | The [plugin adapter](plugin-adapter.md): `brain` (evaluate, cache, events), `snapshot`, `records`, `day`, `hooks`, `snacks`, `show-journey` (the message's Show), `reminder-seen`, `repeat-pause`, `binding-repeat`, `messages`, `content-pack` and `art-pack` (what the view gets once), `host` (API subset) |
| `src/shared/`   | Used by plugin.js and the view: `protocol`, `texts` (i18n, holds no texts itself), `plan` (sentences); plugin.js only: `english` (the UI texts), `content` (built-in journeys)                                                                                                                                |
| `src/ui/`       | The view ([no framework](decisions/plugin-ui-without-framework.md)): `app` (shell, navigation), `client` (messages to plugin.js), `content` (takes in what plugin.js sends), `dom`, `screen` (types), `screens/` (one file per screen), `start.css` (inlined), `style.css` (sent by plugin.js)                |
| `preview/`      | Preview page with a fake plugin API and demo data                                                                                                                                                                                                                                                             |

## Preview and screenshots

Super Productivity's test host is blocked in the cloud environment (see
below), so the view is checked in a preview page: `preview/host.ts` runs
the real adapter on demo data (`preview/demo.ts`, never real tasks) with
a fake plugin API, and loads the built view in an iframe that talks to it
the way Super Productivity's bridge does, and registers the same hooks
plugin.js does. Theme variables for light and
dark are transcribed from Super Productivity's styles
(`packages/ui/src/ui/theme.ts`, the shared package's default theme).

```sh
npm run screenshots -w @questarc/plugin
```

This writes `packages/plugin/dist/screenshots/<demo>-<theme>-<size>.png`
at 360 × 720 and 1000 × 700, light and dark, and prints a warning for any
horizontal overflow, text cut off in its box and buttons, links and
fields smaller than 44 px. The third argument is the language Super
Productivity would report (#39): `node screenshots.mjs journey,habit 1 de`
writes `…-de.png` in German, and the preview takes `?lang=de` (or
`de-AT`; anything else is English). Routes then name German buttons
(`welcome:Reise auswählen`, `graduated:Menü>Regal`). Demos (`preview/demo.ts`): `welcome`, `empty`, `own-journey` (a journey of the user's own on the Choose page, #40),
`journey`, `reminder` (a reminder on the task and two weekly answers
of 5 or more, #60), `paired`, `hard-week`, `met`, `stayed`, `skipped`, `comeback`
(the card after a long break, #82), `smaller` (after starting smaller),
`unbound`, `newer`, `build`, `build-ready`, `build-home`, `build-garden`, `build-lookout`,
`before-anchors` (a journey from before #96: the home asks once whether
its moment is the user's), the home with several moments
(`preview/demo-moments.ts`: `moments`, `moments-chain`, `moments-kind`, `moments-rest`),
and for
the habit a finished journey leaves (`preview/demo-habits.ts`, #22):
`habit` (maintained, the weekly question due, answers of eight weeks),
`graduate` (it can graduate), `graduate-later` (the same after "Not
Now": the offer is quiet), `graduated` (the question after two
weeks is due), `not-really` (answered so) and `brought-back` (back,
its repeat gone). After a colon come the buttons or menu items to
click first, in order, separated by `>`:
`empty:Menu>Settings`, `graduate:Have a Look`, `journey:Station` (the
growing step on the home, which opens the journey screen),
`habit:Menu>Shelf` (a name with a comma cannot be given; spaces need
quotes in the shell). In the browser console,
`preview.failMessages('Plugin questarc not found or not loaded')` makes
the view's requests fail as they do while plugin.js is not loaded
(`preview.failMessages(null)` ends it; any other text shows the "could
not read" message with details).
`preview.setRepeat('<task id>')` gives a task a daily repeat, as the user
would in Super Productivity, to try flow B by hand. It uses Playwright
([version](dependencies.md), a development dependency; elsewhere `npx playwright install chromium`;
the cloud image has the headless shell of an older Playwright, build 1243,
and `cdn.playwright.dev` is blocked, so a link
`/opt/pw-browsers/chromium_headless_shell-1248` → `…-1243` made it run on
2026-11-12); open `dist/preview/index.html?demo=walking&theme=dark` in any
browser to look at it by hand.

The pictures (`content/art/`, [decision](decisions/shared-pictures.md))
have their own page, `dist/preview/art.html?theme=light|dark&part=…`
(`preview/art.ts`): `sizes` (every picture at 48, 32 and 24 px, the
default). `node screenshots.mjs art:sizes 2` (in `packages/plugin`,
after `npm run preview`) writes them at scale 2; the second argument is
the device scale. The ladders (#42): `sequence-<ladder>`
(each version, its flowers growing one by one, open when ready, the
lantern, the row of versions), `journey-<ladder>[-ready]` (a static mock
of the journey screen, mid-way or ready) and `palette`; `&hue=<name>`
picks a palette hue. `node screenshots.mjs
art:sequence-lookout,art:journey-home,art:palette 2` writes the
sequences and the palette as one full page 1400 px wide and the mock at
phone size (`art:sequence-lookout@slate` for a hue). The journey screen
itself has the demos `build` (the journey's Well), `build-ready`,
`build-home`, `build-garden` and `build-lookout` (`node screenshots.mjs
build-home:Station,build-ready:Station 2` opens the place with its
flowers); the Valley as
the home (#129) has `valley-1`, `valley-3`, `valley-6` and `valley-6-stacked` (#151; some places with two or three things), one place with one to three things `place-<home|garden>-<1|2|3>` (open it by its name: `place-home-3:brushing`, `place-garden-3:dinner`)
(`node screenshots.mjs valley-1,valley-3,valley-6 2`);
`preview.tick()` in the console ticks today off, to see new marker
elements grow in. The plugin bundles only the pictures of the ladders
(`esbuildLadderArt` in `packages/ui/art.mjs`); the preview pages have all of them. The ladders' files
come from `node scripts/draw-ladders.mjs`, which measures every version before it writes and stops with the broken rule ([decision](decisions/ladder-geometry.md)). `node scripts/draw-ladders.mjs --check` writes nothing and fails when `content/art/` differs from what the script writes; `packages/engine/test/art-generated.test.ts` runs it, so a field the script does not write (#207) or a hand edit cannot slip in. Day Planner's demo draws the same parts
(`tests/art_demo.py sizes|sequence-<ladder>|journey-<ladder>|palette` in
nexumia-de/pensum, through phosh-toolkit's `screenshot.sh -c light|dark`).

## In the real app

`packages/plugin/e2e/real-app.mjs` tries the built ZIP in Super
Productivity's web app (`app.super-productivity.com`) in a fresh browser
profile with throwaway data: install and enable, start "A gentle
morning", create the task, make it recurring in Super Productivity's own
dialog, tick it off, check the message and the journey.
`e2e/real-app-build.mjs` walks the journey screen with the build (#100):
start with another ladder (Home instead of the journey's Well), tick, open the build
from the message's **Show**, see the first marker element, tick on four
more days (Playwright's clock moves the date; the app is reloaded each
day) until the stage is ready, stay a while, continue and see the next
version, then pass the next stage with **I Already Do This** (#81).
`e2e/real-app-return.mjs` walks coming back after a long break (#82):
the second station ticked once, no card after 13 days, the card after
14, **Start Smaller** with the gap called a pause, the first station
current again with the version standing, and the first tick as a
welcome back. `e2e/real-app-graduation.mjs` walks graduation (#22) with
prepared data: a real recurring task ticked once, then the records of a
finished journey and three high weekly answers written through the
view's own message to plugin.js (`questarc:write`, so they pass
`guardWrite`); the offer, **Not Now** as a choice record with the
shelf keeping **Let It Graduate**, the page with its two choices, "Runs by
itself" with **Open the Task**, the shelf, no message when the task is
ticked afterwards, no question after 13 days, the question after 14,
**Not Really**, **Bring It Back** and the habit on the shelf again.
`e2e/real-app-moments.mjs` walks the moments (#96): a journey started
from a moment in the user's own words, the task titled with them, the
home with that moment, its growing step and no box to tick, a name for
the moment; then, with prepared data, the finished journey's step in
"Runs by itself", **Extend This Moment** with the new journey tied to
that step (a chain), and a journey from before anchors confirmed once.
`e2e/real-app-reminder.mjs` walks reminders (#60): the suggestion at
set-up, a start time and a reminder set on the repeat in Super
Productivity's own dialogs (`makeRecurring` with `time` in
`e2e/sp.mjs`), QuestArc reading it (`reminder.set`, the `reminder-seen`
record), and, with two weekly answers of 5 or more written through
plugin.js, the banner "You may not need the reminder any more" with
**Open the Task**.
`e2e/real-app-panel.mjs` checks
the side panel setting: no button by default, the button after turning
it on, QuestArc in the right panel (320 px wide at 1200 px).
`e2e/real-app-quick.mjs` walks the quick form (#89) from the first
question to the first completion of the user's own journey.
`e2e/real-app-next-day.mjs` walks a first day that is not ticked off
(#256): set up in the evening, and the next morning Super Productivity
has replaced the created task with that day's instance; the journey
still follows it and its tick counts. All walks but the side panel's run
on Playwright's clock, so none depends on the time of day; Super
Productivity's reminders run in a worker on the real clock, so the walk
with a reminder is set in 2040. They share the app steps in `e2e/sp.mjs`. Screenshots go to
`packages/plugin/dist/real-app/`.

```sh
npm run build -w @questarc/plugin
```

```sh
cd packages/plugin && node e2e/real-app.mjs 360 720
```

By default it uses the live app. `QUESTARC_SP_URL` points it at another
one; CI (job `real-app`) runs Super Productivity's Docker image at the
version pinned in `packages/plugin/e2e/Dockerfile` (tag and digest,
updated by Dependabot) and runs each walk at 360 × 720 and 1200 × 800
(`npm run e2e -w @questarc/plugin -- <walk>`, one job per walk;
`e2e/run.mjs` lists the walks and runs the two sizes of a walk at the
same time); screenshots are kept as the artifacts
`real-app-screenshots-<walk>`. Each line of a walk's output starts with
its size and is printed as it comes. A new walk goes into `WALKS` in
`e2e/run.mjs` and into the list in `.github/workflows/ci.yml`;
`test/real-app-walks.test.mjs` fails when a script in `e2e/`, `WALKS` and
that list differ. The same locally, all walks one after another:

```sh
docker build -t questarc-sp packages/plugin/e2e
```

```sh
docker run -d -p 8080:80 questarc-sp
```

```sh
QUESTARC_SP_URL=http://localhost:8080/ npm run e2e -w @questarc/plugin
```

It is not part of `npm run check`, because it needs Docker and a
browser. Uploaded plugins start disabled; the script switches QuestArc on.
The image stays on the oldest supported version (`minSupVersion`
19.3.0): one build serves 19.3.x and later
([decision](decisions/one-build-for-older-versions.md)), so Dependabot
proposes only minor and patch updates. When the pinned version changes,
check the [facts](super-productivity-facts.md) §10.

## Shared package

`packages/ui` (`@questarc/ui`, [decision](decisions/standalone-app.md))
holds what both hosts in this repository use: the screens with their
style and default theme (`src/ui/`), the host-independent adapter core
(`src/adapter/`: brain, records, hooks, day, messages in words, the
pictures' pack), the texts and the protocol (`src/shared/`), a fake
plugin API for tests (`src/testing/`) and the build's virtual modules
for journeys and pictures (`journeys.mjs`, `art.mjs`). It is imported by
path (`@questarc/ui/adapter/brain`), has no build of its own and never
imports from `packages/plugin` or `packages/app`. The screens get their
host passed in: `createApp(root, client, host)` with `ViewHost`
(`src/ui/view-host.ts`); no shared code reads the global `PluginAPI`.

## Standalone app

`packages/app` (#91, spike #93) is the shared screens and adapter core
on a second host: its own dataset in Super Productivity's backup format,
kept in IndexedDB, with a Today screen by moments
([behaviour](behaviour.md#10-today-standalone-app); the grouping is
`src/screens/today-moments.ts`, tested in `test/today-moments.test.ts`),
a habit's page ([behaviour](behaviour.md#12-a-habit-standalone-app);
its writes are `src/store/habit-actions.ts`, each tested in
`test/habit-actions.test.ts` with a check that the dataset is still a
backup), export and import. Its host
offers `createHabit`, so **Create the Task** makes the recurring task with
the stage's schedule and binds it at once. Texts that name the host are
replaced by the app's own (`src/host-texts.ts`; a test keeps keys and
placeholders equal to `content/i18n`). What it showed and
what has to change before it becomes a product:
[decision](decisions/standalone-app-spike.md). It is published as a PWA
on Cloudflare from `main`, with a preview per pull request ([PWA release](pwa-release.md)).

```sh
npm run build -w @questarc/app
```

writes `packages/app/dist/app/`: static files for any web server
(`index.html`, `app.js`, `app.css`, the web manifest, the icons and the
service worker `sw.js`, which keeps them and answers every request from
its cache; [PWA release](pwa-release.md)). It needs `http://localhost` or HTTPS; opened from a file it
has no service worker. It shows German for a German device language
(`navigator.language`) and English for any other; `?lang=de` sets it by
hand, as a host that embeds it with its own locale would (#39). The user
chooses the language and light or dark on the Data screen (#165,
[behaviour](behaviour.md#11-data-standalone-app)): `src/preferences.ts`
keeps both in `localStorage`, and `build.mjs` writes the theme's
variables a second time for `data-theme="light"` and `"dark"` on the
root, after the rule that follows the system.

```sh
npm run e2e -w @questarc/app
```

walks the built app at 360 × 720 and 1200 × 800 (`e2e/walk.mjs`, served
by `e2e/serve.mjs` on a free port): a journey from start over three
logical days (Today shows the task under its moment, "Growing here"),
offline after the first day, export and import; it measures the
contrast of a main button, a notice's button and an outlined button in
light and in dark (at least 4.5 : 1, `e2e/contrast.mjs`) and prints
the start time with the CPU slowed four times. Then `e2e/walk-day-start.mjs`
sets the day start to 04:00 on the Data screen and checks that a tick at
01:30 counts for the day before and that the stored configuration is
whole. `e2e/walk-preferences.mjs` (360 × 720 and 1200 × 800, in a
browser that says English and dark) chooses German and light on the
Data screen, restarts offline and gives both back to the device.
`e2e/walk-habit.mjs` (both sizes) leaves a task out and undoes it, opens
the habit's page, pauses and resumes, changes the schedule and leaves
out the next time, reading what the app stored after each step; it
writes `backup-habit-<width>.json` for the import below.
`e2e/walk-stop.mjs` (both sizes, #195) checks that the growing step has
no Stop on its page, ticks five mornings off, chooses **Replace the
Earlier Task**, its Undo and **Keep Both** after **Continue**, stops the
earlier habit on its page (with Undo), sees only the new step on Today
the next day, then ends the journey with **Stop the Task Too** (with
Undo) and finds Today empty the day after.
`e2e/walk-remove.mjs` (both sizes, #259) ends a journey and removes it on
the shelf: no record of the run stands, the moment, the task and its
repeat stay, Undo writes every record back as it was, and the home offers
no Undo for the end of a removed journey.
`e2e/walk-missed.mjs` (both sizes) leaves a habit open on Monday and
Tuesday and opens the app on Friday: Today shows it once, the habit's
page offers **Won't Do** for the two earlier ones (and Undo), and on a
day left out ahead the newest open task stands "from Friday" and,
ticked off, leaves no older one in its place (#196).
`e2e/walk-quick.mjs` (both sizes) walks the quick form (#89): an empty
answer, the five questions, typed with a tap and then the keys (the tap
on **Last step** right after **First step** changed must land, #198),
the steps with the kind hint, back to question 3 and forward again with
every answer kept, Keep, the start from the user's moment, the recurring task on the chosen
weekdays, the record `journey:own-…` and the first completion.
`e2e/walk-notices.mjs` (both sizes) opens the journey screen after a
week without ticks: the station's card first, under it one notice at a
time (hard week with **Got It**, weekly look back, "Try this", the
reminder question), its buttons under its text, and at 1200 px card and
notice one column wide, build and card centred (#199). At 360 px the
card area ends on the screen and the notice's first line stands above
its fade, or the piece is at its least and the area fades (#219); it
also runs at lower windows (`node e2e/walk-notices.mjs 360 640`) and where the page is wider than the scene (`700 500`).
`e2e/walk-focus.mjs` (360 × 720) types in the quick form's first answer
and first step, starts the next day while the field has the focus (the
hooks `dayChange` and `dataChanged` redraw the view) and checks that the
focus and the caret stay and the next keys land in the field; an emptied
number field stays empty (#193).
`e2e/walk-start-date.mjs` (360 × 720) picks a later day under **Pick a
date** and checks that the stored `run:` and first `stage:` record carry
that day (#182). `e2e/walk-own-texts.mjs` (both sizes) checks that
the app speaks for itself (#201): the welcome says QuestArc makes the
tasks, a fresh set-up offers no existing task and suggests an alarm, the
journey's menu has no Settings, the Data tab opens "How QuestArc
motivates you" and removes QuestArc's data "on this device", and after
the removal the kept task is offered at the next set-up. Last,
`e2e/pwa.mjs` checks the build as a PWA at the root, as
Cloudflare serves it: installable, every file
cached, offline, updated by a new build ([PWA release](pwa-release.md)).
Screenshots and the exported backups (`backup-360.json`,
`backup-daystart-360.json`, each with an `expect-….json`) go to
`packages/app/dist/walk/`; a build empties `dist/`, so the walk runs
again after it.

```sh
QUESTARC_SP_URL=http://localhost:8080/ npm run e2e:import -w @questarc/app
```

imports the backups (the walk's, the day start's and the habit page's)
into Super Productivity (`e2e/sp-import.mjs`; the
same image and variable as [in the real app](#in-the-real-app); without
the variable the live web app) and fails on a validation failure, a
repair or a dialog, then installs the plugin ZIP and compares the
journey, and saves Super Productivity's own export. After each import
`e2e/sp-roundtrip.mjs` takes that export into a fresh profile of the
app through its Data screen: the journey, the day start and Today are as
before, and a second export has every slice the app does not own equal
to Super Productivity's. It needs `npm run build` and the walk first.
On 2026-11-14 the cloud environment could reach neither the live web
app nor Docker, so the import and Super Productivity's export ran only
in CI (job `standalone-app`); the round trip's app side was tried
locally on the app's backups with slices and fields added.

The dataset carries Super Productivity's whole default configuration
(`src/store/sp-default-config.json`, the transcription Pensum uses, from
Super Productivity 19.3.1 at commit `590178d7`, MIT;
`src/store/global-config.ts`): Super Productivity takes a missing
`globalConfig` but repairs a partial one, so a day start other than
midnight needs all of it. Setting the day start fills the sections an
older or imported dataset lacks and overwrites nothing else. Once a
habit exists the app asks the browser to keep its data
(`navigator.storage.persist()`, `src/store/persist.ts`); a site that is
not installed can otherwise lose its IndexedDB. Where Playwright's own Chromium is not
installed, `QUESTARC_CHROMIUM` names the binary for both scripts (in the
cloud image
`/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell`).
Neither is part of `npm run check`.

## Plugin API types

The types come from the npm package `@super-productivity/plugin-api`
(versioned like the app since 20.0.0), pinned exactly as a dev dependency
of `packages/plugin`; Dependabot proposes updates. It is imported with
`import type` only and its global `PluginAPI` is declared through
`types` in `packages/plugin/tsconfig.json`, so nothing of it is bundled
and one build serves Super Productivity 19.3.0 and later
([decision](decisions/one-build-for-older-versions.md)). After an update
check the [Super Productivity facts](super-productivity-facts.md) §10.

## Engine and test vectors

The engine (`packages/engine/src`) has one job per file:

| File               | Job                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------- |
| `types/*.ts`       | Input (snapshot), journey and output (game view) types                                |
| `days.ts`          | Logical days, date arithmetic, ISO weeks                                              |
| `schedule.ts`      | Supported repeat schedules and their occurrences                                      |
| `choices.ts`       | Parsing the choice records                                                            |
| `binding.ts`       | A stage's repeat config and its instances                                             |
| `completions.ts`   | Which day a completion counts for, minutes tracked                                    |
| `timeline.ts`      | Due days, misses, runs, welcome backs                                                 |
| `conditions.ts`    | Stage conditions                                                                      |
| `run.ts`           | One journey run: stations, current stage, checkpoints, the build                      |
| `validate.ts`      | Structural check of journeys                                                          |
| `evaluate.ts`      | The whole game view                                                                   |
| `diff.ts`          | Events between two views                                                              |
| `actions.ts`       | The choice records each user action writes, for both hosts                            |
| `host-data.ts`     | The snapshot from Super Productivity's raw tasks and configs                          |
| `content-check.ts` | The journey checker                                                                   |
| `cli-gjs.ts`       | The gjs wrapper (`evaluate`, `evaluateHost`, `diff`, `action`, `guardWrite`, `batch`) |

Test vectors (`packages/engine/vectors/*.json`) hold every worked example
of the [game rules](game-rules.md) and the edge cases from the
[Super Productivity facts](super-productivity-facts.md). A vector names a
snapshot (`input`, or `before` and `after` for events; a `guard` vector
adds `writes` for `guardWrite`) and only the fields it checks (`expect`,
where `null` means the field is absent); journeys written as `"$test-daily"` come
from `vectors/journeys/`. `test/vectors.test.ts` runs them in Node,
`test/vectors-gjs.test.ts` through `dist/engine-cli.mjs` in gjs when
`QUESTARC_GJS` names a gjs command. `scripts/check.sh` installs Ubuntu's
`gjs` and sets it, in CI too; for the runtime Pensum uses (below), wrap
the `bwrap` command in a small script and set `QUESTARC_GJS` to it. A change
to a game rule changes its vector in the same commit.

`test/speed.test.ts` is the speed budget: `test/large-snapshot.ts`
generates a large `evaluateHost` input (about 50,000 archived tasks over
five years, one journey with two finished stages, a bound daily repeat
config with 1,800 days of history; deterministic, never checked in) and the
test fails when Node (300 ms) or gjs (1,000 ms, process start included)
is over budget or when the journey's numbers change. Set
`QUESTARC_SPEED_REPORT` to a file to get the times as Markdown rows; the CI
job `speed-aarch64` writes them to the job summary on an arm64 runner. The
job is not a required check.

## Look back

`scripts/look-back.mjs` is the owner's look back at the game rules'
numbers (#84). It reads a Super Productivity backup, runs the built
engine on it and prints, per run and stage: due days (done, gaps, still
open, paused), completions, welcome backs, best run, run-ending misses,
days from acceptance to met, how often the backfill window was used and
the weekly answers by ISO week (answered of asked). Ids, days and counts
only, never a title, a note or the user's reason. No network; nothing is
written.

```sh
npm run build -w @questarc/engine
```

```sh
node scripts/look-back.mjs backup.json
```

`--today YYYY-MM-DD` and `--tz <zone>` replace the current logical day
and the system time zone. The day start comes from the backup's
`globalConfig.misc`; records are decoded as Pensum does (`GZ1:`).

The engine shows these numbers only for today's state, and a finished
stage keeps none. The script does not copy a rule: it asks the engine
again, for each day of a stage, with the stage's checkpoint left out and
only the completions known by the end of that day. Settled day marks
(done, gap, paused) are collected from the engine's `lastDays`; the
days to met are the first day the engine says met. A run-ending miss is
a day on which the engine's current run ends (it is shorter than the new
done days explain, or the fallback is offered); it can be missed when a
completion follows on the same day and the run was already empty. The
backfill count reads the stage's completed instances: ticked off the day
after their day (in the window), the same day, or later than the window.
`test/look-back.test.ts` runs the script on a synthetic backup.

## Engine in gjs

`flatpak run` does not work in the cloud container (no session
services). Run gjs from the GNOME runtime's files with `bwrap` instead:

```sh
flatpak --user install -y flathub org.gnome.Platform//51
```

```sh
R=$(flatpak --user info --show-location org.gnome.Platform//51)/files
bwrap --ro-bind "$R" /usr --symlink usr/lib /lib --symlink usr/lib64 /lib64 --symlink usr/bin /bin --ro-bind "$R/etc" /etc --proc /proc --dev /dev --bind "$PWD" "$PWD" --chdir "$PWD" gjs -m packages/engine/dist/engine-cli.mjs < snapshot.json
```

The command line also answers `{ "texts": { "locale": "de_DE.UTF-8",
"ui": { "en": …, "de": … }, "journeys": [ … ] } }` with `{ "language",
"texts" }`: the texts of `content/i18n/` and the journeys in the
locale's language, English behind every missing key, so Pensum shows
the language of its own locale without a table of its own (#39).

On a normal desktop or the phone, `flatpak run --command=gjs
--filesystem=host org.gnome.Platform//51 -m …` does the same. Results:
[engine in gjs](decisions/engine-in-gjs.md).

## Cloud environment hosts

Needed beyond the package registries; tested 2026-11-05, the research
hosts again on 2026-11-14. "Refused by site" means the proxy lets the
request through and the site itself answers automated requests with
403; "blocked" means the proxy refuses the host.

| Host                                                                                                                                                                                                                                                    | For                                                                                                                                                                                                                                     | State                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `github.com`                                                                                                                                                                                                                                            | Git, Super Productivity source for the facts and API types                                                                                                                                                                              | allowed                                                         |
| `dl.flathub.org`                                                                                                                                                                                                                                        | GNOME runtime for the gjs check                                                                                                                                                                                                         | allowed                                                         |
| `www.ebi.ac.uk`, `eutils.ncbi.nlm.nih.gov`, `www.ncbi.nlm.nih.gov`, `pubmed.ncbi.nlm.nih.gov`, `pmc.ncbi.nlm.nih.gov`                                                                                                                                   | Research: Europe PMC REST API (search by DOI, abstracts, full-text XML of open articles), NCBI E-utilities (PubMed abstracts, PMC XML), PMC article pages for articles whose publisher forbids the XML; a generic client name is enough | allowed                                                         |
| `api.openalex.org`, `api.unpaywall.org`, `api.semanticscholar.org`                                                                                                                                                                                      | Research: where an open copy of a paper is; Unpaywall wants an `email` parameter                                                                                                                                                        | allowed                                                         |
| `journals.plos.org`, `www.frontiersin.org`, `trialsjournal.biomedcentral.com`, `www.who.int`                                                                                                                                                            | Research: open-access publishers and WHO pages (the WHO guideline documents are on `iris.who.int`, blocked)                                                                                                                             | allowed                                                         |
| `link.springer.com`, `www.nature.com`                                                                                                                                                                                                                   | Research: allowed, but article pages and PDFs redirect to `idp.springer.com` and `idp.nature.com`, which are blocked, so no article can be read                                                                                         | allowed, of no use                                              |
| `doi.org`, `api.crossref.org`                                                                                                                                                                                                                           | Research: DOI metadata from Crossref                                                                                                                                                                                                    | allowed                                                         |
| `refubium.fu-berlin.de`, `kops.uni-konstanz.de`, `www.selfdeterminationtheory.org`                                                                                                                                                                      | Research: open full texts in university and author repositories                                                                                                                                                                         | allowed                                                         |
| `www.europarl.europa.eu`                                                                                                                                                                                                                                | Research: status of EU legislation (Digital Fairness Act)                                                                                                                                                                               | allowed                                                         |
| `dl.acm.org`, `www.sciencedirect.com`, `informahealthcare.com`, `europepmc.org`, `academic.oup.com`, `www.pnas.org`, `journals.sagepub.com`, `onlinelibrary.wiley.com`, `psycnet.apa.org`                                                               | Research: reachable, but the sites refuse automated requests (403); use the Europe PMC API on `www.ebi.ac.uk`, Crossref and open copies instead                                                                                         | refused by site                                                 |
| `app.super-productivity.com`                                                                                                                                                                                                                            | Trying the plugin ZIP in the real app (current release, 19.3.1 on 2026-11-06) with throwaway data; needed again for `e2e:import` of the standalone app                                                                                  | allowed until 2026-11-13; **blocked on 2026-11-14** (proxy 403) |
| `raw.githubusercontent.com`                                                                                                                                                                                                                             | SPDX licence texts (`content/LICENSE` is SPDX's CC-BY-SA-4.0 text, license-list-data v3.27.0)                                                                                                                                           | allowed                                                         |
| `www.interruptions.net`, `hbr.org`                                                                                                                                                                                                                      | Research: author PDFs of interruption studies (index `literature.htm`), HBR article text                                                                                                                                                | allowed                                                         |
| `www.hbs.edu`                                                                                                                                                                                                                                           | Research: HBS working papers; reachable, but HBS answers automated requests with 403                                                                                                                                                    | refused by site                                                 |
| `creativecommons.org`, `papers.ssrn.com`, `www.ics.uci.edu`                                                                                                                                                                                             | Licence texts; research for First things first (tested 2026-11-06; `creativecommons.org` and `papers.ssrn.com` again on 2026-11-14)                                                                                                     | blocked                                                         |
| `registry-1.docker.io`, `auth.docker.io`, `production.cloudflare.docker.com`                                                                                                                                                                            | Super Productivity's Docker image for the pinned real-app test                                                                                                                                                                          | allowed                                                         |
| `test-app.super-productivity.com`                                                                                                                                                                                                                       | Super Productivity's test build; it ran 18.1.0 on 2026-11-06, older than the plugin needs                                                                                                                                               | allowed                                                         |
| `idp.springer.com`, `idp.nature.com`, `www.science.org`, `www.thelancet.com`, `bjsm.bmj.com`, `www.sleephealthjournal.org`, `clutejournals.com`, `osf.io`, `lirias.kuleuven.be`, `dspace.lboro.ac.uk`, `figshare.com`, `hdl.handle.net`, `iris.who.int` | Research for the journeys of 2026-11-13: publisher logins and the repositories that hold the open copies of the sources still marked abstract-only or unverified in [research](research.md)                                             | blocked                                                         |
