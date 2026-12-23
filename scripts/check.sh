#!/usr/bin/env bash
# The format, lint, type, test and build steps of CI in one command: run
# it before every push. The job check of .github/workflows/ci.yml calls
# it, so both run the same.
#
# Usage: scripts/check.sh [engine|ui|plugin|app [VITEST-ARGUMENT...]]
#
#   (none)    npm ci, then npm run check, the engine's vectors in gjs too
#   a package only that package's tests, for a narrow run while working:
#             scripts/check.sh engine test/vectors.test.ts
#
# Installs Ubuntu's gjs when it is missing; QUESTARC_GJS names another
# gjs command (docs/development.md, engine in gjs). Not covered: the
# walks in a browser and in Super Productivity (jobs real-app and
# standalone-app), which need Docker.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

case ${1:-} in
  '' | engine | ui | plugin | app) ;;
  *)
    echo "usage: check.sh [engine|ui|plugin|app [VITEST-ARGUMENT...]]" >&2
    exit 2
    ;;
esac

export QUESTARC_GJS=${QUESTARC_GJS:-gjs}
if ! command -v "$QUESTARC_GJS" >/dev/null; then
  if [[ $QUESTARC_GJS != gjs ]] || ! command -v apt-get >/dev/null; then
    echo "check: no command $QUESTARC_GJS; install gjs or name one in QUESTARC_GJS" >&2
    exit 1
  fi
  sudo=()
  [[ $EUID -eq 0 ]] || sudo=(sudo)
  apt=("${sudo[@]}" env DEBIAN_FRONTEND=noninteractive apt-get
    -o DPkg::Lock::Timeout=120 -o Acquire::Retries=5)
  "${apt[@]}" update -q
  "${apt[@]}" install -y -q --no-install-recommends gjs
fi

npm ci
if [[ $# -eq 0 ]]; then
  npm run check
else
  npm test -w "@questarc/$1" -- "${@:2}"
fi
echo "check: passed."
