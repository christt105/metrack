import type { PreviewRecipe } from './PreviewRecipe.js';

export interface PreviewRenderJob extends PreviewRecipe {
  replaces: string | null;
}
