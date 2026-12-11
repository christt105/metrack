<script setup lang="ts">
import { computed } from 'vue';
import type { ImageCandidate, ImageKind } from '@metrack/domain';
import { useLocale } from '../composables/useLocale';
import { useMessages } from '../composables/useMessages';
import { languageName } from '../logic/languageName';

const props = defineProps<{
  provider: string;
  baseGame: boolean;
  candidates: ImageCandidate[];
  failure: string | null;
  kind: ImageKind;
  disabled: boolean;
}>();
const emit = defineEmits<{ choose: [url: string] }>();

const messages = useMessages();
const locale = useLocale();

const title = computed(() =>
  props.baseGame
    ? messages.artwork.baseGameProviderLabel(props.provider)
    : messages.artwork.providerLabel(props.provider),
);

function language(code: string): string {
  return languageName(code, messages.artwork.languageNames, locale.language.value);
}
</script>

<template>
  <section class="provider" :data-test="`provider-${provider}${baseGame ? '-base' : ''}`">
    <h3 class="title">
      {{ title }}
      <span class="muted count" data-test="provider-count">{{ candidates.length }}</span>
    </h3>
    <p v-if="failure" class="notice error">
      {{ messages.artwork.providerFailed(provider, failure) }}
    </p>
    <p v-else-if="candidates.length === 0" class="muted">
      {{ messages.artwork.noneInLanguage }}
    </p>
    <div class="candidates" :class="kind">
      <button
        v-for="candidate in candidates"
        :key="candidate.url"
        type="button"
        class="candidate"
        :disabled="disabled"
        :title="messages.artwork.choose"
        @click="emit('choose', candidate.url)"
      >
        <img
          :src="candidate.thumbUrl"
          :alt="messages.artwork.providerLabel(candidate.provider)"
          loading="lazy"
        />
        <small class="muted meta">
          <span v-if="candidate.width && candidate.height"
            >{{ candidate.width }}x{{ candidate.height }}</span
          >
          <span v-if="candidate.language">{{ language(candidate.language) }}</span>
        </small>
      </button>
    </div>
  </section>
</template>

<style scoped>
.provider + .provider {
  margin-top: 16px;
}

.title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0 0 8px;
  font-size: var(--t-body);
}

.count {
  font-weight: 400;
  font-size: var(--t-small);
}

.candidates {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
  gap: 10px;
}

.candidates.banner {
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
}

.candidate {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 4px;
  text-align: left;
}

.meta {
  display: flex;
  flex-direction: column;
  min-height: 2.6em;
  overflow-wrap: anywhere;
}

.candidate img {
  width: 100%;
  display: block;
  border-radius: 4px;
  background: var(--surface-high);
}
</style>
