<script setup lang="ts">
import { sizedImageUrl } from '@metrack/domain';
import type { WrappedItem } from '@metrack/domain';
import { useMessages } from '../../composables/useMessages';
import { wrappedItemTitle } from '../../logic/wrappedItemTitle';

const messages = useMessages();
defineProps<{ items: WrappedItem[]; columns?: number; titles?: boolean }>();
</script>

<template>
  <ul class="covers" :style="{ '--cols': columns ?? 3 }">
    <li v-for="item in items" :key="`${item.kind}:${item.id}`" class="entry">
      <div class="cover">
        <img
          v-if="item.cover"
          :src="sizedImageUrl(item.cover, 'thumb')"
          :alt="titles ? '' : wrappedItemTitle(item, messages)"
          width="342"
          height="513"
          loading="lazy"
          decoding="async"
        />
        <span v-else class="placeholder">{{ wrappedItemTitle(item, messages) }}</span>
      </div>
      <span v-if="titles" class="caption">{{ wrappedItemTitle(item, messages) }}</span>
    </li>
  </ul>
</template>

<style scoped>
.covers {
  display: grid;
  grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
  gap: var(--s-3) var(--s-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.entry {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.cover {
  aspect-ratio: 2 / 3;
  border: 1px solid var(--outline);
  border-radius: var(--r-sm);
  background: var(--surface-high);
  overflow: hidden;
}

img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.placeholder {
  display: grid;
  place-items: center;
  height: 100%;
  padding: var(--s-2);
  color: var(--muted);
  font-size: var(--t-label);
  text-align: center;
}

.caption {
  overflow: hidden;
  font-size: var(--t-label);
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
