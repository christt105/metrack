export function hasAnimeTag(tags: readonly string[]): boolean {
  return tags.some((tag) => tag.trim().toLowerCase() === 'anime');
}
