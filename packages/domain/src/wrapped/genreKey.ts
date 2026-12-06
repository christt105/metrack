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

/** The key a TMDB genre counts under: the movie and series names of the same group share one, any other genre keeps its trimmed name. */
export function genreKey(name: string): string {
  const trimmed = name.trim();
  return GROUPS[trimmed.toLowerCase()] ?? trimmed;
}
