import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createD1Repositories } from '../server/src/storage/d1/createD1Repositories.js';
import type { D1Database } from '../server/src/storage/d1/D1Database.js';
import { AsyncUserScope } from '../server/src/users/AsyncUserScope.js';
import { seedLibrary } from './seedLibrary.js';

const serverDir = resolve(import.meta.dirname, '../server');
const webDir = resolve(import.meta.dirname, '../web/dist');
if (!existsSync(join(webDir, 'index.html'))) {
  throw new Error('Run npm run build before running the browser tests');
}

const dataDir = await mkdtemp(join(tmpdir(), 'metrack-e2e-worker-'));
const configPath = join(dataDir, 'wrangler.json');
const wranglerCli = fileURLToPath(import.meta.resolve('wrangler'));
const localEnv = {
  CLOUDFLARE_CF_FETCH_ENABLED: 'false',
  WRANGLER_HIDE_BANNER: 'true',
  WRANGLER_SEND_METRICS: 'false',
  WRANGLER_CACHE_DIR: join(dataDir, 'cache'),
  WRANGLER_REGISTRY_PATH: join(dataDir, 'registry'),
  XDG_CONFIG_HOME: join(dataDir, 'config'),
  TMPDIR: dataDir,
};

function wrangler(args: string[], ipc = false): ChildProcess {
  return spawn(process.execPath, [wranglerCli, ...args, '--config', configPath], {
    cwd: serverDir,
    env: { PATH: process.env.PATH, CI: 'true', ...localEnv },
    stdio: ipc ? ['ignore', 'inherit', 'inherit', 'ipc'] : ['ignore', 'pipe', 'inherit'],
  });
}

let child: ChildProcess | undefined;
let stopping = false;
const stop = () => {
  if (stopping) return;
  stopping = true;
  child?.kill('SIGTERM');
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
try {
  Object.assign(process.env, localEnv);
  const { experimental_readRawConfig, getPlatformProxy } = await import('wrangler');
  const { main, assets, d1_databases, ...config } = experimental_readRawConfig({
    config: join(serverDir, 'wrangler.jsonc'),
  }).rawConfig;
  if (!main || !assets?.directory || !d1_databases?.length) {
    throw new Error('Expected a Worker entry point, assets and D1 bindings');
  }

  const fromTemp = (path: string) => relative(dataDir, resolve(serverDir, path));
  await writeFile(
    configPath,
    JSON.stringify({
      ...config,
      env: undefined,
      main: fromTemp(main),
      assets: { ...assets, directory: fromTemp(assets.directory) },
      d1_databases: d1_databases.map((db) => ({
        ...db,
        migrations_dir: fromTemp(db.migrations_dir ?? 'migrations'),
      })),
    }),
  );
  await writeFile(
    join(dataDir, '.dev.vars'),
    'DEV_LOGIN=true\nMETRACK_FAKE_PROVIDERS=true\nGOOGLE_CLIENT_ID=e2e\nGOOGLE_CLIENT_SECRET=e2e\n',
  );

  if (!stopping) {
    child = wrangler(['d1', 'migrations', 'apply', 'DB', '--local', '--persist-to', dataDir]);
    let output = '';
    child.stdout?.setEncoding('utf8').on('data', (chunk: string) => {
      output += chunk;
    });
    const [code] = await once(child, 'close');
    if (code !== 0 && !stopping) {
      console.error(output);
      throw new Error(`Local D1 migrations failed with status ${code}`);
    }
    child = undefined;
  }

  if (!stopping) {
    const platform = await getPlatformProxy<{ DB: D1Database }>({
      configPath,
      remoteBindings: false,
      persist: { path: join(dataDir, 'v3') },
    });
    try {
      const scope = new AsyncUserScope();
      await seedLibrary(createD1Repositories(platform.env.DB, scope), scope, [
        'worker-desktop',
        'worker-mobile',
      ]);
    } finally {
      await platform.dispose();
    }
  }

  if (!stopping) {
    child = wrangler(
      [
        'dev',
        '--local',
        '--persist-to',
        dataDir,
        '--ip',
        '127.0.0.1',
        '--port',
        '0',
        '--log-level',
        'error',
      ],
      true,
    );
    child.on('message', (message) => {
      if (typeof message !== 'string') return;
      const ready = JSON.parse(message) as { event?: string; port?: number };
      if (ready.event === 'DEV_SERVER_READY' && ready.port) {
        console.log(`Worker ready at http://127.0.0.1:${ready.port}`);
      }
    });
    const [code] = await once(child, 'exit');
    process.exitCode = stopping ? 0 : (code ?? 1);
  }
} finally {
  await rm(dataDir, { recursive: true, force: true });
  process.off('SIGTERM', stop);
  process.off('SIGINT', stop);
}
