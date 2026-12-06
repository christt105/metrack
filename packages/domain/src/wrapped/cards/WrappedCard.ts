import type { WrappedIntroCard } from './WrappedIntroCard.js';
import type { WrappedTimeCard } from './WrappedTimeCard.js';
import type { WrappedTotalsCard } from './WrappedTotalsCard.js';
import type { WrappedMonthCard } from './WrappedMonthCard.js';
import type { WrappedHabitsCard } from './WrappedHabitsCard.js';
import type { WrappedGenresCard } from './WrappedGenresCard.js';
import type { WrappedBingeCard } from './WrappedBingeCard.js';
import type { WrappedKeptUpCard } from './WrappedKeptUpCard.js';
import type { WrappedBestCard } from './WrappedBestCard.js';
import type { WrappedMoviesCard } from './WrappedMoviesCard.js';
import type { WrappedGameOfYearCard } from './WrappedGameOfYearCard.js';
import type { WrappedGamesPlayedCard } from './WrappedGamesPlayedCard.js';
import type { WrappedGameAchievementsCard } from './WrappedGameAchievementsCard.js';
import type { WrappedGameTasteCard } from './WrappedGameTasteCard.js';
import type { WrappedBooksCard } from './WrappedBooksCard.js';
import type { WrappedWritingCard } from './WrappedWritingCard.js';
import type { WrappedComparisonCard } from './WrappedComparisonCard.js';
import type { WrappedThinCard } from './WrappedThinCard.js';
import type { WrappedClosingCard } from './WrappedClosingCard.js';

/** One card of a yearly summary, told apart by `kind`. */
export type WrappedCard =
  | WrappedIntroCard
  | WrappedTimeCard
  | WrappedTotalsCard
  | WrappedMonthCard
  | WrappedHabitsCard
  | WrappedGenresCard
  | WrappedBingeCard
  | WrappedKeptUpCard
  | WrappedBestCard
  | WrappedMoviesCard
  | WrappedGameOfYearCard
  | WrappedGamesPlayedCard
  | WrappedGameAchievementsCard
  | WrappedGameTasteCard
  | WrappedBooksCard
  | WrappedWritingCard
  | WrappedComparisonCard
  | WrappedThinCard
  | WrappedClosingCard;
