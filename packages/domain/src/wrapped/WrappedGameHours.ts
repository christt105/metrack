/**
 * Hours of the games played in a period. `periodMinutes` is the playtime placed in the period: the rises of the Steam playtime snapshots and the time entries that fall in its summary year (see `wrappedGameTime`); null when no game has any, so the period's playtime is unknown. `lifetimeMinutes` is the lifetime playtime of the same games, never to be shown as time in the period; null when none has any.
 */
export interface WrappedGameHours {
  periodMinutes: number | null;
  lifetimeMinutes: number | null;
}
