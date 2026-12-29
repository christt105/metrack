import type { Episode, ImportedSeason, Season } from '@metrack/domain';

/** A season whose stored episodes were read, with what the import brings for it. */
export interface ReadySeason {
  wanted: ImportedSeason;
  season: Season;
  episodes: readonly Episode[];
}
