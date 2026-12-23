/**
 * How far someone is in a series: `watching` with aired episodes left, `caughtUp` with everything aired watched and
 * more to come, `finished` with everything watched and nothing more known to come, `paused` or `dropped` as they
 * left their last season.
 */
export type SeriesProgressState = 'watching' | 'caughtUp' | 'finished' | 'paused' | 'dropped';
