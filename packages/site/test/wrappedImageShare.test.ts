import { describe, expect, it, vi } from 'vitest';
import {
  renderWrappedImage,
  shareWrappedImage,
  wrappedImageFileName,
  wrappedImageShareMode,
  type WrappedImageContent,
  type WrappedImageHost,
} from '../src/wrapped-image/index.js';

const ORIGIN = 'https://metrack.example';

function content(overrides: Partial<WrappedImageContent> = {}): WrappedImageContent {
  return {
    year: 2026,
    kicker: 'metrack · Wrapped 2026',
    title: "Ana's 2026",
    hours: '100 h',
    hoursLine: null,
    counts: [{ value: '3', label: 'movies' }],
    facts: [],
    covers: ['/u/ana/images/cover?w=342', 'https://image.tmdb.org/t/p/w342/broken.jpg'],
    banner: 'https://image.tmdb.org/t/p/w1280/banner.jpg',
    address: 'metrack.example/u/ana',
    period: '1 Dec 2025 to 30 Nov 2026',
    fileName: 'metrack-wrapped-2026',
    shareTitle: 'My 2026 in metrack',
    ...overrides,
  };
}

interface FakeOptions {
  canShare?: (data: unknown) => boolean;
  share?: (data: unknown) => Promise<void>;
  failing?: string[];
  blob?: object | null;
}

function fakeHost(options: FakeOptions = {}) {
  const calls: string[] = [];
  const loaded: string[] = [];
  const drawn: string[] = [];
  const anchors: { href: string; download: string }[] = [];
  const context = new Proxy(
    { measureText: (text: string) => ({ width: text.length * 10 }) } as Record<string, unknown>,
    {
      get(target, key: string) {
        if (key in target) return target[key];
        if (key === 'createLinearGradient') return () => ({ addColorStop: () => undefined });
        if (key === 'drawImage') return (image: { src: string }) => drawn.push(image.src);
        return (...args: unknown[]) => calls.push(`${key}(${args.length})`);
      },
      set(target, key: string, value) {
        target[key] = value;
        return true;
      },
    },
  );
  class FakeImage {
    crossOrigin: string | null = null;
    src = '';
    naturalWidth = 0;
    naturalHeight = 0;
    decode(): Promise<void> {
      loaded.push(this.src);
      if ((options.failing ?? []).some((part) => this.src.includes(part))) {
        return Promise.reject(new Error('EncodingError'));
      }
      this.naturalWidth = 300;
      this.naturalHeight = 450;
      return Promise.resolve();
    }
  }
  const host = {
    document: {
      createElement: (tag: string) =>
        tag === 'canvas'
          ? {
              width: 0,
              height: 0,
              getContext: () => context,
              toBlob: (callback: (blob: object | null) => void) =>
                callback(
                  options.blob === undefined ? { size: 10, type: 'image/png' } : options.blob,
                ),
            }
          : {
              href: '',
              download: '',
              click() {
                anchors.push({ href: this.href, download: this.download });
              },
              remove: () => undefined,
            },
      body: { appendChild: () => undefined },
      fonts: {
        load: vi.fn<(font: string, text?: string) => Promise<unknown>>(() => Promise.resolve([])),
      },
    },
    navigator: { canShare: options.canShare, share: options.share },
    location: { origin: ORIGIN },
    Image: FakeImage,
    File: class {
      constructor(
        readonly bits: unknown[],
        readonly name: string,
        readonly options: { type: string },
      ) {}
      get type() {
        return this.options.type;
      }
    },
    URL: Object.assign(URL, {}),
    setTimeout: (handler: () => void, timeout: number) => setTimeout(handler, Math.min(timeout, 5)),
  };
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:png');
  vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined);
  return {
    host: host as unknown as WrappedImageHost,
    calls,
    loaded,
    drawn,
    anchors,
    fonts: host.document.fonts,
  };
}

