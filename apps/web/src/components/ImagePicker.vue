<script setup lang="ts">
import { computed, inject, onMounted, ref } from 'vue';
import {
  canUseOwnArtwork,
  type Collection,
  type ImageCandidateList,
  type ImageKind,
} from '@metrack/domain';
import { sessionKey } from '../auth/sessionKey';
import { useApi } from '../composables/useApi';
import { useLocale } from '../composables/useLocale';
import { useMessages } from '../composables/useMessages';
import { buildImageSections } from '../logic/buildImageSections';
import { defaultLanguageFilter } from '../logic/defaultLanguageFilter';
import type { ImageLanguageFilter } from '../logic/ImageLanguageFilter';
import { toggleLanguage } from '../logic/toggleLanguage';
import ErrorNotice from './ErrorNotice.vue';
import ImageLanguageChips from './ImageLanguageChips.vue';
import ImageOwnArtwork from './ImageOwnArtwork.vue';
import ImageProviderSection from './ImageProviderSection.vue';

const messages = useMessages();
const locale = useLocale();
const props = defineProps<{ collection: Collection; id: number; kind: ImageKind }>();
const emit = defineEmits<{ chosen: [detail: unknown]; close: [] }>();

const api = useApi();
const list = ref<ImageCandidateList | null>(null);
const filter = ref<ImageLanguageFilter>('all');
const error = ref<unknown>(null);
const choosing = ref<string | null>(null);
const session = inject(sessionKey, null);
const ownAllowed = computed(() => {
  const user = session?.user.value;
  return user ? canUseOwnArtwork(user.role) : false;
});
const sections = computed(() => (list.value ? buildImageSections(list.value, filter.value) : []));

onMounted(async () => {
  try {
    list.value = await api.images.imageCandidates(props.collection, props.id, props.kind);
    filter.value = defaultLanguageFilter(list.value.candidates, locale.language.value);
  } catch (cause) {
    error.value = cause;
  }
});

async function upload(file: File): Promise<void> {
  choosing.value = messages.artwork.uploading;
  error.value = null;
  try {
    const uploaded = await api.images.uploadImage(file);
    emit(
      'chosen',
      await api.images.chooseImage(props.collection, props.id, props.kind, uploaded.ref),
    );
  } catch (cause) {
    error.value = cause;
  } finally {
    choosing.value = null;
  }
}

async function choose(url: string): Promise<void> {
  choosing.value = url;
  error.value = null;
  try {
    emit('chosen', await api.images.chooseImage(props.collection, props.id, props.kind, url));
  } catch (cause) {
    error.value = cause;
  } finally {
    choosing.value = null;
  }
}
</script>

<template>
  <div class="picker">
    <div class="row head">
      <strong>{{ messages.imageKindLabels[kind] }}</strong>
      <button type="button" class="small" @click="emit('close')">
        {{ messages.artwork.close }}
      </button>
    </div>
    <p v-if="!list && !error" class="muted">{{ messages.artwork.loadingCandidates }}</p>
    <p v-if="list && sections.length === 0" class="muted">
      {{ messages.artwork.noCandidates }}
    </p>
    <template v-if="sections.length > 0">
      <ImageLanguageChips
        :model-value="filter"
        @toggle="(key) => (filter = toggleLanguage(filter, key))"
        @all="filter = 'all'"
      />
      <div class="sections">
        <ImageProviderSection
          v-for="section in sections"
          :key="`${section.provider}-${section.baseGame}`"
          :provider="section.provider"
          :base-game="section.baseGame"
          :candidates="section.candidates"
          :failure="section.failure"
          :kind="kind"
          :disabled="choosing !== null"
          @choose="choose"
        />
      </div>
    </template>
    <ImageOwnArtwork
      v-if="ownAllowed"
      :busy="choosing !== null"
      :uploading="choosing === messages.artwork.uploading"
      @upload="upload"
      @use-url="choose"
    />
    <ErrorNotice :error="error" />
  </div>
</template>

<style scoped>
.picker {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--outline);
}

.head {
  justify-content: space-between;
  margin-bottom: 8px;
}

@media (min-width: 720px) {
  .sections {
    max-height: 70vh;
    overflow-y: auto;
  }
}
</style>
