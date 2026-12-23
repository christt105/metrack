import type { ReactionCounts, ReactionEmoji } from '@metrack/domain';

/** The counts once the viewer's only reaction goes from `from` to `to`; null is no reaction. */
export function toggleReaction(
  counts: ReactionCounts,
  from: ReactionEmoji | null,
  to: ReactionEmoji | null,
): ReactionCounts {
  const next = { ...counts };
  if (from) next[from] = Math.max(0, (next[from] ?? 0) - 1);
  if (to) next[to] = (next[to] ?? 0) + 1;
  return next;
}
