import type { HardcoverBook } from './HardcoverBook.js';
import type { HardcoverImage } from './HardcoverImage.js';
import type { HardcoverLanguage } from './HardcoverLanguage.js';

export interface HardcoverEdition {
  id: number;
  language: HardcoverLanguage | null;
  image: HardcoverImage | null;
  book: HardcoverBook | null;
}
