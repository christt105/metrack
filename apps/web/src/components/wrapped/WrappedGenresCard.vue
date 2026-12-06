<script setup lang="ts">
import { computed } from 'vue';
import type { WrappedGenresCard } from '@metrack/domain';
import { useMessages } from '../../composables/useMessages';

const messages = useMessages();
const props = defineProps<{ card: WrappedGenresCard }>();
const t = computed(() => messages.wrapped.card.genres);
const top = computed(() => Math.max(1, props.card.genres[0]?.count ?? 1));
</script>

<template>
  <section class="wc">
    <p class="wc-kicker">{{ t.kicker }}</p>
    <div class="wc-spacer"></div>
    <h2 class="wc-big word">{{ card.genres[0]?.name }}</h2>
    <p class="wc-line">{{ t.caption }}</p>
    <ul class="wc-bars">
      <li
        v-for="genre in card.genres"
        :key="genre.key"
        class="wc-bar"
        :style="{ width: `${Math.max(30, (genre.count / top) * 100)}%` }"
      >
        {{ t.entry(genre.name, genre.count) }}
      </li>
    </ul>
  </section>
</template>
