import type { PublicPreview } from '@metrack/site';
import type { PreviewImage } from './PreviewImage.js';
import type { PublicRenderLookup } from './PublicRenderLookup.js';

export interface PreviewImageSource {
  read(
    found: PublicRenderLookup,
    load: () => Promise<PublicPreview>,
  ): Promise<PreviewImage | undefined>;
}
