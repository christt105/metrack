import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { HOME_HOST, HOME_PORT } from './fixtures.js';
import { MigrationRunner } from '../server/src/storage/MigrationRunner.js';
import { migrations } from '../server/src/storage/migrations/index.js';
import { createSqliteRepositories } from '../server/src/storage/sqlite/createSqliteRepositories.js';
import { openDatabase } from '../server/src/storage/sqlite/openDatabase.js';
import { AsyncUserScope } from '../server/src/users/AsyncUserScope.js';
import { seedLibrary } from './seedLibrary.js';

const serverDir = resolve(import.meta.dirname, '../server');
const entry = join(serverDir, 'dist/main.js');
const webDir = resolve(import.meta.dirname, '../web/dist');
if (!existsSync(entry) || !existsSync(join(webDir, 'index.html'))) {
  throw new Error('Run npm run build before running the browser tests');
}

const dataDir = await mkdtemp(join(tmpdir(), 'metrack-e2e-'));
try {
  const db = openDatabase(join(dataDir, 'metrack.db'));
  try {
    new MigrationRunner(db, migrations).run();
    const scope = new AsyncUserScope();
    await seedLibrary(createSqliteRepositories(db, scope), scope, ['desktop', 'mobile']);
  } finally {
    db.close();
  }
  const server = spawn(process.execPath, [entry], {
    cwd: serverDir,
    env: {
      NODE_ENV: 'test',
      HOST: HOME_HOST,
      PORT: HOME_PORT,
      DATA_DIR: dataDir,
      WEB_DIR: webDir,
      DEV_LOGIN: 'true',
      METRACK_FAKE_PROVIDERS: 'true',
      BACKUP_ENABLED: 'false',
    },
    stdio: 'inherit',
  });
  const stop = () => server.kill('SIGTERM');
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
  try {
    const [code] = (await once(server, 'exit')) as [number | null];
    process.exitCode = code ?? 1;
  } finally {
    process.off('SIGTERM', stop);
    process.off('SIGINT', stop);
  }
} finally {
  await rm(dataDir, { recursive: true, force: true });
}
