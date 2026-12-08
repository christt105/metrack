import type { WrappedImageContent } from './WrappedImageContent.js';
import type { WrappedImageFormat } from './WrappedImageFormat.js';

/** The name of the PNG file, such as metrack-wrapped-2026-story.png. */
export function wrappedImageFileName(
  content: Pick<WrappedImageContent, 'fileName'>,
  format: WrappedImageFormat,
): string {
  return content.fileName + '-' + format + '.png';
}
