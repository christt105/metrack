import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { IMAGE_VARIANT_WIDTHS } from '@metrack/domain';
import { AfterBackupTasks } from '../src/cloudbackup/AfterBackupTasks.js';
import { CloudImageVariantsJob } from '../src/cloudvariants/CloudImageVariantsJob.js';
import { createCloudImageVariants } from '../src/cloudvariants/createCloudImageVariants.js';
import { loadCloudImageVariantsConfig } from '../src/cloudvariants/loadCloudImageVariantsConfig.js';
import { runCloudImageVariantsCommand } from '../src/cloudvariants/runCloudImageVariantsCommand.js';
import type { CloudImageVariantsConfig } from '../src/cloudvariants/CloudImageVariantsConfig.js';
import { createCloudImageCleanup } from '../src/cloudcleanup/createCloudImageCleanup.js';
import { imageVariantName, isImageVariantName } from '../src/images/imageVariantName.js';
import { plannedVariantWidths } from '../src/images/plannedVariantWidths.js';
import { createD1Backend } from './support/d1Backend.js';
import type { D1Harness } from './support/D1Harness.js';
import { FakeCloudflare } from './support/FakeCloudflare.js';
import { RecordingNotifier } from './support/RecordingNotifier.js';

const backend = createD1Backend();
afterAll(() => backend.dispose());

const OLD = '2026-01-01T00:00:00.000Z';
const config: CloudImageVariantsConfig = {
  d1: { accountId: 'acct', databaseId: 'db1', token: 'tok' },
  r2: {
    bucket: 'images',
    accessKeyId: 'k',
    secretAccessKey: 's',
    endpoint: 'https://acct.r2.cloudflarestorage.com',
  },
  maxImages: 100,
};

let harness: D1Harness;
let cloud: FakeCloudflare;
let errors: string[];
const logger = { info: () => {}, error: (m: string) => errors.push(m) };
const hash = (n: number): string => n.toString(16).padStart(64, '0');

let wide: Uint8Array;
let narrow: Uint8Array;

beforeAll(async () => {
  const noise = (width: number, height: number): Uint8Array =>
    Uint8Array.from({ length: width * height * 3 }, (_, i) => (i * 7919 + (i >> 3)) % 251);
  wide = await sharp(noise(1400, 900), { raw: { width: 1400, height: 900, channels: 3 } })
    .png()
    .toBuffer();
  narrow = await sharp(noise(300, 450), { raw: { width: 300, height: 450, channels: 3 } })
    .webp()
    .toBuffer();
});

async function addImage(
  n: number,
  bytes: Uint8Array,
  extension: string,
  mime: string,
  width: number,
  height: number,
): Promise<void> {
  await harness.run(
    `INSERT INTO image (hash, extension, mime_type, width, height, byte_size, source_url, created_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`,
    hash(n),
    extension,
    mime,
    width,
    height,
    bytes.byteLength,
    OLD,
  );
  cloud.objects.set(`${hash(n)}.${extension}`, bytes);
}

const variantKeys = (): string[] => [...cloud.objects.keys()].filter(isImageVariantName).sort();

beforeEach(async () => {
  harness = (await backend.open()) as D1Harness;
  cloud = new FakeCloudflare(harness.db);
  errors = [];
});

describe('plannedVariantWidths', () => {
  const image = (mimeType: string, width: number) =>
    ({ mimeType, width }) as Parameters<typeof plannedVariantWidths>[0];

  it('plans only the narrower widths for a WebP', () => {
    expect(plannedVariantWidths(image('image/webp', 1000))).toEqual([342, 780]);
    expect(plannedVariantWidths(image('image/webp', 300))).toEqual([]);
  });

  it('also plans the wider widths for other formats, at their own size', () => {
    expect(plannedVariantWidths(image('image/png', 600))).toEqual([342, 780, 1280]);
  });
});

