/** What the silence check needs to know, read in one query. */
export interface ConnectorSilenceState {
  /** The newest time any `connector` token was used (its creation when never used); null when there is none. */
  lastSeenAt: string | null;
  /** When the owner was warned about the silence that still stands; null when no warning stands. */
  alertedAt: string | null;
}