describe('wrappedImageShareMode', () => {
  const file = { name: 'a.png', type: 'image/png' };

  it('shares when the browser takes files and downloads otherwise', () => {
    const share = () => Promise.resolve();
    expect(wrappedImageShareMode({ canShare: () => true, share }, file)).toBe('share');
    expect(wrappedImageShareMode({ canShare: () => false, share }, file)).toBe('download');
    expect(wrappedImageShareMode({ share }, file)).toBe('download');
    expect(wrappedImageShareMode({ canShare: () => true }, file)).toBe('download');
    expect(
      wrappedImageShareMode(
        {
          canShare: () => {
            throw new Error('no');
          },
          share,
        },
        file,
      ),
    ).toBe('download');
  });

  it('names the file after the year and the format', () => {
    expect(wrappedImageFileName(content(), 'story')).toBe('metrack-wrapped-2026-story.png');
    expect(wrappedImageFileName(content(), 'post')).toBe('metrack-wrapped-2026-post.png');
  });
});

describe('shareWrappedImage', () => {
  const blob = { size: 10, type: 'image/png' };

  it('hands the PNG and the title to the share sheet', async () => {
    const share = vi.fn(() => Promise.resolve());
    const { host, anchors } = fakeHost({ canShare: () => true, share });
    expect(await shareWrappedImage(host, blob, content(), 'post')).toBe('shared');
    expect(share).toHaveBeenCalledWith({
      files: [
        expect.objectContaining({ name: 'metrack-wrapped-2026-post.png', type: 'image/png' }),
      ],
      title: 'My 2026 in metrack',
    });
    expect(anchors).toEqual([]);
  });

  it('downloads the PNG when files cannot be shared', async () => {
    const { host, anchors } = fakeHost({ canShare: () => false, share: () => Promise.resolve() });
    expect(await shareWrappedImage(host, blob, content(), 'story')).toBe('downloaded');
    expect(anchors).toEqual([{ href: 'blob:png', download: 'metrack-wrapped-2026-story.png' }]);
  });

  it('takes a cancelled share silently and an expired tap as ready to share again', async () => {
    const error = (name: string) => Object.assign(new Error(name), { name });
    const cancelled = fakeHost({
      canShare: () => true,
      share: () => Promise.reject(error('AbortError')),
    });
    expect(await shareWrappedImage(cancelled.host, blob, content(), 'story')).toBe('cancelled');
    expect(cancelled.anchors).toEqual([]);
    const blocked = fakeHost({
      canShare: () => true,
      share: () => Promise.reject(error('NotAllowedError')),
    });
    expect(await shareWrappedImage(blocked.host, blob, content(), 'story')).toBe('blocked');
    expect(blocked.anchors).toEqual([]);
  });

  it('falls back to the download when the share sheet fails otherwise', async () => {
    const { host, anchors } = fakeHost({
      canShare: () => true,
      share: () => Promise.reject(new TypeError('boom')),
    });
    expect(await shareWrappedImage(host, blob, content(), 'story')).toBe('downloaded');
    expect(anchors).toHaveLength(1);
  });
});

describe('renderWrappedImage', () => {
  it('waits for the font, loads every picture with CORS and still draws when one fails', async () => {
    const { host, loaded, drawn, fonts } = fakeHost({ failing: ['broken'] });
    const blob = await renderWrappedImage(host, content(), 'story');
    expect(blob).toEqual({ size: 10, type: 'image/png' });
    expect(fonts.load).toHaveBeenCalledTimes(3);
    expect(fonts.load.mock.calls[2]![0]).toContain("700 32px 'Host Grotesk'");
    expect(loaded.sort()).toEqual([
      'https://image.tmdb.org/t/p/w1280/banner.jpg?collage=1',
      'https://image.tmdb.org/t/p/w342/broken.jpg?collage=1',
      `${ORIGIN}/u/ana/images/cover?w=342`,
    ]);
    expect(drawn.sort()).toEqual([
      'https://image.tmdb.org/t/p/w1280/banner.jpg?collage=1',
      `${ORIGIN}/u/ana/images/cover?w=342`,
    ]);
  });

  it('draws without the font when the browser cannot load it in time', async () => {
    const { host, fonts } = fakeHost();
    fonts.load.mockImplementation(() => new Promise(() => undefined));
    await expect(
      renderWrappedImage(host, content({ covers: [], banner: null }), 'post'),
    ).resolves.toBeTruthy();
  });

  it('fails when the canvas gives no PNG', async () => {
    const { host } = fakeHost({ blob: null });
    await expect(renderWrappedImage(host, content(), 'post')).rejects.toThrow();
  });
});
