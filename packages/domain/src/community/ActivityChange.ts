import type { ActivityKind } from './ActivityKind.js';

export interface ActivityChange {
  kind: ActivityKind;
  day: string | null;
  updateOnly?: true;
  value: { episodeCount: number; episodes: number[] } | null;
}
