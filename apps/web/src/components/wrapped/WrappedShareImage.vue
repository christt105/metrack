<script setup lang="ts">
import { computed, ref } from 'vue';
import { sizedImageUrl, type WrappedSummary } from '@metrack/domain';
import {
  buildWrappedImageContent,
  renderWrappedImage,
  shareWrappedImage,
  type WrappedImageBlob,
  type WrappedImageFormat,
} from '@metrack/site/wrapped-image';
import { useApi } from '../../composables/useApi';
import { useMessages } from '../../composables/useMessages';

const props = defineProps<{ year: number; handle: string; name: string }>();
const api = useApi();
const messages = useMessages();
const t = computed(() => messages.wrapped.imageShare);
const formats: WrappedImageFormat[] = ['story', 'post'];
const format = ref<WrappedImageFormat>('story');
const busy = ref(false);
const status = ref('');
let summary: Promise<WrappedSummary> | null = null;
const drawn = new Map<string, WrappedImageBlob>();

function choose(next: WrappedImageFormat): void {
  format.value = next;
  status.value = '';
}

async function onShare(): Promise<void> {
  const chosen = format.value;
  busy.value = true;
  try {
    summary ??= api.wrapped.publicSummary(props.year);
    const content = buildWrappedImageContent(await summary, messages.wrapped.image, {
      name: props.name,
      address: `${window.location.host}/u/${props.handle}`,
      imageSrc: (ref, display) => (ref ? sizedImageUrl(ref, display) : null),
    });
    const key = `${chosen}:${JSON.stringify(content)}`;
    let blob = drawn.get(key);
    if (!blob) {
      status.value = t.value.working;
      blob = await renderWrappedImage(window, content, chosen);
      drawn.set(key, blob);
    }
    const result = await shareWrappedImage(window, blob, content, chosen);
    status.value = result === 'cancelled' ? '' : t.value[result];
  } catch {
    summary = null;
    status.value = t.value.failed;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="image">
    <div class="chips" role="group" :aria-label="t.format">
      <button
        v-for="option in formats"
        :key="option"
        type="button"
        class="chip"
        :aria-pressed="format === option"
        :data-test="`format-${option}`"
        @click="choose(option)"
      >
        {{ t[option] }}
      </button>
    </div>
    <button type="button" :disabled="busy" data-test="share-image" @click="onShare">
      {{ t.button }}
    </button>
    <p class="wc-line" role="status" data-test="share-image-status">{{ status }}</p>
  </div>
</template>

<style scoped>
.image {
  display: flex;
  flex-direction: column;
  gap: var(--s-2);
  align-items: flex-start;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--s-2);
}
</style>
