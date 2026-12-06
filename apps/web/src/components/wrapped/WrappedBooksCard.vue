<script setup lang="ts">
import { computed } from 'vue';
import type { WrappedBooksCard } from '@metrack/domain';
import { useMessages } from '../../composables/useMessages';
import WrappedDatedList from './WrappedDatedList.vue';

const messages = useMessages();
const props = defineProps<{ card: WrappedBooksCard }>();
const t = computed(() => messages.wrapped.card.books);
const books = computed(() => props.card.books);
</script>

<template>
  <section class="wc">
    <p class="wc-kicker">{{ t.kicker }}</p>
    <div class="wc-spacer"></div>
    <p class="wc-big">{{ messages.wrapped.num(books.count) }}</p>
    <p class="wc-mid">{{ t.unit(books.count) }}</p>
    <p v-if="books.pages > 0" class="wc-line">{{ t.pages(books.pages) }}</p>
    <WrappedDatedList :entries="books.items.slice(0, 5)" :date-label="t.date" />
    <p v-if="books.missingPages > 0" class="wc-note">{{ t.missingPages(books.missingPages) }}</p>
  </section>
</template>
