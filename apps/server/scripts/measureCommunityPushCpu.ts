import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { build } from 'esbuild';
import { generateVapidKeys } from '../src/push/generateVapidKeys.js';
import type { D1Database } from '../src/storage/d1/D1Database.js';
import { PushSubscriber } from '../test/support/PushSubscriber.js';
import { applyD1Migrations } from '../test/support/d1Migrations.js';
import { localMiniflare } from '../test/support/localMiniflare.js';
import {
  communityPushIsolate,
  CONNECTOR_SECRET,
  MEASURED_AT,
  type CommunityPushRecording,
  type CommunityPushRecordings,
} from './communityPushRecording.js';
import { databaseOf } from './workerRecording.js';

const PROCESSES = 6;
const AT_ONCE = 2;
const FRIENDS = 5;
const TITLES = 40;
const DEVICES = [
  'https://fcm.googleapis.com/fcm/send/a',
  'https://updates.push.services.mozilla.com/b',
];
const HOURS_AGO = (hours: number) =>
  `'${new Date(Date.parse(MEASURED_AT) - hours * 3_600_000).toISOString()}'`;

const range = (length: number) => Array.from({ length }, (_, index) => index);

function seed(): string[] {
  const token = createHash('sha256').update(CONNECTOR_SECRET).digest('hex');
  const friends = range(FRIENDS).map((index) => index + 10);
  return [
    `INSERT INTO user (id, name, created_at, handle) VALUES (1, 'Owner', 'x', 'owner'), ${friends.map((id) => `(${id}, 'Friend ${id}', 'x', 'friend-${id}')`).join(', ')}
      ON CONFLICT (id) DO UPDATE SET name = excluded.name, handle = excluded.handle`,
    `INSERT INTO user_setting (user_id, public_page) VALUES (1, 1), ${friends.map((id) => `(${id}, 1)`).join(', ')}
      ON CONFLICT (user_id) DO UPDATE SET public_page = 1`,
    `INSERT INTO api_token (user_id, name, secret_hash, scope, created_at) VALUES (1, 'connector', '${token}', 'connector', 'x')`,
    ...DEVICES.map((endpoint) => {
      const { p256dh, auth } = new PushSubscriber();
      return `INSERT INTO push_subscription (user_id, endpoint, p256dh, auth, created_at) VALUES (1, '${endpoint}', '${p256dh}', '${auth}', 'x')`;
    }),
    `INSERT INTO movie (id, title, cover) VALUES ${range(TITLES)
      .map(
        (index) =>
          `(${index + 1}, 'Movie ${index}', 'https://image.tmdb.org/t/p/original/${index}.jpg')`,
      )
      .join(', ')}`,
    `INSERT INTO movie_entry (user_id, movie_id, status) SELECT u.id, m.id, 'completed' FROM user u CROSS JOIN movie m`,
  ];
}

const comment = (author: number) =>
  `INSERT INTO comment (owner_id, collection, item_id, author_id, body, created_at) VALUES (1, 'movie', 1, ${author}, 'What a film', ${HOURS_AGO(1)})`;

const activity = `INSERT INTO activity (user_id, kind, collection, item_id, day, updated_at)
  SELECT user_id, 'finished', 'movie', movie_id, '2026-12-21', ${HOURS_AGO(2)} FROM movie_entry WHERE user_id <> 1`;

async function record(): Promise<CommunityPushRecordings> {
  const vapid = { ...(await generateVapidKeys()), subject: 'mailto:ops@example.com' };
  const miniflare = localMiniflare({ d1: 'metrack-community-cpu', r2: true });
  const realFetch = globalThis.fetch;
  try {
    const raw = (await miniflare.getD1Database('DB')) as unknown as D1Database;
    await applyD1Migrations(raw);
    const run = (sql: string) => raw.prepare(sql).run();
    for (const sql of seed()) await run(sql);
    const calls: CommunityPushRecording[] = [];
    for (const [name, prepare] of [
      ['nothing to tell', []],
      ['one comment', [comment(10)]],
      ['100 comments and reactions', range(100).map((index) => comment(10 + (index % FRIENDS)))],
      [
        'activity of one friend',
        [
          `INSERT INTO follow (follower_id, followee_id, created_at) VALUES (1, 10, ${HOURS_AGO(24)})`,
          activity,
        ],
      ],
      [
        `${FRIENDS * TITLES} rows of ${FRIENDS} friends`,
        [
          'DELETE FROM follow',
          'UPDATE user_setting SET community_notified_at = NULL',
          ...range(FRIENDS).map(
            (index) =>
              `INSERT INTO follow (follower_id, followee_id, created_at) VALUES (1, ${index + 10}, ${HOURS_AGO(24)})`,
          ),
        ],
      ],
    ] as const) {
      for (const sql of prepare) await run(sql);
      const answers: string[] = [];
      let pushes = 0;
      const db = databaseOf(async (statement) => {
        const result = await statement();
        answers.push(JSON.stringify(result));
        return result;
      }, raw);
      globalThis.fetch = (async () => {
        pushes += 1;
        return new Response(null, { status: 201 });
      }) as typeof fetch;
      await communityPushIsolate(db, vapid)();
      globalThis.fetch = realFetch;
      calls.push({ name, answers, pushes });
    }
    return { vapid, calls };
  } finally {
    globalThis.fetch = realFetch;
    await miniflare.dispose();
  }
}

const run = promisify(execFile);

const median = (values: number[]): number =>
  values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

async function main(): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), 'metrack-community-cpu-'));
  try {
    const recordings = await record();
    const path = join(folder, 'recordings.json');
    writeFileSync(path, JSON.stringify(recordings));
    const replay = join(folder, 'replay.mjs');
    await build({
      entryPoints: [fileURLToPath(new URL('replayCommunityPushCpu.ts', import.meta.url))],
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
      `${'CPU ms per call, 2 devices'.padEnd(30)} D1  pushes   cold thread/process   warm thread/process`,
    );
    for (const [position, { name, answers, pushes }] of recordings.calls.entries()) {
      const runs: number[][] = [];
      while (runs.length < PROCESSES) {
        const batch = Array.from({ length: AT_ONCE }, () =>
          run(process.execPath, [replay, path, String(position)]),
        );
        for (const { stdout } of await Promise.all(batch)) runs.push(JSON.parse(stdout));
      }
      const [coldThread, coldProcess, warmThread, warmProcess] = range(4).map((column) =>
        median(runs.map((values) => values[column] ?? 0)).toFixed(1),
      );
      console.log(
        name.padEnd(30),
        String(answers.length).padStart(2),
        String(pushes).padStart(7),
        `${coldThread} / ${coldProcess}`.padStart(21),
        `${warmThread} / ${warmProcess}`.padStart(21),
      );
    }
  } finally {
    rmSync(folder, { recursive: true });
  }
}

await main();
