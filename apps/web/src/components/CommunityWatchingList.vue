<script setup lang="ts">
import { useId } from 'vue';
import { communityEntryPath, type WatchingSeries } from '@metrack/domain';
import { useMessages } from '../composables/useMessages';
import { progressText } from '../logic/community/progressText';

defineProps<{ handle: string; watching: WatchingSeries[] }>();
const messages = useMessages();
const id = useId();
</script>

<template>
  <section class="watching" :aria-labelledby="id">
    <h2 :id="id">{{ messages.community.watchingNow }}</h2>
    <ul>
      <li v-for="series in watching" :key="series.id">
        <RouterLink class="series" :to="communityEntryPath(handle, 'series', series.id)">
          <span class="poster">
            <img v-if="series.cover" :src="series.cover" alt="" loading="lazy" decoding="async" />
          </span>
          <span class="words">
            <strong>{{ series.title }}</strong>
            <span class="muted progress">{{
              progressText(series.progress, messages.community.progress)
            }}</span>
          </span>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.watching {
  margin-bottom: var(--s-6);
}

ul {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: var(--s-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.series {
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
  width: 44px;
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

.progress {
  font-size: var(--t-small);
}

.progress::first-letter {
  text-transform: uppercase;
}
</style>
