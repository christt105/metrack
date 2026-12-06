<script setup lang="ts">
import { computed } from 'vue';
import type { WrappedGameTasteCard } from '@metrack/domain';
import { useMessages } from '../../composables/useMessages';

const messages = useMessages();
defineProps<{ card: WrappedGameTasteCard }>();
const t = computed(() => messages.wrapped.card.gameTaste);
</script>

<template>
  <section class="wc">
    <p class="wc-kicker">{{ t.kicker }}</p>
    <div class="wc-spacer"></div>
    <template v-if="card.genres.length > 0">
      <h2 class="wc-mid">{{ t.genres }}</h2>
      <ul class="wc-chips">
        <li v-for="genre in card.genres" :key="genre.name">
          {{ t.entry(genre.name, genre.count) }}
        </li>
      </ul>
    </template>
    <template v-if="card.platforms.length > 0">
      <h2 class="wc-mid">{{ t.platforms }}</h2>
      <ul class="wc-chips">
        <li v-for="platform in card.platforms" :key="platform.name">
          {{ t.entry(platform.name, platform.count) }}
        </li>
      </ul>
    </template>
  </section>
</template>
