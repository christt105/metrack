<script setup lang="ts">
import { computed, inject, ref } from 'vue';
import { canUseOwnArtwork, type Collection } from '@metrack/domain';
import type { AnyDetail } from '../api/AnyDetail';
import { sessionKey } from '../auth/sessionKey';
import { useApi } from '../composables/useApi';
import { useMessages } from '../composables/useMessages';
import { useReviewDrafts } from '../composables/useReviewDrafts';
import { renderReview } from '../logic/renderReview';
import { reviewDraftKey } from '../logic/review/reviewDraftKey';
import { saveForAll } from '../logic/saveForAll';
import ErrorNotice from './ErrorNotice.vue';
import ReviewEditor from './ReviewEditor.vue';

const messages = useMessages();
const props = defineProps<{ collection: Collection; detail: AnyDetail }>();
const emit = defineEmits<{ saved: [detail: AnyDetail] }>();

const api = useApi();
const session = inject(sessionKey, null);
const drafts = useReviewDrafts();
const editing = ref(false);
const text = ref('');
const saving = ref(false);
const uploading = ref(false);
const error = ref<unknown>(null);

const pending = computed(() => 'pendingReview' in props.detail && props.detail.pendingReview);
const review = computed(() => ('review' in props.detail ? props.detail.review : null));
const reviewHtml = computed(() => (review.value ? renderReview(review.value) : ''));
const canUpload = computed(() => {
  const user = session?.user.value;
  return user ? canUseOwnArtwork(user.role) : false;
});
const draftKey = computed(() => {
  const user = session?.user.value;
  return user ? reviewDraftKey(user.id, props.collection, props.detail.id) : null;
});

function edit(): void {
  text.value = review.value ?? '';
  error.value = null;
  editing.value = true;
}

function cancel(): void {
  if (text.value !== (review.value ?? '') && !window.confirm(messages.edit.leaveConfirm)) return;
  if (draftKey.value !== null) drafts.clear(draftKey.value);
  editing.value = false;
  uploading.value = false;
  error.value = null;
}

async function save(publish = false): Promise<void> {
  if (uploading.value) return;
  saving.value = true;
  error.value = null;
  const next = text.value.trim() === '' ? null : text.value.trim();
  try {
    const updated = await saveForAll(
      (options) =>
        api.library.patch(
          props.collection,
          props.detail.id,
          (publish ? { review: next, pendingReview: false } : { review: next }) as never,
          options,
        ),
      session?.user.value?.role === 'owner',
      () => window.confirm(messages.detail.confirmForAll),
    );
    if (draftKey.value !== null) drafts.clear(draftKey.value);
    emit('saved', updated as AnyDetail);
    editing.value = false;
  } catch (cause) {
    error.value = cause;
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <section class="review-panel">
    <template v-if="editing">
      <label class="eyebrow" for="review-text">{{ messages.hero.reviewLabel }}</label>
      <ReviewEditor
        id="review-text"
        v-model="text"
        :saved="review ?? ''"
        :draft-key="draftKey"
        :can-upload="canUpload"
        :disabled="saving"
        @busy="uploading = $event"
      />
      <ErrorNotice :error="error" />
      <p v-if="uploading" class="muted busy" role="status">{{ messages.reviewEditor.busy }}</p>
      <p v-if="pending" class="muted">{{ messages.pending.draftHint }}</p>
      <div class="row">
        <button
          v-if="pending"
          type="button"
          class="primary publish"
          :disabled="saving || uploading"
          @click="save(true)"
        >
          {{ saving ? messages.common.saving : messages.pending.saveAndPublish }}
        </button>
        <button
          type="button"
          :class="{ primary: !pending }"
          class="save"
          :disabled="saving || uploading"
          @click="save(false)"
        >
          {{ saving ? messages.common.saving : messages.common.save }}
        </button>
        <button type="button" :disabled="saving" @click="cancel">{{ messages.hero.cancel }}</button>
      </div>
    </template>
    <template v-else>
      <blockquote v-if="review" class="review">
        <span class="eyebrow">{{ messages.hero.yourReview }}</span>
        <!-- eslint-disable-next-line vue/no-v-html -->
        <div class="review-body" v-html="reviewHtml"></div>
      </blockquote>
      <button type="button" class="edit-review" @click="edit">
        {{ review ? messages.hero.editReview : messages.hero.addReview }}
      </button>
    </template>
  </section>
</template>

<style scoped>
.review-panel {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--s-3);
  margin-top: var(--s-5);
}

.busy {
  margin: 0;
  font-size: var(--t-small);
}

.row {
  display: flex;
  gap: var(--s-2);
}

.review {
  align-self: stretch;
  margin: 0;
  padding: var(--s-4) var(--s-5);
  border-left: 2px solid var(--primary);
  background: var(--surface-low);
  border-radius: 0 var(--r-sm) var(--r-sm) 0;
  min-width: 0;
  line-height: 1.7;
  overflow-wrap: anywhere;
}

.review-body > :deep(:first-child) {
  margin-top: 0;
}

.review-body > :deep(:last-child) {
  margin-bottom: 0;
}

.review-body :deep(img) {
  display: block;
  max-width: 100%;
  height: auto;
  border-radius: var(--r-sm);
}

.review-body :deep(pre) {
  overflow-x: auto;
}

.review-body :deep(a) {
  color: var(--primary);
}

.review .eyebrow {
  display: block;
  font-style: normal;
}
</style>
