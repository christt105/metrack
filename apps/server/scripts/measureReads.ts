import { COLLECTION_OF_MEDIA_TYPE, communityDay } from '@metrack/domain';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import type { D1Database } from '../src/storage/d1/D1Database.js';
import type { D1PreparedStatement } from '../src/storage/d1/D1PreparedStatement.js';
import type { D1Result } from '../src/storage/d1/D1Result.js';
import { createWorkerApp } from '../src/worker/createWorkerApp.js';
import type { WorkerEnv } from '../src/worker/WorkerEnv.js';
import { friendProgressSeed } from './friendProgressSeed.js';
import { localMiniflare } from '../test/support/localMiniflare.js';

const FREE_READS_PER_DAY = 5_000_000;
const FREE_WRITES_PER_DAY = 100_000;
const USER_ID = 2;
const SECRET = 'mt_measure-reads-secret';

/** Visits per day for each route name; override with METRACK_PROFILE='{"home":100}'. */
const DEFAULT_PROFILE: Record<string, number> = {
  'public home': 60,
  'public stats': 15,
  'public collage': 5,
  'public about': 5,
  'public detail': 40,
  'public index.json': 5,
  'public feed.xml': 10,
  'public image': 600,
  'public comments': 40,
  'owner GET /api/media': 30,
  'owner GET /api/next': 30,
  'owner GET /api/next one series': 30,
  'owner GET media status': 5,
  'owner GET media recent': 5,
  'owner GET title detail': 40,
  'owner GET series detail': 10,
  'owner GET season episodes': 40,
  'owner PATCH season episodes': 20,
  'owner GET connector sync-state': 20,
  'owner GET /api/account': 5,
  'owner GET /api/settings': 10,
  'GET /api/community/feed': 10,
  'GET community friends series': 20,
  'GET community friends season': 20,
  'GET community friends movie': 20,
  'GET community profile': 10,
  'GET community movie': 10,
  'GET community series': 3,
  'GET community season': 5,
  'POST community comment': 3,
  'PUT community reaction': 5,
  'owner PATCH title': 15,
};

interface Counters {
  read: number;
  written: number;
  queries: number;
}

class MeteredStatement implements D1PreparedStatement {
  constructor(
    private readonly inner: D1PreparedStatement,
    private readonly meter: Counters,
  ) {}

  bind(...values: never[]): D1PreparedStatement {
    return new MeteredStatement(this.inner.bind(...values), this.meter);
  }

  unwrap(): D1PreparedStatement {
    return this.inner;
  }

  async all(): Promise<D1Result> {
    return this.count(await this.inner.all());
  }

  async run(): Promise<D1Result> {
    return this.count(await this.inner.run());
  }

  async first(): Promise<never> {
    const result = await this.inner.all();
    this.count(result);
    return (result.results[0] ?? null) as never;
  }

  count(result: D1Result): D1Result {
    const meta = result.meta as unknown as { rows_read?: number; rows_written?: number };
    this.meter.queries += 1;
    this.meter.read += meta.rows_read ?? 0;
    this.meter.written += meta.rows_written ?? 0;
    return result;
  }
}

function meterOf(db: D1Database, meter: Counters): D1Database {
  return {
    prepare: (sql) => new MeteredStatement(db.prepare(sql), meter),
    batch: async (statements) => {
      const results = await db.batch(
        statements.map((s) => (s instanceof MeteredStatement ? s.unwrap() : s)),
      );
      for (const result of results)
        new MeteredStatement(db.prepare('SELECT 1'), meter).count(result);
      return results;
    },
  };
}

function statements(file: string): string[] {
  return readFileSync(new URL(file, import.meta.url), 'utf8')
    .split(/;\s*\n/)
    .map((sql) => sql.trim())
    .filter((sql) => sql.length > 0);
}

interface Probe {
  name: string;
  method: 'GET' | 'PATCH' | 'POST' | 'PUT';
  path: string;
  owner: boolean;
  session?: boolean;
  body?: unknown;
}

interface Sample {
  queries: number;
  read: number;
  written: number;
  ms: number;
  status: number;
  etag: string | null;
}

const pad = (value: string | number, width: number): string => String(value).padStart(width);

