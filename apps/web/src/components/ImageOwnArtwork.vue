<script setup lang="ts">
import { ref } from 'vue';
import { useMessages } from '../composables/useMessages';

const props = defineProps<{ busy: boolean; uploading: boolean }>();
const emit = defineEmits<{ upload: [file: File]; useUrl: [url: string] }>();

const messages = useMessages();
const ownUrl = ref('');
const fileInput = ref<HTMLInputElement | null>(null);

function picked(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (file) emit('upload', file);
}
</script>

<template>
  <div class="own">
    <strong>{{ messages.artwork.ownTitle }}</strong>
    <button
      type="button"
      class="small"
      :disabled="props.busy"
      data-test="own-upload-button"
      @click="fileInput?.click()"
    >
      {{ props.uploading ? messages.artwork.uploading : messages.artwork.upload }}
    </button>
    <input
      ref="fileInput"
      type="file"
      accept="image/*"
      hidden
      data-test="own-upload"
      @change="picked"
    />
    <form class="row" @submit.prevent="emit('useUrl', ownUrl.trim())">
      <input
        v-model="ownUrl"
        type="url"
        :placeholder="messages.artwork.fromUrl"
        :aria-label="messages.artwork.fromUrl"
        data-test="own-url"
      />
      <button type="submit" class="small" :disabled="props.busy || ownUrl.trim() === ''">
        {{ messages.artwork.useUrl }}
      </button>
    </form>
  </div>
</template>

<style scoped>
.own {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
}

.own input[type='url'] {
  min-width: 220px;
}
</style>
