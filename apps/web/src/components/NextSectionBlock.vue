<script setup lang="ts">
import { computed } from 'vue';
import type { NextEpisodeRow } from '@metrack/domain';
import { useMessages } from '../composables/useMessages';
import type { NextSection } from '../logic/NextSection';
import NextRow from './NextRow.vue';

const messages = useMessages();
const props = defineProps<{
  section: NextSection;
  titled: boolean;
  busy: ReadonlySet<number>;
  staleDays: number | null;
  open: boolean;
}>();
const emit = defineEmits<{
  mark: [row: NextEpisodeRow];
  skip: [row: NextEpisodeRow];
  restart: [row: NextEpisodeRow];
  hide: [row: NextEpisodeRow];
  pin: [row: NextEpisodeRow];
  unpin: [row: NextEpisodeRow];
  toggle: [open: boolean];
}>();

const stale = computed(() => props.section.group === 'stale');
const title = computed(() =>
  stale.value
    ? messages.next.staleTitle(props.section.rows.length)
    : messages.next.sections[props.section.group],
);

function onToggle(event: Event): void {
  const open = (event.target as HTMLDetailsElement).open;
  if (open !== props.open) emit('toggle', open);
}
</script>

<template>
  <details v-if="stale" class="section stale" data-section="stale" :open="open" @toggle="onToggle">
    <summary>
      <h2>{{ title }}</h2>
    </summary>
    <p class="muted help">{{ messages.next.staleHelp(staleDays) }}</p>
    <ul class="rows">
      <NextRow
        v-for="row in section.rows"
        :key="row.series.id"
        :row="row"
        :busy="busy.has(row.series.id)"
        @mark="emit('mark', row)"
        @skip="emit('skip', row)"
        @restart="emit('restart', row)"
        @hide="emit('hide', row)"
        @pin="emit('pin', row)"
        @unpin="emit('unpin', row)"
      />
    </ul>
  </details>
  <section v-else class="section" :data-section="section.group">
    <h2 v-if="titled">{{ title }}</h2>
    <ul class="rows">
      <NextRow
        v-for="row in section.rows"
        :key="row.series.id"
        :row="row"
        :busy="busy.has(row.series.id)"
        @mark="emit('mark', row)"
        @skip="emit('skip', row)"
        @restart="emit('restart', row)"
        @hide="emit('hide', row)"
        @pin="emit('pin', row)"
        @unpin="emit('unpin', row)"
      />
    </ul>
  </section>
</template>

<style scoped>
.section {
  margin-bottom: var(--s-5);
}

h2 {
  display: inline;
  margin: 0;
  font-size: var(--t-title, 1.1rem);
}

section > h2 {
  display: block;
  margin-bottom: var(--s-3);
}

summary {
  margin-bottom: var(--s-3);
}

.help {
  margin: 0 0 var(--s-3);
}

.rows {
  display: grid;
  gap: var(--s-3);
  padding: 0;
  margin: 0;
  list-style: none;
}

@media (min-width: 900px) {
  .rows {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
