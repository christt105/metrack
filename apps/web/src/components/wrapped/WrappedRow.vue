<script setup lang="ts">
defineProps<{ label: string; value: string }>();
</script>

<template>
  <li class="wc-row">
    <span>{{ label }}</span>
    <b>{{ value }}</b>
  </li>
</template>
