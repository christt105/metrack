import type { OrderedEpisode } from '../sync/OrderedEpisode.js';

/** A TMDB episode as an import compares it with the list of another service. */
export interface ImportEpisode extends OrderedEpisode {
  /** The title in English, the language TVmaze has them in. Only for comparing, never shown. */
  title: string | null;
}
