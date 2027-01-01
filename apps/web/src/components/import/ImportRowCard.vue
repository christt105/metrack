<script setup lang="ts">
import { computed } from 'vue';
import type { ImportSeasonPreview } from '@metrack/domain';
import { useMessages } from '../../composables/useMessages';
import type { ImportReportRow } from '../../logic/import/ImportReportRow';
import { ratingDisplay } from '../../logic/ratingDisplay';
import StatusBadge from '../StatusBadge.vue';

const props = defineProps<{ row: ImportReportRow; selected: boolean; disabled: boolean }>();
defineEmits<{ toggle: [] }>();
const messages = useMessages();

const dates = computed(() =>
  props.row.from !== null && props.row.to !== null
    ? messages.imports.dates(props.row.from, props.row.to)
    : messages.imports.noDates,
);
const amount = computed(() => {
  const { kind } = props.row.item;
  if (kind !== 'series') return messages.imports.kinds[kind];
  return props.row.added > 0 ? messages.imports.episodes(props.row.added) : null;
});
const ratingOf = (rating: number | null | undefined): string | null =>
  rating == null ? null : ratingDisplay(rating, messages).label;
const facts = computed(() =>
  [
    amount.value,
    props.row.authors?.join(', ') || null,
    ratingOf(props.row.state?.rating),
    dates.value,
    props.row.known > 0 ? messages.imports.known(props.row.known) : null,
  ]
    .filter((fact) => fact !== null)
    .join(' · '),
);
const origin = computed(() => {
  const sources = props.row.sources ?? [];
  return sources.length > 1 || (sources[0] ?? props.row.title) !== props.row.title
    ? messages.imports.from(sources)
    : null;
});
const seasonFacts = (season: ImportSeasonPreview): string =>
  [season.added > 0 ? messages.imports.episodes(season.added) : null, ratingOf(season.rating)]
    .filter((fact) => fact !== null)
    .join(' · ');
</script>

<template>
  <li class="card">
    <label>
      <input type="checkbox" :checked="selected" :disabled="disabled" @change="$emit('toggle')" />
      <span class="text">
        <span class="title">{{ row.title }}</span>
        <span v-if="row.year !== null" class="muted"> ({{ row.year }})</span>
        <span class="facts muted">{{ facts }}</span>
        <span v-if="origin" class="facts muted">{{ origin }}</span>
        <span v-if="row.deducedUpTo" class="facts" data-test="import-deduced">
          {{ messages.imports.deduced(row.deducedUpTo) }}
        </span>
        <span v-if="row.previous" class="change" data-test="import-change">
          <StatusBadge :status="row.previous" />
          <span aria-hidden="true">→</span>
          <span class="visually-hidden">{{ messages.imports.becomes }}</span>
          <StatusBadge v-if="row.state" :status="row.state.status" />
        </span>
        <StatusBadge v-else-if="row.state" :status="row.state.status" />
      </span>
    </label>
    <details v-if="row.seasons.length > 0">
      <summary>{{ messages.imports.seasons }} ({{ row.seasons.length }})</summary>
      <ul>
        <li v-for="season in row.seasons" :key="season.number">
          <span>{{ messages.imports.season(season.number) }}</span>
          <span class="muted">{{ seasonFacts(season) }}</span>
          <StatusBadge :status="season.status" />
        </li>
      </ul>
    </details>
  </li>
</template>

<style scoped>
.card {
  padding: var(--s-3) var(--s-4);
  border: 1px solid var(--outline);
  border-radius: var(--r-sm);
  background: var(--surface-low);
}

label {
  display: flex;
  gap: var(--s-3);
  align-items: flex-start;
  margin: 0;
  color: var(--on-surface);
  font-size: var(--t-body);
  cursor: pointer;
}

input {
  flex: none;
  margin: 2px 0 0;
}

.text {
  min-width: 0;
  overflow-wrap: anywhere;
}

.title {
  font-weight: 500;
}

.facts {
  display: block;
  font-size: var(--t-small);
}

.change {
  display: flex;
  flex-wrap: wrap;
  gap: var(--s-2);
  align-items: center;
}

details {
  margin: var(--s-2) 0 0 calc(20px + var(--s-3));
  font-size: var(--t-small);
}

details ul {
  list-style: none;
  margin: var(--s-2) 0 0;
  padding: 0;
}

details li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr);
  gap: var(--s-2);
  padding: var(--s-1) 0;
}
</style>
