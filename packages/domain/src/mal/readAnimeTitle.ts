import type { AnimeName } from './AnimeName.js';

const PART = /[\s:,-]*\b(?:part|cour)\s+(?:\d+|i{1,3})\s*$/i;
const SEASON = /[\s:,-]*\b(?:season\s+(\d{1,2})|(\d{1,2})(?:st|nd|rd|th)\s+season)\s*$/i;

/**
 * The name of the series behind a MyAnimeList title and the season it names: `Some Title 2nd Season` is season 2 of
 * `Some Title`. A title that ends in a part of a season keeps `partial`, since the part does not say its episodes.
 */
export function readAnimeTitle(title: string): AnimeName {
  const whole = title.replace(PART, '');
  const season = SEASON.exec(whole);
  const name = (season ? whole.slice(0, season.index) : whole).trim();
  return {
    name: name === '' ? title : name,
    season: season ? Number(season[1] ?? season[2]) : null,
    partial: whole !== title,
  };
}
