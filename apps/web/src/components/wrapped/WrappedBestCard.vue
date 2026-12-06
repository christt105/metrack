<script setup lang="ts">
import { computed } from 'vue';
import type { WrappedBestCard } from '@metrack/domain';
import { useMessages } from '../../composables/useMessages';
import { wrappedItemArt } from '../../logic/wrappedItemArt';
import RatingBadge from '../RatingBadge.vue';
import WrappedBackdrop from './WrappedBackdrop.vue';
import WrappedCovers from './WrappedCovers.vue';

const messages = useMessages();
const props = defineProps<{ card: WrappedBestCard }>();
const t = computed(() => messages.wrapped.card.best);
const items = computed(() => props.card.list.items.map((entry) => entry.item));
const crown = computed(() => props.card.list.rating === 7);
</script>

<template>
  <section class="wc">
    <WrappedBackdrop v-if="items[0]" :src="wrappedItemArt(items[0])" />
    <p class="wc-kicker" :class="{ crown }">{{ t.kicker(card.list.category) }}</p>
    <div class="wc-spacer"></div>
    <h2 class="wc-mid rating"><RatingBadge :rating="card.list.rating" :size="34" /></h2>
    <p class="wc-line">{{ t.count(card.list.total) }}</p>
    <WrappedCovers :items="items" titles />
  </section>
</template>

<style scoped>
.rating {
  font-size: clamp(30px, 10vw, 44px);
}
</style>
