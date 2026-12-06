// Runs the real-app walks (docs/development.md, in the real app): each
// walk at its sizes, the sizes of one walk at the same time (every run
// has its own browser profile, so they share nothing), the walks one
// after another. Without arguments all walks, as `npm run e2e` does;
// with names only those, as CI does with one job per walk
// (.github/workflows/ci.yml, keep its list the same as WALKS).
//
//   node e2e/run.mjs [walk ...]
import { spawn } from 'node:child_process';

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
};

const names = process.argv.slice(2);
const unknown = names.filter((name) => !(name in WALKS));
if (unknown.length > 0) {
  console.error(`Unknown walk: ${unknown.join(', ')}. Known: ${Object.keys(WALKS).join(', ')}`);
  process.exit(2);
}

/** One script at one size; its output is printed when it ends, so two sizes do not mix. */
const run = (name, [width, height]) =>
  new Promise((done) => {
    const child = spawn(process.execPath, [`e2e/${name}.mjs`, String(width), String(height)]);
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('close', (code) => {
      console.log(`--- ${name} ${width} × ${height}: ${code === 0 ? 'passed' : 'failed'}`);
      process.stdout.write(output);
      done(code === 0);
    });
  });

let failed = false;
for (const name of names.length > 0 ? names : Object.keys(WALKS)) {
  const results = await Promise.all(WALKS[name].map((size) => run(name, size)));
  if (results.includes(false)) failed = true;
}
process.exit(failed ? 1 : 0);
