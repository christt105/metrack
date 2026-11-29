/**
 * What the user wrote in the seasons of one ordering of a series other than the one they follow: how many seasons
 * carry a rating or a review, and how many tags there are in total. `episodeGroup` is null for the regular seasons.
 */
export interface SeasonOrderingNotice {
  episodeGroup: string | null;
  ratings: number;
  reviews: number;
  tags: number;
}
