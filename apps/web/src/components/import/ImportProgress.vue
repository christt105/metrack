<script setup lang="ts">
defineProps<{ done: number; total: number; label: string; hint: string }>();
</script>

<template>
  <div role="status">
    <progress :value="done" :max="Math.max(total, 1)" :aria-label="label"></progress>
    <p class="muted">{{ label }}. {{ hint }}</p>
  </div>
</template>

<style scoped>
progress {
  width: 100%;
  accent-color: var(--primary);
}

p {
  margin: var(--s-1) 0 var(--s-4);
}
</style>
