<script setup lang="ts">
import type { Component } from 'vue';
import type { WrappedCard } from '@metrack/domain';
import './wrapped.css';
import WrappedBestCard from './WrappedBestCard.vue';
import WrappedBingeCard from './WrappedBingeCard.vue';
import WrappedBooksCard from './WrappedBooksCard.vue';
import WrappedClosingCard from './WrappedClosingCard.vue';
import WrappedComparisonCard from './WrappedComparisonCard.vue';
import WrappedGameAchievementsCard from './WrappedGameAchievementsCard.vue';
import WrappedGameOfYearCard from './WrappedGameOfYearCard.vue';
import WrappedGamesPlayedCard from './WrappedGamesPlayedCard.vue';
import WrappedGameTasteCard from './WrappedGameTasteCard.vue';
import WrappedGenresCard from './WrappedGenresCard.vue';
import WrappedHabitsCard from './WrappedHabitsCard.vue';
import WrappedIntroCard from './WrappedIntroCard.vue';
import WrappedKeptUpCard from './WrappedKeptUpCard.vue';
import WrappedMonthCard from './WrappedMonthCard.vue';
import WrappedMoviesCard from './WrappedMoviesCard.vue';
import WrappedThinCard from './WrappedThinCard.vue';
import WrappedTimeCard from './WrappedTimeCard.vue';
import WrappedTotalsCard from './WrappedTotalsCard.vue';
import WrappedWritingCard from './WrappedWritingCard.vue';

const COMPONENTS: Record<WrappedCard['kind'], Component> = {
  intro: WrappedIntroCard,
  time: WrappedTimeCard,
  totals: WrappedTotalsCard,
  month: WrappedMonthCard,
  habits: WrappedHabitsCard,
  genres: WrappedGenresCard,
  binge: WrappedBingeCard,
  keptUp: WrappedKeptUpCard,
  best: WrappedBestCard,
  movies: WrappedMoviesCard,
  gameOfYear: WrappedGameOfYearCard,
  gamesPlayed: WrappedGamesPlayedCard,
  gameAchievements: WrappedGameAchievementsCard,
  gameTaste: WrappedGameTasteCard,
  books: WrappedBooksCard,
  writing: WrappedWritingCard,
  comparison: WrappedComparisonCard,
  thin: WrappedThinCard,
  closing: WrappedClosingCard,
};

defineProps<{ card: WrappedCard }>();
</script>

<template>
  <component :is="COMPONENTS[card.kind]" :card="card" />
</template>
