<script setup lang="ts">
import { computed } from 'vue';
import type { WrappedComparisonCard, WrappedTotals } from '@metrack/domain';
import { useMessages } from '../../composables/useMessages';

type Key = Exclude<keyof WrappedTotals, 'rewatches' | 'reviews'>;
const KEYS: Key[] = ['movies', 'seasonsFinished', 'episodes', 'gamesFinished', 'books'];

const messages = useMessages();
const props = defineProps<{ card: WrappedComparisonCard }>();
const t = computed(() => messages.wrapped.card.comparison);

interface Line {
  key: string;
  label: string;
  before: string;
  now: string;
  trend: 'up' | 'down' | 'same';
}

const lines = computed<Line[]>(() => {
  const out: Line[] = [];
  const trend = (before: number, now: number): Line['trend'] =>
    now > before ? 'up' : now < before ? 'down' : 'same';
  for (const key of KEYS) {
    const before = props.card.previous.totals[key];
    const now = props.card.totals[key];
    if (before === 0 && now === 0) continue;
    out.push({
      key,
      label: t.value[key],
      before: t.value.value(before),
      now: t.value.value(now),
      trend: trend(before, now),
    });
  }
  const before = props.card.previous.minutes;
  const now = props.card.minutes;
  if (before > 0 || now > 0) {
    out.push({
      key: 'hours',
      label: t.value.hours,
      before: t.value.hoursValue(before),
      now: t.value.hoursValue(now),
      trend: trend(before, now),
    });
  }
  return out;
});
</script>

<template>
  <section class="wc">
    <p class="wc-kicker">{{ t.kicker(card.previous.year) }}</p>
    <div class="wc-spacer"></div>
    <ul class="wc-rows">
      <li v-for="line in lines" :key="line.key" class="wc-row">
        <span>{{ line.label }}</span>
        <b :class="line.trend">
          {{ line.before }} → {{ line.now }}
          <span v-if="line.trend !== 'same'" class="visually-hidden">
            {{ line.trend === 'up' ? t.up : t.down }}
          </span>
        </b>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.up {
  color: var(--success);
}

.down {
  color: var(--danger);
}
</style>
