<script setup lang="ts">
import { computed } from 'vue';
import type { WrappedGamesPlayedCard } from '@metrack/domain';
import { useMessages } from '../../composables/useMessages';
import { wrappedItemArt } from '../../logic/wrappedItemArt';
import WrappedBackdrop from './WrappedBackdrop.vue';
import WrappedDatedList from './WrappedDatedList.vue';
import WrappedRow from './WrappedRow.vue';

const messages = useMessages();
const props = defineProps<{ card: WrappedGamesPlayedCard }>();
const t = computed(() => messages.wrapped.card.gamesPlayed);
const art = computed(() => {
  const first = props.card.played[0]?.item ?? props.card.finished[0]?.item;
  return first ? wrappedItemArt(first) : null;
});
</script>

<template>
  <section class="wc">
    <WrappedBackdrop :src="art" />
    <p class="wc-kicker">{{ t.kicker }}</p>
    <div class="wc-spacer"></div>
    <p class="wc-big">{{ messages.wrapped.num(card.playedCount) }}</p>
    <p class="wc-mid">{{ t.unit(card.playedCount) }}</p>
    <p v-if="card.started > 0" class="wc-line">{{ t.started(card.started) }}</p>
    <p v-if="card.hours.periodMinutes !== null" class="wc-line">
      {{ t.periodHours(card.hours.periodMinutes) }}
    </p>
    <p v-else-if="card.hours.lifetimeMinutes !== null" class="wc-line">
      {{ t.lifetimeHours(card.hours.lifetimeMinutes) }}
    </p>
    <template v-if="card.finished.length > 0">
      <p class="wc-line">{{ t.finished }}</p>
      <WrappedDatedList :entries="card.finished.slice(0, 4)" :date-label="t.date" />
    </template>
    <ul v-else class="wc-rows">
      <WrappedRow
        v-for="game in card.played.slice(0, 3)"
        :key="game.item.id"
        :label="game.item.title"
        :value="t.hours(game.periodMinutes ?? game.lifetimeMinutes ?? 0)"
      />
    </ul>
  </section>
</template>
