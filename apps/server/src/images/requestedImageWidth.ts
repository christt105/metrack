import { parseImageVariantWidth, type ImageVariantWidth } from '@metrack/domain';

/**
 * The variant width a `w` query value asks for: undefined when it is absent, `null` when it is present but is not
 * one of the stored widths.
 */
export function requestedImageWidth(value: unknown): ImageVariantWidth | undefined | null {
  if (value === undefined) return undefined;
  return (typeof value === 'string' ? parseImageVariantWidth(value) : undefined) ?? null;
}
