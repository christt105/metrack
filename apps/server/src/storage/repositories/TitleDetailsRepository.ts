import type { MissingTitleDetails } from './MissingTitleDetails.js';
import type { TitleDetails } from './TitleDetails.js';

/** The backfilled details of the shared movie and series catalog; not scoped to a user. */
export interface TitleDetailsRepository {
  /**
   * The catalog titles with a TMDB id that lack a detail, movies first, lowest id first: movies without a running
   * time or an original language, series without an original language.
   */
  listMissing(limit: number): Promise<MissingTitleDetails[]>;
  set(type: MissingTitleDetails['type'], id: number, details: TitleDetails): Promise<void>;
}
