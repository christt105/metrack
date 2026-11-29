/** An artwork record of TheTVDB API v4. `type` is an id from `/artwork/types`; `language` is ISO 639-3. */
export interface TvdbArtwork {
  id: number;
  image: string;
  thumbnail?: string | null;
  language?: string | null;
  score?: number | null;
  type: number;
  width?: number | null;
  height?: number | null;
  includesText?: boolean;
}
