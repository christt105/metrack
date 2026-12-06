/** The item with `id` added to the ids whose playback counts for it, unless it is the item's own or already there. */
export function withAlternateId<T extends { jellyfinId: string; alternateIds?: readonly string[] }>(
  item: T,
  id: string,
): T {
  const known = item.alternateIds ?? [];
  return id === item.jellyfinId || known.includes(id)
    ? item
    : { ...item, alternateIds: [...known, id] };
}
