import type { PublicPreview } from '@metrack/site';
import type { R2Bucket } from '../images/R2Bucket.js';
import type { PreviewImage } from './PreviewImage.js';
import type { PreviewImageSource } from './PreviewImageSource.js';
import type { PreviewRenderJob } from './PreviewRenderJob.js';
import { PREVIEW_RECIPE_KEY, previewRecipe } from './hashPreviewRecipe.js';
import type { PreviewRecipe } from './PreviewRecipe.js';
import type { PublicRenderCache } from './PublicRenderCache.js';
import type { PublicRenderLookup } from './PublicRenderLookup.js';

function key(userId: number): string {
  return `public-previews/${userId}.png`;
}

export class R2PreviewImages implements PreviewImageSource {
  constructor(
    private readonly bucket: R2Bucket,
    private readonly renders: PublicRenderCache,
  ) {}

  async publishedVersion(handle: string): Promise<string | undefined> {
    const found = await this.renders.lookup(handle, PREVIEW_RECIPE_KEY);
    if (!found?.enabled || !found.cached) return undefined;
    const { digest } = JSON.parse(found.cached.body) as PreviewRecipe;
    const object = await this.bucket.head(key(found.userId));
    return object?.customMetadata?.digest === digest ? object.etag : undefined;
  }

  async read(found: PublicRenderLookup): Promise<PreviewImage | undefined> {
    if (!found.cached) return undefined;
    const { digest } = JSON.parse(found.cached.body) as PreviewRecipe;
    const object = await this.bucket.get(key(found.userId));
    if (object?.customMetadata?.digest !== digest) return undefined;
    return {
      bytes: async () => new Uint8Array(await object.arrayBuffer()),
      etag: `"${object.etag}"`,
    };
  }

  async pending(
    found: PublicRenderLookup,
    load: () => Promise<PublicPreview>,
  ): Promise<PreviewRenderJob | null> {
    let recipe: PreviewRecipe;
    if (found.cached) {
      recipe = JSON.parse(found.cached.body) as PreviewRecipe;
    } else {
      if (found.version === null) throw new Error('Public render version is required');
      recipe = await previewRecipe(await load());
      await this.renders.store(
        found.userId,
        PREVIEW_RECIPE_KEY,
        found.language,
        found.version,
        'application/json; charset=utf-8',
        JSON.stringify(recipe),
      );
    }
    const current = await this.bucket.head(key(found.userId));
    if (current?.customMetadata?.digest === recipe.digest) return null;
    return { ...recipe, replaces: current?.etag ?? null };
  }

  async publish(
    found: PublicRenderLookup,
    digest: string,
    replaces: string | null,
    bytes: Uint8Array,
  ): Promise<boolean> {
    if (!found.cached || (JSON.parse(found.cached.body) as PreviewRecipe).digest !== digest)
      return false;
    const guard = new Headers();
    if (replaces === null) guard.set('If-None-Match', '*');
    else guard.set('If-Match', `"${replaces}"`);
    const written = await this.bucket.put(key(found.userId), bytes, {
      customMetadata: { digest },
      onlyIf: guard,
    });
    return written !== null;
  }
}
