import type { ImageDisplay } from '@metrack/domain';

/** Who the image is about and where its pictures load from. imageSrc turns a stored reference into an address the page can draw, or null. */
export interface WrappedImageContentOptions {
  name: string;
  address: string | null;
  imageSrc: (ref: string | null, display: ImageDisplay) => string | null;
}
