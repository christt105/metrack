/** What a provider says about when a movie premieres, in one look. Either date is null while the provider has none. */
export interface MovieDateObservation {
  /** Earliest theatrical release in any country. Null while the only date is the provider's general one, which may be a placeholder. */
  officialDate: string | null;
  /** Earliest theatrical release in Spain. */
  spainDate: string | null;
}
