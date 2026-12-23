@../phosh-toolkit/agents/core.md

# QuestArc

Habits as journeys: a habit grows in small stages, and every journey
builds one thing that grows with it. One pure game engine, three hosts: a
plugin for [Super Productivity](https://super-productivity.com), a
game page in [Pensum](https://github.com/nexumia-de/pensum), the native
Phosh app on the same data, and a standalone web app (`packages/app`,
[decision](docs/decisions/standalone-app.md)). Plugin and app share
their screens and adapter core in `packages/ui`. Knowledge of this
repository: [docs/index.md](docs/index.md).

QuestArc is an engine, a Super Productivity plugin and a web app, not a
GTK app (decision D6 in [docs/architecture.md](docs/architecture.md)). The UI
rules for 360 px, touch targets and accessibility are in
[docs/behaviour.md](docs/behaviour.md).

## Work only from the documents

- QuestArc 3.0 is built from scratch from `docs/`; the 2.x code in git
  history is not a source (decision D8).
- Before a change, read the documents it touches:
  [game rules](docs/game-rules.md), [design rules](docs/psychology.md),
  [data model](docs/data-model.md), [story format](docs/story-format.md),
  [behaviour](docs/behaviour.md), [journey design](docs/journey-design.md),
  [Super Productivity facts](docs/super-productivity-facts.md).
- A change to a rule changes the document, its test vectors and the code
  in the same pull request. Never let code and documents disagree.
- A new journey is one file in `content/journeys/`, written along
  [Writing a journey](docs/authoring-journeys.md) and clean in
  `npm run journeys`.

## Architecture rules

- **Derive, don't count.** Progress, runs and the build are
  computed by the engine from task data every time. Only choice records
  are stored ([data model](docs/data-model.md)), one plugin-data key
  each.
- **The engine is pure** (`packages/engine`): no clock, no machine time
  zone, no randomness, no logging, no host API; ESLint enforces it. Every
  rule has a test vector in `packages/engine/vectors/` that must pass in
  Node and in gjs.
- **The user's tasks stay the user's.** Never write into task titles or
  notes, never rename projects, never reopen or delete tasks, never end a
  repeat config on your own (only the standalone app ends one, when the
  user asks, design rule 24). Change a task only when the user asks for
  exactly that.
- **No telemetry, no third-party services, no network requests** from the
  plugin.
- Super Productivity facts come from its source at a recorded commit; the
  plugin API types are the npm package `@super-productivity/plugin-api`
  (MIT, pinned exactly, dev dependency of `packages/plugin`; Dependabot
  updates it). Types only: nothing of it may end up in the build.
- Logs name ids and counts, never task titles, notes or the user's own
  reason.

## Design rules

The 28 [design rules](docs/psychology.md) are binding, among them: the
anchor is the user's, in their words; what runs by itself is not tracked; one calm
look without points, levels or opponents; what grows follows fixed
rules and is never announced before it is earned; no random rewards, login bonuses or rankings; a missed day is a
neutral gap, never red, never blamed; autonomy-supportive texts; no
generic motivational quotes; no promised number of days.

## Before committing

1. `scripts/check.sh` (format, lint, typecheck, tests with the vectors in
   gjs, build; what CI's job `check` runs) passes.
2. Screens checked at 360 × 720 and at a desktop size when the UI
   changed.

## Releases

A tag `v<version>` runs the release workflow (plugin ZIP, engine
archive and checksums on a GitHub release); the tag's version wins over
`packages/plugin/src/manifest.json`. Only the firm tags releases: first
merge the pull request that sets the version there and adds its
`CHANGELOG.md` section, then tag that merge commit. Any session may start
the workflow by hand with an existing release's tag to attach missing
files ([development](docs/development.md#ci-and-releases)).
