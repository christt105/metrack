<script setup lang="ts">
import { useMessages } from '../../composables/useMessages';

defineProps<{ available: boolean }>();
const messages = useMessages();
</script>

<template>
  <div class="panel" data-test="imports">
    <h2>{{ messages.imports.title }}</h2>
    <p class="muted">{{ messages.imports.hint }}</p>
    <p v-if="available">
      <RouterLink :to="{ name: 'cornpop-import' }" class="tap" data-test="cornpop-import-link">
        {{ messages.imports.cornPop.link }}
      </RouterLink>
    </p>
    <p v-if="available">
      <RouterLink :to="{ name: 'mal-import' }" class="tap" data-test="mal-import-link">
        {{ messages.imports.mal.link }}
      </RouterLink>
    </p>
    <p v-if="available">
      <RouterLink :to="{ name: 'listy-import' }" class="tap" data-test="listy-import-link">
        {{ messages.imports.listy.link }}
      </RouterLink>
    </p>
    <p v-else class="muted">{{ messages.imports.notConfigured }}</p>
  </div>
</template>
