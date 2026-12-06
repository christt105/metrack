<script setup lang="ts">
import { computed } from 'vue';
import type { WrappedMonthCard } from '@metrack/domain';
import { useMessages } from '../../composables/useMessages';

const messages = useMessages();
const props = defineProps<{ card: WrappedMonthCard }>();
const t = computed(() => messages.wrapped.card.month);
const top = computed(() => Math.max(1, ...props.card.months.map((month) => month.count)));
</script>

<template>
  <section class="wc">
    <p class="wc-kicker">{{ t.kicker }}</p>
    <div class="wc-spacer"></div>
    <h2 class="wc-mid">{{ t.title(card.best.month) }}</h2>
    <p class="wc-line">{{ t.things(card.best.count) }}</p>
    <ol class="bars">
      <li
        v-for="month in card.months"
        :key="month.month"
        class="bar"
        :class="{ best: month.month === card.best.month }"
      >
        <span
          class="fill"
          :style="{ height: `${Math.max(4, (month.count / top) * 100)}%` }"
          role="img"
          :aria-label="t.bar(month.month, month.count)"
        ></span>
        <span class="initial" aria-hidden="true">{{ t.initial(month.month) }}</span>
      </li>
    </ol>
    <p v-if="card.recordDay" class="wc-line">
      {{ t.record(card.recordDay.date, card.recordDay.count) }}
    </p>
  </section>
</template>

<style scoped>
.bars {
  display: flex;
  align-items: stretch;
  gap: 4px;
  height: 150px;
  margin: var(--s-2) 0 0;
  padding: 0;
  list-style: none;
}

.bar {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: flex-end;
  gap: 4px;
  min-width: 0;
}

.fill {
  display: block;
  border-radius: 4px 4px 0 0;
  background: var(--surface-highest);
}

.best .fill {
  background: var(--primary);
}

.initial {
  color: var(--muted);
  font-size: 11px;
  text-align: center;
}

@media (prefers-reduced-motion: no-preference) {
  .fill {
    animation: grow 600ms var(--ease-enter) both;
    transform-origin: bottom;
  }

  @keyframes grow {
    from {
      transform: scaleY(0);
    }
  }
}
</style>