async function main(): Promise<void> {
  const miniflare = localMiniflare({ d1: 'metrack-measure', r2: true });
  try {
    const raw = (await miniflare.getD1Database('DB')) as unknown as D1Database;
    const IMAGES = await miniflare.getR2Bucket('IMAGES');
    const bulk = execFileSync(
      'node',
      [new URL('../d1/seed/makeBulkData.mjs', import.meta.url).pathname],
      {
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
      },
    )
      .split(/;\s*\n/)
      .map((sql) => sql.trim())
      .filter((sql) => sql.length > 0);
    const migrations = readdirSync(new URL('../d1/migrations/', import.meta.url))
      .filter((file) => file.endsWith('.sql'))
      .sort();
    const seed = [
      ...migrations.flatMap((file) => statements(`../d1/migrations/${file}`)),
      ...statements('../d1/seed/test-data.sql'),
      ...bulk,
      `INSERT INTO session (id, user_id, created_at, expires_at) VALUES ('${createHash('sha256').update(SECRET).digest('hex')}', ${USER_ID}, '2026-01-01T00:00:00.000Z', '2099-01-01T00:00:00.000Z')`,
      `INSERT INTO api_token (user_id, name, secret_hash, scope, created_at) VALUES (${USER_ID}, 'measure', '${createHash('sha256').update(SECRET).digest('hex')}', 'write', '2026-01-01T00:00:00.000Z')`,
    ];
    for (let i = 0; i < seed.length; i += 50) {
      await raw.batch(seed.slice(i, i + 50).map((sql) => raw.prepare(sql)));
    }

    const seasonRow = await raw
      .prepare(
        'SELECT e.season_id, s.series_id FROM season_entry e JOIN season s ON s.id = e.season_id WHERE e.user_id = ? ORDER BY e.season_id LIMIT 1',
      )
      .bind(USER_ID)
      .first();
    const seasonId = Number((seasonRow as { season_id: number } | null)?.season_id);
    const seriesId = Number((seasonRow as { series_id: number } | null)?.series_id);
    if (!Number.isInteger(seasonId)) throw new Error('The measure data has no season for the user');
    const episodes = Array.from({ length: 24 }, (_, index) => ({
      number: index + 1,
      title: `Episode ${index + 1}`,
      airDate: '2024-01-01',
      runtime: 24,
      tmdbId: 100_000 + index,
      overview: 'A made-up synopsis that is about as long as the ones TMDB sends.'.repeat(3),
      stillPath: `/still${index}.jpg`,
    }));
    const watched = Object.fromEntries(
      episodes
        .slice(0, 12)
        .map((e) => [String(e.tmdbId), [{ startedAt: null, finishedAt: '2026-01-01' }]]),
    );
    await raw.batch([
      raw
        .prepare(
          'INSERT OR REPLACE INTO season_episodes (season_id, episodes, source, fetched_at) VALUES (?, ?, ?, ?)',
        )
        .bind(seasonId, JSON.stringify(episodes), 'tmdb', new Date().toISOString()),
      raw
        .prepare(
          'INSERT OR REPLACE INTO series_episode_entry (user_id, series_id, watched) VALUES (?, ?, ?)',
        )
        .bind(USER_ID, seriesId, JSON.stringify(watched)),
    ]);

    await raw
      .prepare(
        "INSERT OR IGNORE INTO series_episode_entry (user_id, series_id, watched) SELECT DISTINCT ?, series_id, '{}' FROM season",
      )
      .bind(USER_ID)
      .run();

    await raw
      .prepare(
        "INSERT INTO user_setting (user_id, jellyfin_user) VALUES (?, 'measure') ON CONFLICT (user_id) DO UPDATE SET jellyfin_user = 'measure'",
      )
      .bind(USER_ID)
      .run();

    const feedDay = communityDay(new Date().toISOString());
    await raw.batch([
      raw.prepare(`WITH RECURSIVE ids(id) AS (SELECT 100 UNION ALL SELECT id + 1 FROM ids WHERE id < 109)
        INSERT INTO user (id, name, created_at, handle)
        SELECT id, 'Community ' || id, datetime('now'), 'community-' || id FROM ids`),
      raw.prepare(
        'INSERT INTO user_setting (user_id, public_page) SELECT id, 1 FROM user WHERE id BETWEEN 100 AND 109',
      ),
      raw
        .prepare(
          `INSERT INTO follow (follower_id, followee_id, created_at)
        SELECT ?, id, datetime('now') FROM user WHERE id BETWEEN 100 AND 109
        UNION ALL SELECT id, ?, datetime('now') FROM user WHERE id BETWEEN 100 AND 109`,
        )
        .bind(USER_ID, USER_ID),
      raw.prepare(`WITH RECURSIVE ids(id) AS (SELECT 30001 UNION ALL SELECT id + 1 FROM ids WHERE id < 31000)
        INSERT INTO movie (id, title) SELECT id, 'Community movie ' || id FROM ids`),
      raw.prepare(`INSERT INTO movie_entry (user_id, movie_id)
        SELECT u.id, m.id FROM user u CROSS JOIN movie m
        WHERE u.id BETWEEN 100 AND 109 AND m.id BETWEEN 30001 AND 30100`),
      raw
        .prepare(
          `INSERT INTO activity (user_id, kind, collection, item_id, day, updated_at)
          SELECT user_id, 'finished', 'movie', movie_id, date(?, printf('-%d days', (movie_id + user_id) % 60)),
            datetime('now') FROM movie_entry WHERE user_id BETWEEN 100 AND 109`,
        )
        .bind(feedDay),
    ]);

    const commented = [
      ['movie', 1001],
      ['series', seriesId],
      ['season', seasonId],
    ] as const;
    await raw.batch([
      raw.prepare(
        `INSERT INTO comment (owner_id, collection, item_id, author_id, body, created_at)
          SELECT user_id, 'movie', movie_id, 100 + movie_id % 10, 'Elsewhere', '2026-01-01T00:00:00.000Z'
          FROM movie_entry WHERE movie_id <> 1001`,
      ),
      ...commented.flatMap(([collection, itemId]) => [
        raw
          .prepare(
            `INSERT INTO comment (owner_id, collection, item_id, author_id, body, created_at)
            SELECT ?, ?, ?, a.id, 'Comment ' || b.id, '2026-02-01T00:00:00.000Z'
            FROM user a JOIN user b ON b.id IN (100, 101) WHERE a.id BETWEEN 100 AND 109`,
          )
          .bind(USER_ID, collection, itemId),
        raw
          .prepare(
            `INSERT INTO reaction (owner_id, collection, item_id, author_id, emoji, created_at)
            SELECT ?, ?, ?, id, CASE WHEN id % 2 THEN 'heart' ELSE 'clap' END, '2026-02-01T00:00:00.000Z'
            FROM user WHERE id BETWEEN 100 AND 109`,
          )
          .bind(USER_ID, collection, itemId),
      ]),
    ]);

    const friendProgress = friendProgressSeed(USER_ID);
    for (let i = 0; i < friendProgress.statements.length; i += 200) {
      await raw.batch(
        friendProgress.statements
          .slice(i, i + 200)
          .map(({ sql, params }) => raw.prepare(sql).bind(...params)),
      );
    }

    const finished = await raw
      .prepare(
        `SELECT s.series_id FROM season_entry e JOIN season s ON s.id = e.season_id
          WHERE e.user_id = ? GROUP BY s.series_id HAVING min(e.status = 'completed') = 1 ORDER BY s.series_id LIMIT 1`,
      )
      .bind(USER_ID)
      .first();
    const finishedSeriesId = Number((finished as { series_id: number } | null)?.series_id);
    if (!Number.isInteger(finishedSeriesId))
      throw new Error('The measure data has no completed series for the user');

    const meter: Counters = { read: 0, written: 0, queries: 0 };
    const app = createWorkerApp({
      DB: meterOf(raw, meter),
      IMAGES,
      IMAGE_ENCODED_BY: 'server',
    } as unknown as WorkerEnv);
    const auth = { authorization: `Bearer ${SECRET}` };

    const webp = await sharp({
      create: { width: 40, height: 60, channels: 3, background: '#335577' },
    })
      .webp()
      .toBuffer();
    const upload = await app.request('http://localhost/api/images', {
      method: 'POST',
      headers: { ...auth, 'content-type': 'image/webp' },
      body: webp as Uint8Array<ArrayBuffer>,
    });
    const uploaded = (await upload.json()) as { ref?: string };
    if (!uploaded.ref) throw new Error(`Image upload failed: ${JSON.stringify(uploaded)}`);
    const { ref } = uploaded;
    const covered = await app.request('http://localhost/api/movies/1000/images/cover', {
      method: 'PUT',
      headers: { ...auth, 'content-type': 'application/json' },
      body: JSON.stringify({ url: ref }),
    });
    if (covered.status >= 400) throw new Error(`Setting the cover failed: ${covered.status}`);
    const hash = ref.slice('/api/images/'.length);

    const probes: Probe[] = [
      { name: 'public home', method: 'GET', path: '/u/bulk/', owner: false },
      { name: 'public stats', method: 'GET', path: '/u/bulk/stats', owner: false },
      { name: 'public collage', method: 'GET', path: '/u/bulk/collage', owner: false },
      { name: 'public about', method: 'GET', path: '/u/bulk/about', owner: false },
      { name: 'public detail', method: 'GET', path: '/u/bulk/movie/1001', owner: false },
      { name: 'public index.json', method: 'GET', path: '/u/bulk/index.json', owner: false },
      { name: 'public feed.xml', method: 'GET', path: '/u/bulk/feed.xml', owner: false },
      { name: 'public image', method: 'GET', path: `/u/bulk/images/${hash}`, owner: false },
      {
        name: 'public comments',
        method: 'GET',
        path: '/api/public/comments/bulk/movie/1001',
        owner: false,
      },
      ...commented.map(([collection, id]): Probe => ({
        name: `GET community ${collection}`,
        method: 'GET',
        path: `/api/community/users/bulk/${COLLECTION_OF_MEDIA_TYPE[collection]}/${id}`,
        owner: true,
        session: true,
      })),
      ...friendProgress.probes.map(({ name, path }): Probe => ({
        name,
        method: 'GET',
        path,
        owner: true,
        session: true,
      })),
      {
        name: 'POST community comment',
        method: 'POST',
        path: '/api/community/users/bulk/movies/1003/comments',
        owner: true,
        session: true,
        body: { body: 'Measured' },
      },
      {
        name: 'PUT community reaction',
        method: 'PUT',
        path: '/api/community/users/bulk/movies/1003/reaction',
        owner: true,
        session: true,
        body: { emoji: 'fire' },
      },
      {
        name: 'GET /api/community/feed',
        method: 'GET',
        path: '/api/community/feed',
        owner: true,
        session: true,
      },
      { name: 'owner GET /api/media', method: 'GET', path: '/api/media', owner: true },
      {
        name: 'owner GET media status',
        method: 'GET',
        path: '/api/media?status=in_progress',
        owner: true,
      },
      {
        name: 'owner GET media recent',
        method: 'GET',
        path: '/api/media?sort=recent',
        owner: true,
      },
      { name: 'owner GET /api/next', method: 'GET', path: '/api/next', owner: true },
      {
        name: 'owner GET /api/next one series',
        method: 'GET',
        path: `/api/next?series=${finishedSeriesId}`,
        owner: true,
      },
      { name: 'owner GET title detail', method: 'GET', path: '/api/movies/1001', owner: true },
      { name: 'owner GET series detail', method: 'GET', path: '/api/series/1000', owner: true },
      {
        name: 'owner GET season episodes',
        method: 'GET',
        path: `/api/seasons/${seasonId}/episodes`,
        owner: true,
      },
      {
        name: 'owner PATCH season episodes',
        method: 'PATCH',
        path: `/api/seasons/${seasonId}/episodes`,
        owner: true,
        body: { op: 'mark', keys: ['100012'], date: '2026-02-02' },
      },
      {
        name: 'owner GET connector sync-state',
        method: 'GET',
        path: `/api/connector/users/${USER_ID}/sync-state`,
        owner: true,
      },
      {
        name: 'owner GET /api/account',
        method: 'GET',
        path: '/api/account',
        owner: true,
        session: true,
      },
      {
        name: 'owner GET /api/settings',
        method: 'GET',
        path: '/api/settings',
        owner: true,
        session: true,
      },
      {
        name: 'owner PATCH title',
        method: 'PATCH',
        path: '/api/movies/1002',
        owner: true,
        body: { note: 'measured' },
      },
    ];

    const sample = async (probe: Probe, revalidate?: string | null): Promise<Sample> => {
      meter.read = 0;
      meter.written = 0;
      meter.queries = 0;
      const headers: Record<string, string> = probe.session
        ? { cookie: `metrack_session=${SECRET}` }
        : probe.owner
          ? { ...auth }
          : {};
      if (probe.body !== undefined) headers['content-type'] = 'application/json';
      if (revalidate) headers['if-none-match'] = revalidate;
      const started = performance.now();
      const response = await app.request(`http://localhost${probe.path}`, {
        method: probe.method,
        headers,
        body: probe.body === undefined ? undefined : JSON.stringify(probe.body),
      });
      await response.arrayBuffer();
      return {
        queries: meter.queries,
        read: meter.read,
        written: meter.written,
        ms: performance.now() - started,
        status: response.status,
        etag: response.headers.get('etag'),
      };
    };

    const invalidate = async (): Promise<void> => {
      try {
        await raw.prepare('UPDATE user SET content_version = content_version + 1').run();
      } catch {
        return;
      }
    };

    const results = new Map<string, { cold: Sample; warm: Sample; revalidated?: Sample }>();
    for (const probe of probes) {
      await invalidate();
      const cold = await sample(probe);
      const warm = await sample(probe);
      const revalidated = warm.etag ? await sample(probe, warm.etag) : undefined;
      results.set(probe.name, { cold, warm, revalidated });
    }

    const dense = probes.find(({ name }) => name === 'GET /api/community/feed')!;
    await raw
      .prepare('UPDATE activity SET day = ? WHERE user_id BETWEEN 100 AND 109')
      .bind(feedDay)
      .run();
    const sampleDense = async (label: string): Promise<void> => {
      const cold = await sample(dense);
      const warm = await sample(dense);
      const revalidated = warm.etag ? await sample(dense, warm.etag) : undefined;
      results.set(`GET /api/community/feed (${label})`, { cold, warm, revalidated });
    };
    await sampleDense('1,000 in one day');
    await raw.batch([
      raw.prepare(`INSERT INTO movie_entry (user_id, movie_id)
        SELECT u.id, m.id FROM user u CROSS JOIN movie m
        WHERE u.id BETWEEN 100 AND 109 AND m.id BETWEEN 30101 AND 31000`),
      raw
        .prepare(
          `INSERT INTO activity (user_id, kind, collection, item_id, day, updated_at)
          SELECT user_id, 'finished', 'movie', movie_id, ?, datetime('now')
          FROM movie_entry WHERE user_id BETWEEN 100 AND 109 AND movie_id BETWEEN 30101 AND 31000`,
        )
        .bind(feedDay),
    ]);
    await sampleDense('10,000 in one day');

    console.log(
      `${'route'.padEnd(34)} ${pad('cold q', 5)} ${pad('cold r/w', 12)} ${pad('ms', 6)} | ${pad('warm q', 6)} ${pad('warm r/w', 12)} ${pad('ms', 6)} | ${pad('304 q', 5)} ${pad('304 r/w', 10)} ${pad('ms', 6)}  status`,
    );
    for (const [name, { cold, warm, revalidated }] of results) {
      const cell = (s?: Sample): string => (s ? `${s.read}/${s.written}` : '-');
      const count = (s?: Sample): string => (s ? String(s.queries) : '-');
      const ms = (s?: Sample): string => (s ? s.ms.toFixed(1) : '-');
      console.log(
        `${name.padEnd(34)} ${pad(count(cold), 5)} ${pad(cell(cold), 12)} ${pad(ms(cold), 6)} | ${pad(count(warm), 6)} ${pad(cell(warm), 12)} ${pad(ms(warm), 6)} | ${pad(count(revalidated), 5)} ${pad(cell(revalidated), 10)} ${pad(ms(revalidated), 6)}  ${cold.status}/${warm.status}${revalidated ? `/${revalidated.status}` : ''}`,
      );
    }

    const profile: Record<string, number> = {
      ...DEFAULT_PROFILE,
      ...(process.env.METRACK_PROFILE ? JSON.parse(process.env.METRACK_PROFILE) : {}),
    };
    const writesPerDay = Number(process.env.METRACK_WRITES_PER_DAY ?? 5);
    let reads = 0;
    let writes = 0;
    for (const [name, visits] of Object.entries(profile)) {
      const result = results.get(name);
      if (!result) continue;
      if (name.startsWith('owner') && result.revalidated?.status === 304) {
        const cold = Math.min(visits, writesPerDay);
        reads += cold * result.cold.read + (visits - cold) * result.revalidated.read;
        writes += cold * result.cold.written + (visits - cold) * result.revalidated.written;
        continue;
      }
      if (name.startsWith('owner')) {
        reads += visits * result.cold.read;
        writes += visits * result.cold.written;
        continue;
      }
      const cold = Math.min(visits, writesPerDay);
      reads += cold * result.cold.read + (visits - cold) * result.warm.read;
      writes += cold * result.cold.written + (visits - cold) * result.warm.written;
    }
    const share = (value: number, limit: number): string =>
      `${((value / limit) * 100).toFixed(2)}%`;
    console.log(
      `\nEstimated per day (${Object.values(profile).reduce((a, b) => a + b, 0)} requests, ${writesPerDay} owner edits/day invalidating the cache)`,
    );
    console.log(
      `  rows read    ${pad(reads, 10)}  ${share(reads, FREE_READS_PER_DAY)} of ${FREE_READS_PER_DAY}`,
    );
    console.log(
      `  rows written ${pad(writes, 10)}  ${share(writes, FREE_WRITES_PER_DAY)} of ${FREE_WRITES_PER_DAY} (shared with another project)`,
    );
  } finally {
    await miniflare.dispose();
  }
}

await main();
