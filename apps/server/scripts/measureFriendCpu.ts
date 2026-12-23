import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import type { D1Database } from '../src/storage/d1/D1Database.js';
import { build } from 'esbuild';
import { localMiniflare } from '../test/support/localMiniflare.js';
import { friendProgressSeed } from './friendProgressSeed.js';
import { databaseOf, isolateOf, SECRET, type Recording } from './workerRecording.js';

const VIEWER = 2;
const PROCESSES = 10;
const AT_ONCE = 2;

async function record(): Promise<Recording[]> {
  const miniflare = localMiniflare({ d1: 'metrack-cpu', r2: true });
  try {
    const raw = (await miniflare.getD1Database('DB')) as unknown as D1Database;
    const folder = new URL('../d1/migrations/', import.meta.url);
    const schema = readdirSync(folder)
      .filter((file) => file.endsWith('.sql'))
      .sort()
      .flatMap((file) => readFileSync(new URL(file, folder), 'utf8').split(/;\s*\n/))
      .filter((sql) => sql.trim().length > 0);
    await raw.batch(schema.map((sql) => raw.prepare(sql)));
    const id = createHash('sha256').update(SECRET).digest('hex');
    await raw.batch([
      raw.prepare(`INSERT INTO user (id, name, created_at) VALUES (${VIEWER}, 'Viewer', 'now')`),
      raw.prepare("INSERT INTO movie (id, title) VALUES (1001, 'Movie')"),
      raw.prepare(
        `INSERT INTO session VALUES ('${id}', ${VIEWER}, '2026-01-01T00:00:00.000Z', '2099-01-01T00:00:00.000Z')`,
      ),
    ]);
    const { statements, probes } = friendProgressSeed(VIEWER);
    for (let i = 0; i < statements.length; i += 200) {
      await raw.batch(
        statements.slice(i, i + 200).map(({ sql, params }) => raw.prepare(sql).bind(...params)),
      );
    }
    const recordings: Recording[] = [];
    for (const { name, path } of [
      { name: 'feed, no activity (baseline)', path: '/api/community/feed' },
      { name: 'entry of a series (baseline)', path: '/api/community/users/friend-201/series/5501' },
      ...probes,
    ]) {
      const answers: string[] = [];
      const db = databaseOf(async (run) => {
        const result = await run();
        answers.push(JSON.stringify(result));
        return result;
      }, raw);
      await isolateOf(db)(path);
      recordings.push({ name, path, answers });
    }
    return recordings;
  } finally {
    await miniflare.dispose();
  }
}

const run = promisify(execFile);

const median = (values: number[]): number =>
  values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

async function main(): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), 'metrack-cpu-'));
  try {
    const recordings = await record();
    const path = join(folder, 'recordings.json');
    writeFileSync(path, JSON.stringify(recordings));
    const replay = join(folder, 'replay.mjs');
    await build({
      entryPoints: [fileURLToPath(new URL('replayWorkerCpu.ts', import.meta.url))],
      outfile: replay,
      bundle: true,
      platform: 'node',
      format: 'esm',
      logLevel: 'error',
      banner: {
        js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
      },
    });
    console.log(
      'CPU ms per request'.padEnd(34),
      'first (median, max)   warm (median)   D1 answer KB',
    );
    for (const [position, { name, answers }] of recordings.entries()) {
      const runs: [number, number, number][] = [];
      while (runs.length < PROCESSES) {
        const batch = Array.from({ length: AT_ONCE }, () =>
          run(process.execPath, [replay, path, String(position)]),
        );
        for (const { stdout } of await Promise.all(batch)) runs.push(JSON.parse(stdout));
      }
      const first = runs.map(([, ms]) => ms);
      console.log(
        name.padEnd(34),
        `${median(first).toFixed(1)}, ${Math.max(...first).toFixed(1)}`.padStart(19),
        median(runs.map(([, , ms]) => ms))
          .toFixed(2)
          .padStart(15),
        (answers.join('').length / 1024).toFixed(0).padStart(14),
      );
    }
  } finally {
    rmSync(folder, { recursive: true });
  }
}

await main();
