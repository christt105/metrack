<script setup lang="ts">
import { useId } from 'vue';
import type { RelatedEntry } from '@metrack/domain';
import RatingBadge from './RatingBadge.vue';
import StatusBadge from './StatusBadge.vue';

defineProps<{ title: string; handle: string; entries: RelatedEntry[] }>();
const id = useId();
</script>

<template>
  <section :aria-labelledby="id">
    <h2 :id="id">{{ title }}</h2>
    <ul class="related">
      <li v-for="entry in entries" :key="`${entry.collection}-${entry.id}`">
        <RouterLink class="entry" :to="`/people/${handle}/${entry.collection}/${entry.id}`">
          <span class="poster">
            <img v-if="entry.cover" :src="entry.cover" alt="" loading="lazy" decoding="async" />
          </span>
          <span class="words">
            <strong>{{ entry.title }}</strong>
            <span v-if="entry.status || entry.rating !== null" class="states">
              <StatusBadge v-if="entry.status" :status="entry.status" />
              <RatingBadge v-if="entry.rating !== null" :rating="entry.rating" compact :size="14" />
            </span>
          </span>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.related {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: var(--s-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.entry {
  display: flex;
  align-items: center;
  gap: var(--s-3);
  height: 100%;
  padding: var(--s-3);
  border: 1px solid var(--outline);
  border-radius: var(--r-md);
  background: var(--surface-low);
  color: var(--on-surface);
}

.poster {
  flex: none;
  width: 52px;
  aspect-ratio: 2 / 3;
  overflow: hidden;
  border-radius: var(--r-sm);
  background: var(--surface-high);
}

.poster img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.words {
  display: grid;
  gap: var(--s-1);
  min-width: 0;
  overflow-wrap: anywhere;
}

.states {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
}
</style>
