<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{ src: string | null }>();
const style = computed(() => (props.src ? { backgroundImage: `url("${props.src}")` } : {}));
</script>

<template>
  <div class="wc__art" :style="style" aria-hidden="true"></div>
</template>
