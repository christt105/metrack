<script setup lang="ts">
import { computed } from 'vue';
import type { WrappedBingeCard } from '@metrack/domain';
import { useMessages } from '../../composables/useMessages';
import { wrappedItemArt } from '../../logic/wrappedItemArt';
import { wrappedItemTitle } from '../../logic/wrappedItemTitle';
import WrappedBackdrop from './WrappedBackdrop.vue';

const messages = useMessages();
const props = defineProps<{ card: WrappedBingeCard }>();
const t = computed(() => messages.wrapped.card.binge);
const binge = computed(() => props.card.binge);
</script>

<template>
  <section class="wc">
    <WrappedBackdrop :src="wrappedItemArt(binge.item)" />
    <p class="wc-kicker">{{ t.kicker }}</p>
    <div class="wc-spacer"></div>
    <h2 class="wc-big word">{{ wrappedItemTitle(binge.item, messages) }}</h2>
    <p v-if="binge.reason === 'pace' && binge.days !== null" class="wc-line">
      {{ t.pace(binge.episodes, binge.days) }}
    </p>
    <p v-else class="wc-line">{{ t.most(binge.episodes) }}</p>
    <p v-if="binge.perDay !== null" class="wc-mid">{{ t.perDay(binge.perDay) }}</p>
  </section>
</template>
