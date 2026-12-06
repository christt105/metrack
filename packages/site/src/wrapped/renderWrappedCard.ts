import type { WrappedCard } from '@metrack/domain';
import type { WrappedContext } from './WrappedContext.js';
import { renderBestCard } from './cards/renderBestCard.js';
import { renderBingeCard } from './cards/renderBingeCard.js';
import { renderBooksCard } from './cards/renderBooksCard.js';
import { renderClosingCard } from './cards/renderClosingCard.js';
import { renderComparisonCard } from './cards/renderComparisonCard.js';
import { renderGameAchievementsCard } from './cards/renderGameAchievementsCard.js';
import { renderGameOfYearCard } from './cards/renderGameOfYearCard.js';
import { renderGamesPlayedCard } from './cards/renderGamesPlayedCard.js';
import { renderGameTasteCard } from './cards/renderGameTasteCard.js';
import { renderGenresCard } from './cards/renderGenresCard.js';
import { renderHabitsCard } from './cards/renderHabitsCard.js';
import { renderIntroCard } from './cards/renderIntroCard.js';
import { renderKeptUpCard } from './cards/renderKeptUpCard.js';
import { renderMonthCard } from './cards/renderMonthCard.js';
import { renderMoviesCard } from './cards/renderMoviesCard.js';
import { renderThinCard } from './cards/renderThinCard.js';
import { renderTimeCard } from './cards/renderTimeCard.js';
import { renderTotalsCard } from './cards/renderTotalsCard.js';
import { renderWritingCard } from './cards/renderWritingCard.js';

/** One card of the summary as HTML. */
export function renderWrappedCard(
  card: WrappedCard,
  context: WrappedContext,
  name: string,
): string {
  switch (card.kind) {
    case 'intro':
      return renderIntroCard(card, context, name);
    case 'time':
      return renderTimeCard(card, context);
    case 'totals':
      return renderTotalsCard(card, context);
    case 'month':
      return renderMonthCard(card, context);
    case 'habits':
      return renderHabitsCard(card, context);
    case 'genres':
      return renderGenresCard(card, context);
    case 'binge':
      return renderBingeCard(card, context);
    case 'keptUp':
      return renderKeptUpCard(card, context);
    case 'best':
      return renderBestCard(card, context);
    case 'movies':
      return renderMoviesCard(card, context);
    case 'gameOfYear':
      return renderGameOfYearCard(card, context);
    case 'gamesPlayed':
      return renderGamesPlayedCard(card, context);
    case 'gameAchievements':
      return renderGameAchievementsCard(card, context);
    case 'gameTaste':
      return renderGameTasteCard(card, context);
    case 'books':
      return renderBooksCard(card, context);
    case 'writing':
      return renderWritingCard(card, context);
    case 'comparison':
      return renderComparisonCard(card, context);
    case 'thin':
      return renderThinCard(card, context);
    case 'closing':
      return renderClosingCard(card, context);
  }
}
