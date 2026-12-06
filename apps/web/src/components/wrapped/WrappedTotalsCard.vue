<script setup lang="ts">
import { computed } from 'vue';
import type { WrappedTotals, WrappedTotalsCard } from '@metrack/domain';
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
  'rewatches',
];

const messages = useMessages();
const props = defineProps<{ card: WrappedTotalsCard }>();
const t = computed(() => messages.wrapped.card.totals);
const rows = computed(() => KEYS.filter((key) => props.card.totals[key] > 0));
</script>

<template>
  <section class="wc">
    <p class="wc-kicker">{{ t.kicker }}</p>
    <div class="wc-spacer"></div>
    <ul class="wc-rows">
      <WrappedRow
        v-for="key in rows"
        :key="key"
        :label="t[key]"
        :value="t.value(card.totals[key])"
      />
    </ul>
    <p v-if="card.mostEpisodes" class="wc-line">
      {{
        t.mostEpisodes(
          wrappedItemTitle(card.mostEpisodes.item, messages),
          card.mostEpisodes.episodes,
        )
      }}
    </p>
  </section>
</template>
