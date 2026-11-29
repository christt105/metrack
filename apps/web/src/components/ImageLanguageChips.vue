<script setup lang="ts">
import { computed } from 'vue';
import { useLocale } from '../composables/useLocale';
import { useMessages } from '../composables/useMessages';
import type { ImageLanguageFilter } from '../logic/ImageLanguageFilter';
import { languageChipKeys } from '../logic/languageChipKeys';
import { languageName } from '../logic/languageName';
import { NO_LANGUAGE } from '../logic/noLanguage';

const props = defineProps<{ modelValue: ImageLanguageFilter }>();
const emit = defineEmits<{ toggle: [key: string]; all: [] }>();

const messages = useMessages();
const locale = useLocale();
const keys = computed(() => languageChipKeys(locale.language.value));

function label(key: string): string {
  return key === NO_LANGUAGE
    ? messages.artwork.noLanguage
    : languageName(key, messages.artwork.languageNames, locale.language.value);
}
</script>

<template>
  <div class="chips" role="group" :aria-label="messages.artwork.languages">
    <button
      v-for="key in keys"
      :key="key"
      type="button"
      class="chip"
      :aria-pressed="props.modelValue !== 'all' && props.modelValue.includes(key)"
      :data-test="`language-${key || 'none'}`"
      @click="emit('toggle', key)"
    >
      {{ label(key) }}
    </button>
    <button
      type="button"
      class="chip"
      :aria-pressed="props.modelValue === 'all'"
      data-test="language-all"
      @click="emit('all')"
    >
      {{ messages.artwork.allLanguages }}
    </button>
  </div>
</template>

<style scoped>
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}
</style>
