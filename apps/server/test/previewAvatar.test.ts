import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { PreviewRenderer } from '../src/site/PreviewRenderer.js';

describe('the preview card avatar', () => {
  it('frames a portrait towards the top', async () => {
    const top = await sharp({
      create: { width: 100, height: 100, channels: 3, background: '#ff0000' },
    })
      .png()
      .toBuffer();
    const portrait = await sharp({
      create: { width: 100, height: 300, channels: 3, background: '#0000ff' },
    })
      .composite([{ input: top, top: 0, left: 0 }])
      .png()
      .toBuffer();
    const card = await new PreviewRenderer().render(
      {
        handle: 'ana',
        name: 'Ana',
        counts: '0 movies',
        banner: null,
        avatar: 'avatar',
        covers: [],
      },
      async () => portrait,
    );
    const { data, info } = await sharp(card).removeAlpha().raw().toBuffer({
      resolveWithObject: true,
    });
    const at = (x: number, y: number) => [...data.subarray((y * info.width + x) * info.channels)];
    for (const y of [222, 300]) {
      const [red, , blue] = at(121, y);
      expect(red).toBeGreaterThan(200);
      expect(blue).toBeLessThan(60);
    }
  }, 60_000);
});
