import type { Language } from '@metrack/domain';
import type { ReviewAlertTexts } from './ReviewAlertTexts.js';

/** The notifications about titles pending review in every language of the interface. */
export const REVIEW_ALERT_TEXTS: Record<Language, ReviewAlertTexts> = {
  es: {
    title: (name) => `Por reseñar: ${name}`,
    body: 'Toca para ponerle nota y reseña.',
    season: (series, number) => `${series}, temporada ${number}`,
    summary: (count) => `${count} títulos por reseñar`,
    summaryBody: 'Toca para verlos en la biblioteca.',
    publish: 'Publicar sin reseña',
  },
  en: {
    title: (name) => `To review: ${name}`,
    body: 'Tap to rate and review it.',
    season: (series, number) => `${series}, season ${number}`,
    summary: (count) => `${count} titles to review`,
    summaryBody: 'Tap to see them in the library.',
    publish: 'Publish without review',
  },
};
