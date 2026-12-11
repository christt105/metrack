<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useMessages } from '../composables/useMessages';
import { shareLink } from '../logic/shareLink';
import AppIcon from './AppIcon.vue';

const messages = useMessages();
const props = defineProps<{ url: string; title: string }>();
const t = computed(() => messages.detail.publicShare);
const status = ref('');

watch(
  () => props.url,
  () => (status.value = ''),
);

async function onShare(): Promise<void> {
  const result = await shareLink(props.url, props.title);
  status.value = result === 'cancelled' ? '' : t.value[result];
}
</script>

<template>
  <div class="public-share">
    <button type="button" data-test="public-share" @click="onShare">
      <AppIcon name="share" :size="18" />
      {{ t.button }}
    </button>
    <a
      :href="url"
      target="_blank"
      rel="noopener"
      class="button"
      data-test="public-open"
      :title="t.openHint"
    >
      <AppIcon name="externalLink" :size="18" />
      {{ t.open }}
    </a>
    <p v-if="status" class="status muted" role="status">{{ status }}</p>
  </div>
</template>

<style scoped>
.public-share {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-2);
}

.status {
  width: 100%;
  margin: 0;
  font-size: var(--t-small);
}
</style>
