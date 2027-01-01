<script setup lang="ts">
import { computed } from 'vue';
import type { DraftValue } from '../logic/formDraft';
import type { FieldKind } from '../logic/FieldSchema';
import DatePicker from './DatePicker.vue';
import PlatformPicker from './PlatformPicker.vue';
import RatingPicker from './RatingPicker.vue';
import { useMessages } from '../composables/useMessages';

defineProps<{ id: string; kind: FieldKind; required?: boolean; disabled?: boolean }>();
const messages = useMessages();
const model = defineModel<DraftValue>({ required: true });

const text = computed({
  get: () => String(model.value),
  set: (value: string) => {
    model.value = value;
  },
});
const ratingValue = computed({
  get: () => {
    const value = Number(model.value);
    return model.value === '' || !Number.isFinite(value) ? null : value;
  },
  set: (value: number | null) => {
    model.value = value === null ? '' : String(value);
  },
});
const checked = computed({
  get: () => model.value === true,
  set: (value: boolean) => {
    model.value = value;
  },
});
</script>

<template>
  <input v-if="kind === 'boolean'" :id="id" v-model="checked" type="checkbox" />
  <select v-else-if="kind === 'anime'" :id="id" v-model="text">
    <option value="">{{ messages.edit.animeAutomatic }}</option>
    <option value="yes">{{ messages.edit.animeYes }}</option>
    <option value="no">{{ messages.edit.animeNo }}</option>
  </select>
  <textarea v-else-if="kind === 'textarea'" :id="id" v-model="text" />
  <DatePicker
    v-else-if="kind === 'date'"
    :id="id"
    v-model="text"
    :required="required"
    :disabled="disabled"
  />
  <input
    v-else-if="kind === 'integer'"
    :id="id"
    v-model="text"
    type="number"
    min="0"
    step="1"
    inputmode="numeric"
    :required="required"
  />
  <PlatformPicker v-else-if="kind === 'platforms'" :id="id" v-model="text" />
  <RatingPicker v-else-if="kind === 'rating'" :id="id" v-model="ratingValue" />
  <input v-else :id="id" v-model="text" type="text" :required="required" autocomplete="off" />
</template>
