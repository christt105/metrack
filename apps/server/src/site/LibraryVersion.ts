/** What one user's library list depends on: their own data and the shared catalog rows. */
export interface LibraryVersion {
  /** The user's content version. */
  user: number;
  /** The catalog version, shared by every user. */
  catalog: number;
}
