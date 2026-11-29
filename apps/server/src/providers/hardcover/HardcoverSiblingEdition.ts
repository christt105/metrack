import type { HardcoverImage } from './HardcoverImage.js';
import type { HardcoverLanguage } from './HardcoverLanguage.js';

export interface HardcoverSiblingEdition {
  id: number;
  language: HardcoverLanguage | null;
  image: HardcoverImage | null;
}
