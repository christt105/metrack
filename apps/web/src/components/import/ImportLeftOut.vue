<script setup lang="ts">
import { computed } from 'vue';
import { useMessages } from '../../composables/useMessages';
import type { LeftOutEntry } from '../../logic/import/LeftOutEntry';
import { groupUnplaced } from '../../logic/import/groupUnplaced';
import type { UnmatchedTitle } from '../../logic/import/UnmatchedTitle';
import type { UnplacedTitle } from '../../logic/import/UnplacedTitle';

const props = withDefaults(
  defineProps<{
    unmatched: UnmatchedTitle[];
    unplaced: UnplacedTitle[];
    entries?: LeftOutEntry[];
  }>(),
  { entries: () => [] },
);
const messages = useMessages();
const episodes = computed(() => props.unplaced.reduce((sum, t) => sum + t.episodes.length, 0));

function describe({ title, episodes: count, reason }: LeftOutEntry): string {
  const amount = count > 0 ? ` (${messages.imports.episodes(count)})` : '';
  return `${title}${amount}: ${messages.imports.leftOutReasons[reason]}`;
}
</script>

<template>
  <details v-if="unmatched.length > 0" class="panel" open data-test="import-unmatched">
    <summary>{{ messages.imports.unmatched(unmatched.length) }}</summary>
    <ul>
      <li v-for="(title, index) in unmatched" :key="index">
        {{ title.title }}: {{ messages.imports.unmatchedReasons[title.reason] }}
      </li>
    </ul>
  </details>
  <details v-if="episodes > 0" class="panel" open data-test="import-unplaced">
    <summary>{{ messages.imports.unplaced(episodes) }}</summary>
    <p class="muted">{{ messages.imports.unplacedHint }}</p>
    <div v-for="(title, index) in unplaced" :key="index" class="title">
      <h3>{{ title.title }}</h3>
      <div v-for="group in groupUnplaced(title.episodes)" :key="group.reason">
        <p class="muted">{{ messages.imports.unplacedReasons[group.reason] }}</p>
        <ul>
          <li v-for="episode in group.episodes" :key="`${episode.season}-${episode.number}`">
            {{ episode.season }}x{{ episode.number
            }}<template v-if="episode.title">: {{ episode.title }}</template>
          </li>
        </ul>
      </div>
    </div>
  </details>
  <details v-if="entries.length > 0" class="panel" open data-test="import-left-out">
    <summary>{{ messages.imports.leftOut(entries.length) }}</summary>
    <p class="muted">{{ messages.imports.unplacedHint }}</p>
    <ul>
      <li v-for="(entry, index) in entries" :key="index">{{ describe(entry) }}</li>
    </ul>
  </details>
</template>

<style scoped>
ul {
  max-height: 240px;
  margin: var(--s-2) 0;
  padding-left: 20px;
  overflow-y: auto;
  overflow-wrap: anywhere;
}

.title h3 {
  margin: var(--s-4) 0 var(--s-1);
}

.title p {
  margin: 0;
}
</style>
