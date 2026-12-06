<script setup lang="ts">
import { computed } from 'vue';
import type { WrappedGameAchievementsCard } from '@metrack/domain';
import { useMessages } from '../../composables/useMessages';
import { wrappedItemArt } from '../../logic/wrappedItemArt';
import AppIcon from '../AppIcon.vue';
import WrappedBackdrop from './WrappedBackdrop.vue';
import WrappedCovers from './WrappedCovers.vue';

const messages = useMessages();
const props = defineProps<{ card: WrappedGameAchievementsCard }>();
const t = computed(() => messages.wrapped.card.achievements);
const perfect = computed(() => props.card.perfect.map((entry) => entry.item));
</script>

<template>
  <section class="wc">
    <WrappedBackdrop v-if="perfect[0]" :src="wrappedItemArt(perfect[0])" />
    <p class="wc-kicker gold">{{ t.kicker }}</p>
    <div class="wc-spacer"></div>
    <p class="trophy"><AppIcon name="trophy" :size="48" /></p>
    <p class="wc-big gold">{{ messages.wrapped.num(card.achievements) }}</p>
    <p class="wc-mid">{{ t.unit(card.achievements) }}</p>
    <template v-if="perfect.length > 0">
      <h3 class="heading">{{ t.perfect }}</h3>
      <WrappedCovers :items="perfect.slice(0, 4)" :columns="4" titles />
    </template>
  </section>
</template>

<style scoped>
.trophy {
  margin: 0;
  color: var(--trophy);
}

.heading {
  margin: var(--s-2) 0 0;
  color: var(--muted);
  font-size: var(--t-label);
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.gold {
  color: var(--trophy);
}
</style>
