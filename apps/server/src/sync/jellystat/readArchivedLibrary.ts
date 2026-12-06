import type { ArchivedLibrary, LibrarySeason, LibrarySeries } from '@metrack/domain';
import { ticksToSeconds } from '../jellyfin/ticksToSeconds.js';
import type { SqlQuery } from './SqlQuery.js';

/**
 * Jellystat keeps the rows of the items that left the Jellyfin library with `archived` set. `EpisodeId` is the
 * Jellyfin id the playback refers to; the season number falls back to the archived season row.
 */
const EPISODES = `
  SELECT e."EpisodeId" AS id,
         e."Name" AS name,
         e."IndexNumber" AS number,
         COALESCE(e."ParentIndexNumber", s."IndexNumber") AS season_number,
         e."SeasonId" AS season_id,
         e."SeasonName" AS season_name,
         e."PremiereDate" AS air_date,
         e."RunTimeTicks" AS ticks,
         e."SeriesId" AS series_id,
         COALESCE(i."Name", e."SeriesName") AS series_name,
         i."ProductionYear" AS year
  FROM jf_library_episodes e
  LEFT JOIN jf_library_seasons s ON s."Id" = e."SeasonId"
  LEFT JOIN jf_library_items i ON i."Id" = e."SeriesId"
  WHERE e.archived = true AND e."SeriesId" IS NOT NULL
  ORDER BY e."SeriesId", season_number, e."IndexNumber"`;
const MOVIES = `
  SELECT "Id" AS id, "Name" AS name, "ProductionYear" AS year, "RunTimeTicks" AS ticks
  FROM jf_library_items
  WHERE archived = true AND "Type" = 'Movie'`;

function numberOf(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value);
}

function dateOf(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return new Date(value as string | Date).toISOString().slice(0, 10);
}

/** Reads the archived movies and episodes, the episodes grouped by series and season. Read-only. */
export async function readArchivedLibrary(db: SqlQuery): Promise<ArchivedLibrary> {
  const [episodes, movies] = await Promise.all([db.query(EPISODES, []), db.query(MOVIES, [])]);
  const series = new Map<string, LibrarySeries>();
  const seasons = new Map<string, LibrarySeason>();
  for (const row of episodes.rows) {
    const seasonNumber = numberOf(row.season_number);
    if (seasonNumber === null) continue;
    const seriesId = String(row.series_id);
    let item = series.get(seriesId);
    if (!item) {
      item = {
        jellyfinId: seriesId,
        title: row.series_name === null ? '' : String(row.series_name),
        year: numberOf(row.year),
        tmdbId: null,
        tvdbId: null,
        seasons: [],
      };
      series.set(seriesId, item);
    }
    const seasonId = row.season_id === null ? `${seriesId}:${seasonNumber}` : String(row.season_id);
    let season = seasons.get(seasonId);
    if (!season) {
      season = {
        jellyfinId: seasonId,
        number: seasonNumber,
        title: row.season_name === null ? null : String(row.season_name),
        episodes: [],
      };
      seasons.set(seasonId, season);
      item.seasons.push(season);
    }
    season.episodes.push({
      jellyfinId: String(row.id),
      number: numberOf(row.number),
      name: row.name === null ? null : String(row.name),
      airDate: dateOf(row.air_date),
      runtimeSeconds: ticksToSeconds(numberOf(row.ticks)),
      available: false,
      tvdbId: null,
      tmdbId: null,
      archived: true,
    });
  }
  return {
    movies: movies.rows.map((row) => ({
      jellyfinId: String(row.id),
      title: row.name === null ? '' : String(row.name),
      year: numberOf(row.year),
      tmdbId: null,
      runtimeSeconds: ticksToSeconds(numberOf(row.ticks)),
    })),
    series: [...series.values()],
  };
}
