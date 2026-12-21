import type { PublicPreview } from '@metrack/site';
import type { PreviewRecipe } from './PreviewRecipe.js';

export const PREVIEW_STYLE_VERSION = 2;
export const PREVIEW_RECIPE_KEY = `profile-preview/${PREVIEW_STYLE_VERSION}`;
export const MAX_PREVIEW_BYTES = 307_200;

export async function previewRecipe(preview: PublicPreview): Promise<PreviewRecipe> {
  const hash = new Uint8Array(
    await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(JSON.stringify([PREVIEW_RECIPE_KEY, preview])),
    ),
  );
  const digest = Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return { digest, preview };
}
