<script setup lang="ts">
import { computed } from 'vue';
import type { WrappedTimeCard } from '@metrack/domain';
import { useMessages } from '../../composables/useMessages';
import WrappedRow from './WrappedRow.vue';

const messages = useMessages();
defineProps<{ card: WrappedTimeCard }>();
const t = computed(() => messages.wrapped.card.time);
</script>

<template>
  <section class="wc">
    <p class="wc-kicker">{{ t.kicker }}</p>
    <div class="wc-spacer"></div>
    <p class="wc-big">{{ t.hours(card.minutes) }}</p>
    <p v-if="t.days(card.minutes)" class="wc-line">{{ t.days(card.minutes) }}</p>
    <ul class="wc-rows">
      <WrappedRow
        v-if="card.movies.minutes > 0"
        :label="t.movies"
        :value="t.hours(card.movies.minutes)"
      />
      <WrappedRow
        v-if="card.episodes.minutes > 0"
        :label="t.episodes"
        :value="t.hours(card.episodes.minutes)"
      />
      <WrappedRow v-if="card.books > 0" :label="t.books" :value="t.hours(card.books)" />
      <WrappedRow v-if="card.games !== null" :label="t.games" :value="t.hours(card.games)" />
      <WrappedRow
        v-if="card.lifetimeGames !== null"
        :label="t.lifetimeGames"
        :value="t.hours(card.lifetimeGames)"
      />
    </ul>
    <p v-if="card.missingRuntime > 0" class="wc-note">{{ t.missing(card.missingRuntime) }}</p>
  </section>
</template>
