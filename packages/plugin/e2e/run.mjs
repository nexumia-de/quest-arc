// Runs the real-app walks (docs/development.md, in the real app): each
// walk at its sizes, the sizes of one walk at the same time (every run
// has its own browser profile, so they share nothing), the walks one
// after another. Without arguments all walks, as `npm run e2e` does;
// with names only those, as CI does with one job per walk
// (.github/workflows/ci.yml; test/real-app-walks.test.mjs keeps its list
// the same as WALKS). `--list` prints the names of the walks.
//
//   node e2e/run.mjs [--list | walk ...]
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

const PHONE = [360, 720];
const DESKTOP = [1200, 800];
const WALKS = {
  'real-app': [PHONE, DESKTOP],
  'real-app-build': [PHONE, DESKTOP],
  'real-app-return': [PHONE, DESKTOP],
  'real-app-graduation': [PHONE, DESKTOP],
  'real-app-moments': [PHONE, DESKTOP],
  'real-app-reminder': [PHONE, DESKTOP],
  // The side panel exists at desktop size only.
  'real-app-panel': [DESKTOP],
  'real-app-quick': [PHONE, DESKTOP],
  'real-app-next-day': [PHONE, DESKTOP],
};

const names = process.argv.slice(2);
if (names.includes('--list')) {
  console.log(Object.keys(WALKS).join('\n'));
  process.exit(0);
}
const unknown = names.filter((name) => !Object.hasOwn(WALKS, name));
if (unknown.length > 0) {
  console.error(`Unknown walk: ${unknown.join(', ')}. Known: ${Object.keys(WALKS).join(', ')}`);
  process.exit(2);
}

/**
 * One script at one size. Its lines are printed as they come, each with
 * the size in front, so two sizes stay apart and a walk that hangs until
 * the job's timeout still shows how far it got.
 */
const run = (name, [width, height]) =>
  new Promise((done) => {
    const size = `${width} × ${height}`;
    const child = spawn(process.execPath, [`e2e/${name}.mjs`, String(width), String(height)]);
    const print = (stream) =>
      createInterface({ input: stream }).on('line', (line) => console.log(`[${size}] ${line}`));
    print(child.stdout);
    print(child.stderr);
    child.on('close', (code, signal) => {
      const result = code === 0 ? 'passed' : `failed (${signal ?? `exit ${code}`})`;
      console.log(`--- ${name} ${size}: ${result}`);
      done(code === 0);
    });
  });

let failed = false;
for (const name of names.length > 0 ? names : Object.keys(WALKS)) {
  const results = await Promise.all(WALKS[name].map((size) => run(name, size)));
  if (results.includes(false)) failed = true;
}
process.exit(failed ? 1 : 0);