describe('cloud image variants', () => {
  it('reports what is missing and writes nothing without apply', async () => {
    await addImage(1, wide, 'png', 'image/png', 1400, 900);
    await addImage(2, narrow, 'webp', 'image/webp', 300, 450);
    const text = await runCloudImageVariantsCommand(config, false, logger, cloud.fetch);
    expect(text).toContain('1 of 2 image(s) lack variants (3 variant(s)');
    expect(text).toContain('dry run, nothing written');
    expect(variantKeys()).toEqual([]);
    expect(cloud.requests.some((r) => r.method === 'PUT')).toBe(false);
  });

  it('writes the missing variants as WebP without enlarging, and leaves the originals alone', async () => {
    await addImage(1, wide, 'png', 'image/png', 1400, 900);
    await addImage(2, narrow, 'webp', 'image/webp', 300, 450);
    const result = await createCloudImageVariants(config, logger, cloud.fetch).run(true);
    expect(result).toMatchObject({ incomplete: 1, generated: 3, failed: 0 });
    expect(variantKeys()).toEqual(
      IMAGE_VARIANT_WIDTHS.map((w) => imageVariantName(hash(1), w)).sort(),
    );
    expect(cloud.objects.get(`${hash(1)}.png`)).toBe(wide);
    const widths = await Promise.all(
      IMAGE_VARIANT_WIDTHS.map(
        async (w) =>
          (await sharp(cloud.objects.get(imageVariantName(hash(1), w))!).metadata()).width,
      ),
    );
    expect(widths).toEqual([342, 780, 1280]);
    const format = (await sharp(cloud.objects.get(imageVariantName(hash(1), 342))!).metadata())
      .format;
    expect(format).toBe('webp');
  });

  it('does not rewrite variants that exist and generates only the missing ones', async () => {
    await addImage(1, wide, 'png', 'image/png', 1400, 900);
    cloud.objects.set(imageVariantName(hash(1), 342), Uint8Array.of(1));
    const result = await createCloudImageVariants(config, logger, cloud.fetch).run(true);
    expect(result.generated).toBe(2);
    expect(cloud.objects.get(imageVariantName(hash(1), 342))).toEqual(Uint8Array.of(1));
    const again = await createCloudImageVariants(config, logger, cloud.fetch).run(true);
    expect(again).toMatchObject({ incomplete: 0, generated: 0 });
  });

  it('stops at the limit per run and leaves the rest for the next one', async () => {
    await addImage(1, wide, 'png', 'image/png', 1400, 900);
    await addImage(2, wide, 'png', 'image/png', 1400, 900);
    const limited = { ...config, maxImages: 1 };
    const first = await createCloudImageVariants(limited, logger, cloud.fetch).run(true);
    expect(first).toMatchObject({ generated: 3, deferred: 1 });
    const second = await createCloudImageVariants(limited, logger, cloud.fetch).run(true);
    expect(second).toMatchObject({ generated: 3, deferred: 0 });
  });

  it('logs an image that cannot be decoded and goes on', async () => {
    await addImage(1, Uint8Array.of(1, 2, 3), 'png', 'image/png', 1400, 900);
    await addImage(2, wide, 'png', 'image/png', 1400, 900);
    const result = await createCloudImageVariants(config, logger, cloud.fetch).run(true);
    expect(result).toMatchObject({ failed: 1, generated: 3 });
    expect(errors[0]).toContain(hash(1));
  });

  it('is removed together with its image by the orphan cleanup', async () => {
    await addImage(1, wide, 'png', 'image/png', 1400, 900);
    await createCloudImageVariants(config, logger, cloud.fetch).run(true);
    expect(variantKeys()).toHaveLength(3);
    const cleanup = createCloudImageCleanup(
      { d1: config.d1, r2: config.r2, maxFraction: 1, maxCount: 10 },
      logger,
      cloud.fetch,
    );
    expect((await cleanup.run(true)).removed).toBe(1);
    expect([...cloud.objects.keys()]).toEqual([]);
  });

  it('counts a failing image as a failed run for the job', async () => {
    await addImage(1, Uint8Array.of(1, 2, 3), 'png', 'image/png', 1400, 900);
    const job = new CloudImageVariantsJob(
      createCloudImageVariants(config, logger, cloud.fetch),
      new RecordingNotifier(),
      logger,
    );
    await expect(job.run()).rejects.toThrow('1 image(s) could not get their variants');
  });
});

describe('AfterBackupTasks', () => {
  it('runs every job in order even when one fails', async () => {
    const ran: string[] = [];
    await new AfterBackupTasks([
      {
        run: async () => {
          ran.push('a');
          throw new Error('x');
        },
      },
      { run: async () => void ran.push('b') },
    ]).run();
    expect(ran).toEqual(['a', 'b']);
  });
});

describe('loadCloudImageVariantsConfig', () => {
  const backup = { d1: config.d1, r2: config.r2 } as Parameters<
    typeof loadCloudImageVariantsConfig
  >[1];

  it('needs the bucket and validates the limit', () => {
    expect(loadCloudImageVariantsConfig({}, undefined)).toBeUndefined();
    expect(loadCloudImageVariantsConfig({}, backup)?.maxImages).toBe(1000);
    expect(loadCloudImageVariantsConfig({ CLOUD_IMAGE_VARIANTS_MAX: '5' }, backup)?.maxImages).toBe(
      5,
    );
    expect(() => loadCloudImageVariantsConfig({ CLOUD_IMAGE_VARIANTS_MAX: '0' }, backup)).toThrow();
  });
});
