<script setup lang="ts">
defineProps<{ count: number; index: number }>();
</script>

<template>
  <ol class="progress" aria-hidden="true">
    <li v-for="step in count" :key="step" :class="{ on: step - 1 <= index }"></li>
  </ol>
</template>

<style scoped>
.progress {
  display: flex;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  flex: 1;
  height: 3px;
  border-radius: 2px;
  background: var(--outline-strong);
  transition: background-color var(--m-in) var(--ease);
}

li.on {
  background: var(--on-surface);
}
</style>
