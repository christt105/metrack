/**
 * Steam hours of the games played in a period. `periodMinutes` is the playtime in the period, from the monthly snapshots of the month before it and its last month; null when they do not cover it. `lifetimeMinutes` is the lifetime playtime of the same games, never to be shown as time in the period; null when none has any.
 */
export interface WrappedGameHours {
  periodMinutes: number | null;
  lifetimeMinutes: number | null;
}
