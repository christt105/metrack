<script setup lang="ts">
import type { WrappedIntroCard } from '@metrack/domain';
import { useMessages } from '../../composables/useMessages';

const messages = useMessages();
defineProps<{ card: WrappedIntroCard }>();
</script>

<template>
  <section class="wc">
    <p class="wc-kicker">{{ messages.wrapped.card.intro.kicker }}</p>
    <div class="wc-spacer"></div>
    <h1 class="wc-big">{{ messages.wrapped.card.intro.title(card.year, card.inProgress) }}</h1>
    <p class="wc-line">{{ messages.wrapped.card.intro.period(card.start, card.end) }}</p>
    <div class="wc-spacer"></div>
    <p class="wc-mid">{{ messages.wrapped.card.intro.active(card.activeDays) }}</p>
    <p class="wc-line">{{ messages.wrapped.card.intro.start }}</p>
  </section>
</template>
