<script setup lang="ts">
import { computed } from 'vue';
import type { WrappedGameOfYearCard } from '@metrack/domain';
import { useMessages } from '../../composables/useMessages';
import { wrappedItemArt } from '../../logic/wrappedItemArt';
import RatingBadge from '../RatingBadge.vue';
import WrappedBackdrop from './WrappedBackdrop.vue';

const messages = useMessages();
const props = defineProps<{ card: WrappedGameOfYearCard }>();
const t = computed(() => messages.wrapped.card.gameOfYear);
const game = computed(() => props.card.game);
</script>

<template>
  <section class="wc">
    <WrappedBackdrop :src="wrappedItemArt(game.item)" />
    <p class="wc-kicker gold">{{ t.kicker }}</p>
    <div class="wc-spacer"></div>
    <h2 class="wc-big word">{{ game.item.title }}</h2>
    <p v-if="game.reason === 'periodHours' && game.minutes !== null" class="wc-line">
      {{ t.periodHours(game.minutes) }}
    </p>
    <p v-else-if="game.reason === 'lifetimeHours' && game.minutes !== null" class="wc-line">
      {{ t.lifetimeHours(game.minutes) }}
    </p>
    <p v-else-if="game.reason === 'rating' || game.reason === 'finishedRating'" class="wc-line">
      {{ t[game.reason] }}
    </p>
    <p v-if="game.item.rating !== null" class="wc-mid">
      <RatingBadge :rating="game.item.rating" :size="28" />
    </p>
  </section>
</template>
