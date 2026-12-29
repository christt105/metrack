/** The seasons whose numbering or dates do not line up between two episode lists. */
export interface ShiftedSeasons {
  source: ReadonlySet<number>;
  target: ReadonlySet<number>;
}
