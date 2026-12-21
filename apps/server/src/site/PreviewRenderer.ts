import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { PREVIEW_HEIGHT, PREVIEW_WIDTH, siteAsset, type PublicPreview } from '@metrack/site';
import { escapeHtml } from '@metrack/export';
import { MAX_PREVIEW_BYTES } from './hashPreviewRecipe.js';

const FONT_ASSET = 'fonts/host-grotesk-latin.woff2';
const FONT_FAMILY = 'Host Grotesk Light';
const WIDTH = PREVIEW_WIDTH;
const HEIGHT = PREVIEW_HEIGHT;
const INK = '#e3e2da';
const MINT = '#9fc7b8';
const BACKGROUND = '#161c1a';
const MARGIN = 52;
const AVATAR_SIZE = 138;
const TILE_WIDTH = 142;
const TILE_HEIGHT = 211;

const rounded = (w: number, h: number, radius: number, fill: string): Buffer =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${radius}" fill="${fill}"/></svg>`,
  );

const shade = (hasBanner: boolean): Buffer =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
    <defs>
      <linearGradient id="top" x1="0%" x2="100%" y1="0%" y2="30%">
        <stop stop-color="#161c1a" stop-opacity="${hasBanner ? '.93' : '1'}"/>
        <stop offset="100%" stop-color="${hasBanner ? '#161c1a' : '#354840'}" stop-opacity="${hasBanner ? '.38' : '1'}"/>
      </linearGradient>
      <linearGradient id="bottom" x1="0" x2="0" y1="0" y2="1">
        <stop offset=".18" stop-color="#161c1a" stop-opacity="0"/>
        <stop offset=".75" stop-color="#161c1a" stop-opacity=".93"/>
        <stop offset="1" stop-color="#161c1a"/>
      </linearGradient>
    </defs>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#top)"/>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#bottom)"/>
    <rect x="52" y="46" width="36" height="4" rx="2" fill="#9fc7b8"/>
  </svg>`);

async function cutout(
  bytes: Uint8Array,
  width: number,
  height: number,
  radius: number,
): Promise<Buffer> {
  const resized = await sharp(bytes, { limitInputPixels: 24_000_000 })
    .autoOrient()
    .resize(width, height, { fit: 'cover' })
    .png()
    .toBuffer();
  return sharp(resized)
    .composite([{ input: rounded(width, height, radius, '#fff'), blend: 'dest-in' }])
    .png()
    .toBuffer();
}

async function crop(bytes: Uint8Array, width: number, height: number): Promise<Buffer> {
  return sharp(bytes, { limitInputPixels: 24_000_000 })
    .autoOrient()
    .resize(width, height, { fit: 'cover' })
    .png()
    .toBuffer();
}

export class PreviewRenderer {
  private font?: Promise<string>;

  constructor(private readonly dataDir: string) {}

  async render(
    preview: PublicPreview | null,
    load: (src: string) => Promise<Uint8Array | null>,
  ): Promise<Buffer> {
    const font = await this.fontFile();
    const [banner, avatar, ...covers] = await Promise.all([
      this.art(preview?.banner, load, (bytes) => crop(bytes, WIDTH, HEIGHT)),
      this.art(preview?.avatar, load, (bytes) =>
        cutout(bytes, AVATAR_SIZE, AVATAR_SIZE, AVATAR_SIZE / 2),
      ),
      ...(preview?.covers ?? []).map((src) =>
        this.art(src, load, (bytes) => cutout(bytes, TILE_WIDTH, TILE_HEIGHT, 15)),
      ),
    ]);
    const visibleCovers = covers.filter((cover) => cover !== null);
    const layers: OverlayOptions[] = [];
    if (preview === null) {
      layers.push(
        { input: rounded(7, 85, 3, MINT), top: 241, left: MARGIN },
        await this.text(font, 'Media Tracker', 90, INK, 84, 249, 1020, true),
      );
    } else {
      const y = visibleCovers.length ? 107 : 192;
      const left = MARGIN + AVATAR_SIZE + 32;
      const fallback = siteAsset('default-avatar.svg')!.body as string;
      const photo =
        avatar ?? (await cutout(Buffer.from(fallback), AVATAR_SIZE, AVATAR_SIZE, AVATAR_SIZE / 2));
      layers.push(
        { input: shade(banner !== null), top: 0, left: 0 },
        {
          input: rounded(AVATAR_SIZE + 6, AVATAR_SIZE + 6, (AVATAR_SIZE + 6) / 2, MINT),
          left: MARGIN - 3,
          top: y - 3,
        },
        { input: photo, left: MARGIN, top: y },
        await this.text(font, preview.name, 80, INK, left, y + 3, 918, true),
      );
      if (preview.name.toLowerCase() !== 'media tracker') {
        layers.push(await this.text(font, 'Media Tracker', 29, MINT, 103, 37, 400, true));
      }
      const handle = `@${preview.handle}`;
      if (preview.name !== handle) {
        layers.push(await this.text(font, handle, 38, MINT, left, y + 98, 918));
      }
      layers.push(await this.text(font, preview.counts, 39, INK, MARGIN, y + 176, 1096));
      for (const [index, input] of visibleCovers.entries()) {
        layers.push({ input, left: MARGIN + index * 159, top: 365 });
      }
    }
    const canvas = banner
      ? sharp(banner)
      : sharp({ create: { width: WIDTH, height: HEIGHT, channels: 3, background: BACKGROUND } });
    const rgb = await canvas.composite(layers).removeAlpha().raw().toBuffer();
    const card = sharp(rgb, { raw: { width: WIDTH, height: HEIGHT, channels: 3 } });
    const palettes = preview === null ? [24] : [256, 96, 48, 16, 4];
    for (const colors of palettes) {
      const png = await card.clone().png({ palette: true, colors, dither: 0 }).toBuffer();
      if (png.length <= MAX_PREVIEW_BYTES) return png;
    }
    throw new Error('Public preview exceeds the PNG size limit');
  }

  private async art(
    src: string | null | undefined,
    load: (src: string) => Promise<Uint8Array | null>,
    transform: (bytes: Uint8Array) => Promise<Buffer>,
  ): Promise<Buffer | null> {
    if (!src) return null;
    try {
      const bytes = await load(src);
      return bytes === null ? null : await transform(bytes);
    } catch {
      return null;
    }
  }

  private async text(
    fontfile: string,
    value: string,
    size: number,
    color: string,
    left: number,
    top: number,
    maxWidth: number,
    bold = false,
  ): Promise<OverlayOptions> {
    const font = `${FONT_FAMILY}, ${size}`;
    const text = `<span foreground="${color}" weight="${bold ? 'bold' : 'medium'}">${escapeHtml(value.replace(/\s+/g, ' '))}</span>`;
    const { data, info } = await sharp({ text: { text, font, fontfile, rgba: true, dpi: 72 } })
      .png()
      .toBuffer({ resolveWithObject: true });
    const input =
      info.width > maxWidth ? await sharp(data).resize({ width: maxWidth }).png().toBuffer() : data;
    return { input, top, left };
  }

  private fontFile(): Promise<string> {
    this.font ??= this.writeFont().catch((error: unknown) => {
      this.font = undefined;
      throw error;
    });
    return this.font;
  }

  private async writeFont(): Promise<string> {
    await mkdir(this.dataDir, { recursive: true });
    const file = join(this.dataDir, 'host-grotesk-preview.woff2');
    await writeFile(file, siteAsset(FONT_ASSET)!.body);
    return file;
  }
}
