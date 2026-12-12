<script setup lang="ts">
import { computed } from 'vue';
import type { Collection } from '@metrack/domain';
import { useMessages } from '../composables/useMessages';
import { errorMessage } from '../logic/errorMessage';
import { viewingMediumOfCollection } from '../logic/viewingMediumOfCollection';

const messages = useMessages();

const props = defineProps<{ error: unknown; collection?: Collection }>();
const text = computed(() =>
  props.error
    ? errorMessage(
        props.error,
        messages,
        props.collection ? viewingMediumOfCollection(props.collection) : undefined,
      )
    : '',
);
</script>

<template>
  <p v-if="text" class="notice error" role="alert">{{ text }}</p>
</template>
