---
type: Reference
title: Dependencies
description: Every dependency of QuestArc with version, licence and whether it ships in the plugin or the engine.
tags: [dependencies, licences]
generated: { by: claude-code/2.1.318, at: 2026-11-05 }
---

# Dependencies

Versions are pinned exactly in `package.json`; the lockfile pins the
rest. Licences read from each package's `package.json` in
`node_modules`.

## Shipped

QuestArc itself is AGPL-3.0-or-later ([LICENSE](../LICENSE)). Nothing
third-party is bundled into the plugin or the engine (the plugin API types
are imported with `import type` only); all dependencies
below are MIT, Apache-2.0, BlueOak-1.0.0 or BSL-1.0 and compatible with it.

## Development only

| Package                          | Version | Licence    | Use                                                                                                                                                    |
| -------------------------------- | ------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `esbuild`                        | 0.28.2  | MIT        | Bundling engine and plugin                                                                                                                             |
| `fflate`                         | 0.8.4   | MIT        | Packing the plugin ZIP                                                                                                                                 |
| `typescript`                     | 6.0.3   | Apache-2.0 | Type checking                                                                                                                                          |
| `vitest`                         | 5.1.2   | MIT        | Tests                                                                                                                                                  |
| `ajv`                            | 8.20.0  | MIT        | Journey schema check in tests                                                                                                                          |
| `eslint`                         | 10.17.0 | MIT        | Lint                                                                                                                                                   |
| `@eslint/js`                     | 10.0.1  | MIT        | Lint rules                                                                                                                                             |
| `typescript-eslint`              | 8.76.0  | MIT        | Lint for TypeScript                                                                                                                                    |
| `globals`                        | 17.15.0 | MIT        | Lint globals                                                                                                                                           |
| `prettier`                       | 3.10.3  | MIT        | Formatting                                                                                                                                             |
| `@types/node`                    | 22.20.8 | MIT        | Types for tests and scripts                                                                                                                            |
| `playwright`                     | 1.66.0  | Apache-2.0 | Screenshots, real-app test, the standalone app's walk and PWA check, rendering its PNG icons (`npm run icons`, committed)                              |
| `clipper2-ts`                    | 3.0.0   | BSL-1.0    | Outlines, cut-outs and measuring in `scripts/draw-ladders.mjs` ([decision](decisions/ladder-geometry.md)); read from its LICENSE file; no dependencies |
| `@super-productivity/plugin-api` | 20.3.2  | MIT        | Plugin API types (`import type` only, nothing bundled; the package ships no LICENSE file, its `package.json` and README say MIT, (c) Johannes Millan)  |

The real-app test (CI job `real-app`) runs Super Productivity's Docker
image `johannesjo/super-productivity` v19.3.1, pinned by digest in
`packages/plugin/e2e/Dockerfile` (MIT, Johannes Millan); it is only
started in CI and never shipped.

TypeScript stays on 6.0 because typescript-eslint 8 supports TypeScript
below 6.1; TypeScript 7 is the new native compiler. Dependabot ignores
major updates of `typescript` and of `@types/node` (which follows the
Node version in `.nvmrc`); lift the TypeScript rule when typescript-eslint
supports TypeScript 7.

## Deploy only

`tools/wrangler/` pins the Cloudflare CLI the CI job `deploy` installs
with its own lockfile ([PWA release](pwa-release.md)); it is not a
workspace and nothing of it ships.

| Package    | Version | Licence           | Use                                                                                                                                                                                                                                                                    |
| ---------- | ------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `wrangler` | 4.173.1 | MIT OR Apache-2.0 | Uploading the standalone app to Cloudflare Workers static assets and its previews. The package ships no licence file; its `package.json` says `MIT OR Apache-2.0`, and the workers-sdk repository has `LICENSE-MIT` and `LICENSE-APACHE` at the tag `wrangler@4.171.0` |

Its lockfile holds 136 packages: MIT, Apache-2.0, ISC, 0BSD, BSD-2-Clause,
BSD-3-Clause, CC0-1.0 and,
for `sharp`'s prebuilt libvips binaries (pulled in by miniflare),
LGPL-3.0-or-later. All are tools run in CI only, never distributed with
QuestArc, and compatible with its AGPL-3.0-or-later.

## Overrides

None. Until #238 `package.json` held `minimatch` at one version, because
ESLint and typescript-eslint pulled in one with an advisory
(GHSA-g3hv-75wg-m249). Both now ask for 11 themselves, and the override
only kept its fixes out. When `npm audit` reports a package that others
pull in, first try `npm update <package>`; an override is for a fix their
ranges do not allow, and goes once they do. `npm audit` was clean on
2026-12-22, in the root and in `tools/wrangler`.

## Runtime

Node 22.23.4 (`.nvmrc`) for development and CI. GitHub Actions:
`actions/checkout` v7.0.1, `actions/setup-node` v7.2.0,
`actions/upload-artifact` v7.0.2, `softprops/action-gh-release` v3.0.6,
`actions/download-artifact` v8.0.2 and `actions/github-script` v9.0.0
(MIT, read from their licence files) and `cloudflare/wrangler-action`
v4.1.3 (MIT OR Apache-2.0, its `LICENSE-MIT` and `LICENSE-APACHE`) for
the standalone app's [PWA release](pwa-release.md), each pinned to its
commit SHA, in the workflows and in the composite action
`.github/actions/real-app-walk` (Dependabot scans both folders).
Dependabot also updates the Docker image of the real-app test and
`tools/wrangler`.
