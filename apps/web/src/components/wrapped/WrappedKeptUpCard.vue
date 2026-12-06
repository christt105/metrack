<script setup lang="ts">
import { computed } from 'vue';
import type { WrappedKeptUpCard } from '@metrack/domain';
import { useMessages } from '../../composables/useMessages';
import { wrappedItemArt } from '../../logic/wrappedItemArt';
import { wrappedItemTitle } from '../../logic/wrappedItemTitle';
import WrappedBackdrop from './WrappedBackdrop.vue';

const messages = useMessages();
const props = defineProps<{ card: WrappedKeptUpCard }>();
const t = computed(() => messages.wrapped.card.keptUp);
const item = computed(() => props.card.keptUp.item);
</script>

<template>
  <section class="wc">
    <WrappedBackdrop :src="wrappedItemArt(item)" />
    <p class="wc-kicker">{{ t.kicker }}</p>
    <div class="wc-spacer"></div>
    <h2 class="wc-big word">{{ t.title(wrappedItemTitle(item, messages)) }}</h2>
    <p class="wc-line">{{ t.line(card.keptUp.episodes, card.keptUp.meanDays) }}</p>
  </section>
</template>
