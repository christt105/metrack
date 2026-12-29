<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{ text: string }>();
const ADDRESS = /(https:\/\/[^\s,;]*[^\s,;.])/;
const parts = computed(() => props.text.split(ADDRESS));
</script>

<template>
  <template v-for="(part, index) in parts" :key="index">
    <a v-if="index % 2 === 1" :href="part" target="_blank" rel="noopener noreferrer">{{
      part.replace('https://', '')
    }}</a>
    <template v-else>{{ part }}</template>
  </template>
</template>

<style scoped>
a {
  overflow-wrap: anywhere;
}
</style>
