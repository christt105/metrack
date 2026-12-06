const GROUPS: Record<string, string> = {
  'action & adventure': 'action-adventure',
  action: 'action-adventure',
  adventure: 'action-adventure',
  acción: 'action-adventure',
  aventura: 'action-adventure',
  'sci-fi & fantasy': 'sci-fi-fantasy',
  'science fiction': 'sci-fi-fantasy',
  fantasy: 'sci-fi-fantasy',
  'ciencia ficción': 'sci-fi-fantasy',
  fantasía: 'sci-fi-fantasy',
  'war & politics': 'war-politics',
  war: 'war-politics',
  bélica: 'war-politics',
};

/** The slug a TMDB genre counts under: the movie and series names of the same group share one, any other genre is slugged from its name (lower case, without accents, words joined by `-`, or the lower-case name when nothing is left). */
export function genreKey(name: string): string {
  const lower = name.trim().toLowerCase();
  const slug = lower
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return GROUPS[lower] ?? (slug || lower);
}
