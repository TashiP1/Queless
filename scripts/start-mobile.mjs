import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createConnection } from 'node:net';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const frontend = new URL('../frontend/', import.meta.url);
const backend = new URL('../backend/', import.meta.url);
const require = createRequire(new URL('package.json', frontend));
const expo = require.resolve('expo/bin/cli');
const expoArgs = process.argv.slice(2);
const web = expoArgs.includes('--web');
const apiEnv = { ...process.env };
const expoEnv = { ...process.env };
const backendEnvFile = new URL('.env', backend);
const settings = existsSync(backendEnvFile) ? parseEnv(readFileSync(backendEnvFile, 'utf8')) : {};
const apiPort = Number(apiEnv.PORT ?? settings.PORT ?? '3001');
const apiHost = apiEnv.HOST ?? settings.HOST ?? '0.0.0.0';
const portOption = expoArgs.findLastIndex(arg => arg === '--port' || arg.startsWith('--port='));
const expoPort = Number(portOption < 0 ? 8081 : expoArgs[portOption].split('=')[1] ?? expoArgs[portOption + 1]);
const origins = (apiEnv.CORS_ORIGINS ?? settings.CORS_ORIGINS ?? '').split(',').map(origin => origin.trim()).filter(Boolean);
apiEnv.CORS_ORIGINS = [...new Set([...origins, `http://localhost:${expoPort}`, `http://127.0.0.1:${expoPort}`])].join(',');

if (web) {
  expoEnv.EXPO_PUBLIC_API_URL ??= `http://localhost:${apiPort}/api`;
}

function portInUse(port, host) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) return Promise.resolve(false);
  return new Promise(resolve => {
    const socket = createConnection({ port, host });
    const finish = inUse => {
      socket.destroy();
      resolve(inUse);
    };
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
    socket.setTimeout(700, () => finish(false));
  });
}

const apiProbeHost = ['0.0.0.0', '::', ''].includes(apiHost) ? 'localhost' : apiHost;
const [apiBusy, expoBusy] = await Promise.all([portInUse(apiPort, apiProbeHost), portInUse(expoPort, 'localhost')]);
const occupied = [];
if (apiBusy) occupied.push(`API port ${apiPort}`);
if (expoBusy) occupied.push(`Expo port ${expoPort}`);
if (occupied.length) {
  console.error(`Already in use: ${occupied.join(' and ')}. Stop the existing process and try again.`);
  process.exit(1);
}

const api = spawn(process.execPath, ['--env-file-if-exists=.env', 'src/index.js'], {
  cwd: fileURLToPath(backend),
  env: apiEnv,
  stdio: ['ignore', 'inherit', 'inherit'],
});
const metro = spawn(process.execPath, [expo, 'start', ...(web ? [] : ['--go']), ...expoArgs], {
  cwd: fileURLToPath(frontend),
  env: expoEnv,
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
    if (stopping) return;
    if (signal === 'SIGINT' || signal === 'SIGTERM' || (process.platform === 'win32' && (code >>> 0) === 0xC000013A)) {
      return stop(0);
    }
    console.error(`${name} exited (${signal ?? `code ${code}`}).`);
    stop(code ?? 1);
  });
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
