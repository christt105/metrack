import type { HardcoverImage } from './HardcoverImage.js';
import type { HardcoverSiblingEdition } from './HardcoverSiblingEdition.js';

export interface HardcoverBook {
  id: number;
  image: HardcoverImage | null;
  editions: HardcoverSiblingEdition[] | null;
}
