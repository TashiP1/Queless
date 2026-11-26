import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const mobile = new URL('../mobile/', import.meta.url);
const server = new URL('../server/', import.meta.url);
const require = createRequire(new URL('package.json', mobile));
const expo = require.resolve('expo/bin/cli');

const api = spawn(process.execPath, ['--env-file-if-exists=.env', 'src/index.js'], {
  cwd: fileURLToPath(server),
  stdio: ['ignore', 'inherit', 'inherit'],
});
const metro = spawn(process.execPath, [expo, 'start', '--go', ...process.argv.slice(2)], {
  cwd: fileURLToPath(mobile),
  stdio: 'inherit',
});

let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of [api, metro]) {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
}

for (const [child, name] of [[api, 'Express API'], [metro, 'Expo']]) {
  child.on('error', error => {
    console.error(`${name} could not start: ${error.message}`);
    stop(1);
  });
  child.on('exit', (code, signal) => {
    if (signal === 'SIGINT' || signal === 'SIGTERM') return stop(0);
    if (child === api && !stopping) console.error('The QueueLess API stopped.');
    stop(code ?? 1);
  });
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
