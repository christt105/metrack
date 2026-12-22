import { createHash } from 'node:crypto';
import type { PublicPreview } from '@metrack/site';
import type { FetchFn } from '../http/FetchFn.js';
import type { ImageStore } from '../images/ImageStore.js';
import { requestedImageWidth } from '../images/requestedImageWidth.js';
import { fetchPreviewArtwork, isLocalPreviewArtwork } from './fetchPreviewArtwork.js';
import type { PreviewImage } from './PreviewImage.js';
import type { PreviewImageSource } from './PreviewImageSource.js';
import { PreviewRenderer } from './PreviewRenderer.js';
import { previewRecipe } from './hashPreviewRecipe.js';
import type { PublicRenderLookup } from './PublicRenderLookup.js';

export class LocalPreviewImages implements PreviewImageSource {
  private readonly cache = new Map<number, { digest: string; image: Promise<PreviewImage> }>();

  constructor(
    private readonly renderer: PreviewRenderer,
    private readonly images: ImageStore,
    private readonly fetchFn: FetchFn,
  ) {}

  async read(found: PublicRenderLookup, load: () => Promise<PublicPreview>): Promise<PreviewImage> {
    const recipe = await previewRecipe(await load());
    let card = this.cache.get(found.userId);
    if (card?.digest !== recipe.digest) {
      const image = this.renderer
        .render(recipe.preview, (src) => this.artwork(src))
        .then((png) => ({
          bytes: async () => png,
          etag: `"${createHash('sha256').update(png).digest('hex')}"`,
        }));
      card = { digest: recipe.digest, image };
      this.cache.set(found.userId, card);
      void image.catch(() => {
        if (this.cache.get(found.userId)?.image === image) this.cache.delete(found.userId);
      });
    }
    return card.image;
  }

  private async artwork(src: string): Promise<Uint8Array | null> {
    if (!isLocalPreviewArtwork(src)) return fetchPreviewArtwork(src, null, this.fetchFn);
    const url = new URL(src, 'https://metrack.invalid');
    const hash = url.pathname.substring(url.pathname.lastIndexOf('/') + 1);
    const image = await this.images.get(hash);
    const width = requestedImageWidth(url.searchParams.get('w'));
    return image && width ? (await this.images.readSized(image, width)).bytes : null;
  }
}
