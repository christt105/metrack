<script setup lang="ts">
/** `html` must come from `renderMarkdown`, which escapes what the review holds. */
defineProps<{ label: string; html: string }>();
</script>

<template>
  <blockquote class="review">
    <span class="eyebrow">{{ label }}</span>
    <!-- eslint-disable-next-line vue/no-v-html -->
    <div class="review-body" v-html="html"></div>
  </blockquote>
</template>

<style scoped>
.review {
  align-self: stretch;
  margin: 0;
  padding: var(--s-4) var(--s-5);
  border-left: 2px solid var(--primary);
  background: var(--surface-low);
  border-radius: 0 var(--r-sm) var(--r-sm) 0;
  min-width: 0;
  line-height: 1.7;
  overflow-wrap: anywhere;
}

.review-body > :deep(:first-child) {
  margin-top: 0;
}

.review-body > :deep(:last-child) {
  margin-bottom: 0;
}

.review-body :deep(img) {
  display: block;
  max-width: 100%;
  height: auto;
  border-radius: var(--r-sm);
}

.review-body :deep(pre) {
  overflow-x: auto;
}

.review-body :deep(a) {
  color: var(--primary);
}

.review .eyebrow {
  display: block;
  font-style: normal;
}
</style>
