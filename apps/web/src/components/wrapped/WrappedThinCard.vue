<script setup lang="ts">
import { computed } from 'vue';
import type { WrappedThinCard, WrappedTotals } from '@metrack/domain';
import { useMessages } from '../../composables/useMessages';
import { wrappedItemTitle } from '../../logic/wrappedItemTitle';
import WrappedRow from './WrappedRow.vue';

const KEYS: (keyof WrappedTotals)[] = [
  'movies',
  'episodes',
  'seasonsFinished',
  'gamesFinished',
  'books',
  'reviews',
];

const messages = useMessages();
const props = defineProps<{ card: WrappedThinCard }>();
const t = computed(() => messages.wrapped.card.thin);
const totals = computed(() => messages.wrapped.card.totals);
const rows = computed(() => KEYS.filter((key) => props.card.totals[key] > 0));
</script>

<template>
  <section class="wc">
    <p class="wc-kicker">{{ t.kicker }}</p>
    <div class="wc-spacer"></div>
    <h2 class="wc-mid">{{ t.title }}</h2>
    <ul class="wc-rows">
      <WrappedRow
        v-for="key in rows"
        :key="key"
        :label="totals[key]"
        :value="totals.value(card.totals[key])"
      />
    </ul>
    <p v-if="card.playedCount > 0" class="wc-line">{{ t.games(card.playedCount) }}</p>
    <p v-if="card.minutes > 0" class="wc-line">{{ t.time(card.minutes) }}</p>
    <p v-if="card.first" class="wc-line">
      {{ t.first }}: <b>{{ wrappedItemTitle(card.first.item, messages) }}</b>
    </p>
    <p v-if="card.last && card.last.item.id !== card.first?.item.id" class="wc-line">
      {{ t.last }}: <b>{{ wrappedItemTitle(card.last.item, messages) }}</b>
    </p>
  </section>
</template>
