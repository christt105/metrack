import type { IgdbImage } from './IgdbImage.js';

/** The images of an IGDB `games` record: its cover, its key art and its screenshots. */
export interface IgdbGameImages {
  id: number;
  cover?: IgdbImage;
  artworks?: IgdbImage[];
  screenshots?: IgdbImage[];
}
