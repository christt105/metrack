/**
 * Why `game` cannot be linked to `parent` as its DLC, or null when it can. Links are one level deep: a base game is
 * not a DLC itself and a DLC has no DLC of its own. `hasDlcs` tells whether some game is already linked to `game`.
 */
export function parentLinkProblem(
  game: { id: number; parentId: number | null },
  parent: { id: number; parentId: number | null } | undefined,
  hasDlcs: boolean,
): 'self' | 'missing' | 'nested' | 'has_dlcs' | null {
  if (!parent) return 'missing';
  if (parent.id === game.id) return 'self';
  if (parent.parentId !== null) return 'nested';
  if (hasDlcs) return 'has_dlcs';
  return null;
}
