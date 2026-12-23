<script setup lang="ts">
import AppIcon from './AppIcon.vue';

defineProps<{ src: string | null; large?: boolean }>();
</script>

<template>
  <span class="avatar" :class="{ large }" aria-hidden="true">
    <img v-if="src" :src="src" alt="" loading="lazy" decoding="async" />
    <AppIcon v-else name="person" :size="large ? 30 : 20" />
  </span>
</template>

<style scoped>
.avatar {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  flex: none;
  overflow: hidden;
  border-radius: 50%;
  background: var(--surface-high);
  color: var(--muted);
}

.avatar.large {
  width: 64px;
  height: 64px;
}

img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: top;
}
</style>
