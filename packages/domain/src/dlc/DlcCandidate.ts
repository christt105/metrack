/** A game of the library linked to a base game, as far as matching it to an achievement group needs. */
export interface DlcCandidate {
  id: number;
  title: string;
  steamAppId: string | null;
}
