import type { Language } from '@metrack/domain';
import type { CommunityPushTexts } from './CommunityPushTexts.js';

/** The notifications of the community in every language of the interface. */
export const COMMUNITY_PUSH_TEXTS: Record<Language, CommunityPushTexts> = {
  es: {
    list: (parts) => new Intl.ListFormat('es').format(parts),
    news: (names) => `Novedades de ${names}`,
    morePeople: (count) => `${count} más`,
    severalPeople: 'Toca para ver su actividad.',
    watchedRange: (first, last, title) => `vio ${first} a ${last} de ${title}`,
    watchedEpisode: (episode, title) => `vio ${episode} de ${title}`,
    watchedCount: (count, title) =>
      `vio ${count} ${count === 1 ? 'episodio' : 'episodios'} de ${title}`,
    finished: (collection, title, season) => {
      if (season !== null) return `terminó la temporada ${season}${title ? ` de ${title}` : ''}`;
      const verb = collection === 'movie' ? 'vio' : collection === 'book' ? 'leyó' : 'terminó';
      return `${verb} ${title}`;
    },
    reviewed: (collection, title, season) => {
      if (season !== null) return `reseñó la temporada ${season}${title ? ` de ${title}` : ''}`;
      if (title) return `reseñó ${title}`;
      return collection === 'movie' || collection === 'series' ? 'la reseñó' : 'lo reseñó';
    },
    moreTitles: (count) => `${count} ${count === 1 ? 'título' : 'títulos'} más`,
    season: (series, number) => `${series}, temporada ${number}`,
    commented: (name, title) => `${name} comentó tu reseña de ${title}`,
    commentedThread: (name, title, owner) =>
      owner === null
        ? `${name} comentó su reseña de ${title}`
        : `${name} comentó la reseña de ${title} de ${owner}`,
    reacted: (name, glyph, title) => `${name} reaccionó con ${glyph} a tu reseña de ${title}`,
    reactedBody: 'Toca para ver la ficha.',
    quote: (text) => `«${text}»`,
    feedback: 'Comentarios y reacciones',
    comments: (count) => `${count} ${count === 1 ? 'comentario' : 'comentarios'}`,
    reactions: (count) => `${count} ${count === 1 ? 'reacción' : 'reacciones'}`,
    onYours: (what, title) =>
      title === null ? `${what} en tus fichas` : `${what} en tu ficha de ${title}`,
    onOthers: (what, title) =>
      title === null ? `${what} en fichas que comentaste` : `${what} en la ficha de ${title}`,
  },
  en: {
    list: (parts) => new Intl.ListFormat('en').format(parts),
    news: (names) => `News from ${names}`,
    morePeople: (count) => `${count} more`,
    severalPeople: 'Tap to see their activity.',
    watchedRange: (first, last, title) => `watched ${first} to ${last} of ${title}`,
    watchedEpisode: (episode, title) => `watched ${episode} of ${title}`,
    watchedCount: (count, title) =>
      `watched ${count} ${count === 1 ? 'episode' : 'episodes'} of ${title}`,
    finished: (collection, title, season) => {
      if (season !== null) return `finished season ${season}${title ? ` of ${title}` : ''}`;
      const verb = collection === 'movie' ? 'watched' : collection === 'book' ? 'read' : 'finished';
      return `${verb} ${title}`;
    },
    reviewed: (_collection, title, season) => {
      if (season !== null) return `reviewed season ${season}${title ? ` of ${title}` : ''}`;
      return title ? `reviewed ${title}` : 'reviewed it';
    },
    moreTitles: (count) => `${count} more ${count === 1 ? 'title' : 'titles'}`,
    season: (series, number) => `${series}, season ${number}`,
    commented: (name, title) => `${name} commented on your review of ${title}`,
    commentedThread: (name, title, owner) =>
      owner === null
        ? `${name} commented on their review of ${title}`
        : `${name} commented on ${owner}'s review of ${title}`,
    reacted: (name, glyph, title) => `${name} reacted with ${glyph} to your review of ${title}`,
    reactedBody: 'Tap to see the entry.',
    quote: (text) => `“${text}”`,
    feedback: 'Comments and reactions',
    comments: (count) => `${count} ${count === 1 ? 'comment' : 'comments'}`,
    reactions: (count) => `${count} ${count === 1 ? 'reaction' : 'reactions'}`,
    onYours: (what, title) =>
      title === null ? `${what} on your entries` : `${what} on your entry of ${title}`,
    onOthers: (what, title) =>
      title === null ? `${what} on entries you commented on` : `${what} on the entry of ${title}`,
  },
};
