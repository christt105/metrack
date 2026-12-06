<script setup lang="ts">
import { computed } from 'vue';
import type { WrappedHabitsCard } from '@metrack/domain';
import { useMessages } from '../../composables/useMessages';
import WrappedRow from './WrappedRow.vue';

const messages = useMessages();
const props = defineProps<{ card: WrappedHabitsCard }>();
const t = computed(() => messages.wrapped.card.habits);
const weekday = computed(() => props.card.favouriteWeekday);
</script>

<template>
  <section class="wc">
    <p class="wc-kicker">{{ t.kicker }}</p>
    <div class="wc-spacer"></div>
    <template v-if="weekday !== null">
      <h2 class="wc-mid">{{ t.title(weekday) }}</h2>
      <p class="wc-line">{{ t.onDay(weekday, card.weekdays[weekday] ?? 0) }}</p>
    </template>
    <ul class="wc-rows">
      <WrappedRow v-if="card.streak" :label="t.streak" :value="t.streakDays(card.streak.days)" />
      <li v-if="card.streak" class="wc-line range">
        {{ t.streakRange(card.streak.start, card.streak.end) }}
      </li>
      <WrappedRow :label="t.active" :value="t.activeOf(card.activeDays, card.days)" />
    </ul>
  </section>
</template>

<style scoped>
.range {
  padding: var(--s-2) 0;
  list-style: none;
  font-size: var(--t-small);
}
</style>
