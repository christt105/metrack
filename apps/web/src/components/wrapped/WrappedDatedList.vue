<script setup lang="ts">
import type { WrappedDatedItem } from '@metrack/domain';
import { useMessages } from '../../composables/useMessages';
import { wrappedItemTitle } from '../../logic/wrappedItemTitle';
import WrappedRow from './WrappedRow.vue';

const messages = useMessages();
defineProps<{ entries: WrappedDatedItem[]; dateLabel: (date: string) => string }>();
</script>

<template>
  <ul class="wc-rows">
    <WrappedRow
      v-for="entry in entries"
      :key="`${entry.item.kind}:${entry.item.id}:${entry.date}`"
      :label="wrappedItemTitle(entry.item, messages)"
      :value="dateLabel(entry.date)"
    />
  </ul>
</template>
