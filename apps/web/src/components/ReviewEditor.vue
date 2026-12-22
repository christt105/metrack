<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useApi } from '../composables/useApi';
import { useMessages } from '../composables/useMessages';
import { useReviewDrafts } from '../composables/useReviewDrafts';
import { errorMessage } from '../logic/errorMessage';
import { renderReview } from '../logic/renderReview';
import { imageFiles } from '../logic/review/imageFiles';
import { insertAtCaret } from '../logic/review/insertAtCaret';
import type { ReviewUpload } from '../logic/review/ReviewUpload';
import {
  replaceUploadMarker,
  stripUploadMarker,
  uploadMarker,
  uploadMarkerIds,
} from '../logic/review/uploadMarker';

const props = withDefaults(
  defineProps<{
    id: string;
    saved: string;
    draftKey: string | null;
    canUpload: boolean;
    disabled?: boolean;
    rows?: number;
  }>(),
  { disabled: false, rows: 8 },
);
const model = defineModel<string>({ required: true });
const emit = defineEmits<{ busy: [busy: boolean] }>();

const messages = useMessages();
const api = useApi();
const drafts = useReviewDrafts();
const field = ref<HTMLTextAreaElement | null>(null);
const picker = ref<HTMLInputElement | null>(null);
const mode = ref<'write' | 'preview'>('write');
const uploads = ref<ReviewUpload[]>([]);
const dragging = ref(false);
const restored = ref(false);
const text = ref(model.value);
let sequence = 0;

const markerIds = computed(() => new Set(uploadMarkerIds(text.value)));
const visibleUploads = computed(() =>
  uploads.value.filter((upload) => markerIds.value.has(upload.id)),
);
const busy = computed(() => visibleUploads.value.length > 0);
const previewHtml = computed(() => renderReview(text.value));
const hintId = computed(() => `${props.id}-hint`);

watch(busy, (value) => emit('busy', value));

watch(model, (value) => {
  if (value !== text.value) text.value = value;
});

watch(text, (value) => {
  if (props.draftKey === null) return;
  if (value === props.saved) drafts.clear(props.draftKey);
  else drafts.write(props.draftKey, value);
});

function setText(value: string): void {
  text.value = value;
  model.value = value;
}

function onInput(event: Event): void {
  setText((event.target as HTMLTextAreaElement).value);
}

onMounted(() => {
  if (props.draftKey === null) return;
  const draft = drafts.read(props.draftKey);
  if (draft === null) return;
  if (draft.text === props.saved) {
    drafts.clear(props.draftKey);
    return;
  }
  if (draft.text === text.value) return;
  setText(draft.text);
  restored.value = true;
});

onBeforeUnmount(() => {
  for (const upload of uploads.value) URL.revokeObjectURL(upload.preview);
});

function discardDraft(): void {
  setText(props.saved);
  restored.value = false;
  if (props.draftKey !== null) drafts.clear(props.draftKey);
}

function nextId(): string {
  sequence += 1;
  return `${Date.now().toString(36)}${sequence.toString(36)}`;
}

async function add(files: File[]): Promise<void> {
  if (!props.canUpload || props.disabled || files.length === 0) return;
  const created: ReviewUpload[] = files.map((file) => ({
    id: nextId(),
    file,
    preview: URL.createObjectURL(file),
    status: 'uploading',
    error: null,
  }));
  const area = field.value;
  const current = text.value;
  const start = area && mode.value === 'write' ? area.selectionStart : current.length;
  const end = area && mode.value === 'write' ? area.selectionEnd : current.length;
  const inserted = insertAtCaret(
    current,
    start,
    end,
    created.map((upload) => uploadMarker(upload.id, messages.reviewEditor.uploadingMarker)),
  );
  setText(inserted.text);
  uploads.value = [...uploads.value, ...created];
  mode.value = 'write';
  await nextTick();
  field.value?.focus({ preventScroll: true });
  field.value?.setSelectionRange(inserted.caret, inserted.caret);
  await Promise.all(created.map((upload) => send(upload.id)));
}

function update(id: string, change: Partial<ReviewUpload>): void {
  uploads.value = uploads.value.map((upload) =>
    upload.id === id ? { ...upload, ...change } : upload,
  );
}

function forget(id: string): void {
  const upload = uploads.value.find((candidate) => candidate.id === id);
  if (upload) URL.revokeObjectURL(upload.preview);
  uploads.value = uploads.value.filter((candidate) => candidate.id !== id);
}

function relabel(id: string, label: string): void {
  setText(replaceUploadMarker(text.value, id, uploadMarker(id, label)));
}

async function send(id: string): Promise<void> {
  const upload = uploads.value.find((candidate) => candidate.id === id);
  if (!upload) return;
  update(id, { status: 'uploading', error: null });
  relabel(id, messages.reviewEditor.uploadingMarker);
  try {
    const stored = await api.images.uploadImage(upload.file);
    setText(replaceUploadMarker(text.value, id, `![](${stored.ref})`));
    forget(id);
  } catch (cause) {
    update(id, { status: 'failed', error: cause });
    relabel(id, messages.reviewEditor.failedMarker);
  }
}

function remove(id: string): void {
  setText(stripUploadMarker(text.value, id));
  forget(id);
}

function onPaste(event: ClipboardEvent): void {
  const files = imageFiles(event.clipboardData?.files);
  if (files.length === 0 || !props.canUpload) return;
  event.preventDefault();
  void add(files);
}

function carriesFiles(event: DragEvent): boolean {
  return event.dataTransfer?.types.includes('Files') ?? false;
}

function onDragOver(event: DragEvent): void {
  if (!carriesFiles(event)) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = props.canUpload ? 'copy' : 'none';
  dragging.value = props.canUpload;
}

function onDragLeave(): void {
  dragging.value = false;
}

function onDrop(event: DragEvent): void {
  if (!carriesFiles(event)) return;
  event.preventDefault();
  dragging.value = false;
  void add(imageFiles(event.dataTransfer?.files));
}

function choose(): void {
  picker.value?.click();
}

function onPicked(event: Event): void {
  const input = event.target as HTMLInputElement;
  const files = imageFiles(input.files);
  input.value = '';
  void add(files);
}

function failure(upload: ReviewUpload): string {
  return upload.error ? errorMessage(upload.error, messages) : messages.reviewEditor.failed;
}
</script>

<template>
  <div class="review-editor" :class="{ dragging }">
    <p v-if="restored" class="restored notice" role="status">
      <span>{{ messages.reviewEditor.restored }}</span>
      <button type="button" class="link" data-test="discard-draft" @click="discardDraft">
        {{ messages.reviewEditor.discardDraft }}
      </button>
    </p>
    <div class="toolbar">
      <div class="modes" role="group" :aria-label="messages.reviewEditor.modes">
        <button
          type="button"
          class="chip"
          data-test="mode-write"
          :aria-pressed="mode === 'write'"
          @click="mode = 'write'"
        >
          {{ messages.reviewEditor.write }}
        </button>
        <button
          type="button"
          class="chip"
          data-test="mode-preview"
          :aria-pressed="mode === 'preview'"
          @click="mode = 'preview'"
        >
          {{ messages.reviewEditor.preview }}
        </button>
      </div>
      <template v-if="canUpload">
        <button
          type="button"
          class="chip attach"
          data-test="attach"
          :disabled="disabled"
          @click="choose"
        >
          {{ messages.reviewEditor.attach }}
        </button>
        <input
          ref="picker"
          class="visually-hidden"
          type="file"
          accept="image/*"
          multiple
          tabindex="-1"
          aria-hidden="true"
          data-test="attach-input"
          @change="onPicked"
        />
      </template>
    </div>
    <div class="panes" :data-mode="mode">
      <div class="pane write">
        <textarea
          :id="id"
          ref="field"
          :value="text"
          :rows="rows"
          :disabled="disabled"
          :aria-describedby="canUpload ? hintId : undefined"
          @input="onInput"
          @paste="onPaste"
          @dragover="onDragOver"
          @dragleave="onDragLeave"
          @drop="onDrop"
        />
        <p v-if="dragging" class="drop" aria-hidden="true">{{ messages.reviewEditor.dropHere }}</p>
      </div>
      <div
        class="pane preview"
        data-test="review-preview"
        :aria-label="messages.reviewEditor.preview"
      >
        <!-- eslint-disable-next-line vue/no-v-html -->
        <div v-if="previewHtml" class="review-body" v-html="previewHtml"></div>
        <p v-else class="muted">{{ messages.reviewEditor.emptyPreview }}</p>
      </div>
    </div>
    <ul v-if="visibleUploads.length > 0" class="uploads" aria-live="polite">
      <li
        v-for="upload in visibleUploads"
        :key="upload.id"
        class="upload"
        :data-status="upload.status"
        data-test="upload"
      >
        <img :src="upload.preview" alt="" class="thumb" />
        <span class="state">
          <span v-if="upload.status === 'uploading'" class="spinner" aria-hidden="true"></span>
          <span :class="{ error: upload.status === 'failed' }">
            {{ upload.status === 'uploading' ? messages.reviewEditor.uploading : failure(upload) }}
          </span>
        </span>
        <template v-if="upload.status === 'failed'">
          <button type="button" class="chip" data-test="retry" @click="send(upload.id)">
            {{ messages.reviewEditor.retry }}
          </button>
          <button type="button" class="chip" data-test="remove" @click="remove(upload.id)">
            {{ messages.reviewEditor.remove }}
          </button>
        </template>
      </li>
    </ul>
    <p v-if="canUpload" :id="hintId" class="muted hint">{{ messages.reviewEditor.hint }}</p>
  </div>
</template>

<style scoped>
.review-editor {
  container-type: inline-size;
  display: grid;
  gap: var(--s-2);
  width: 100%;
  min-width: 0;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-2);
}

.modes {
  display: flex;
  gap: var(--s-2);
}

.attach {
  margin-left: auto;
}

.panes {
  display: grid;
  gap: var(--s-3);
}

.pane {
  position: relative;
  min-width: 0;
}

.panes[data-mode='write'] .preview,
.panes[data-mode='preview'] .write {
  display: none;
}

textarea {
  display: block;
  width: 100%;
  min-height: 12rem;
  resize: vertical;
}

.dragging textarea {
  border-color: var(--primary);
  border-style: dashed;
}

.drop {
  position: absolute;
  inset: auto var(--s-2) var(--s-2);
  margin: 0;
  padding: var(--s-1) var(--s-2);
  border-radius: var(--r-sm);
  background: var(--surface-high);
  font-size: var(--t-small);
  pointer-events: none;
}

.preview {
  min-height: 12rem;
  padding: 10px 12px;
  border: 1px solid var(--outline);
  border-radius: var(--r-sm);
  background: var(--surface);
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

.uploads {
  display: grid;
  gap: var(--s-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.upload {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-2);
  font-size: var(--t-small);
}

.thumb {
  width: 40px;
  height: 40px;
  object-fit: cover;
  border-radius: var(--r-sm);
  background: var(--surface-high);
}

.state {
  display: inline-flex;
  flex: 1;
  align-items: center;
  gap: var(--s-2);
  min-width: 0;
}

.error {
  color: var(--danger);
}

.spinner {
  width: 14px;
  height: 14px;
  border: 2px solid var(--outline-strong);
  border-top-color: var(--primary);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

.restored {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--s-2);
  margin: 0;
}

.link {
  padding: 0;
  min-height: 0;
  border: 0;
  background: none;
  color: var(--primary);
  text-decoration: underline;
}

.hint {
  margin: 0;
  font-size: var(--t-small);
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .spinner {
    animation-duration: 2.4s;
  }
}

@container (min-width: 640px) {
  .modes {
    display: none;
  }

  .panes {
    grid-template-columns: 1fr 1fr;
  }

  .panes[data-mode] .write,
  .panes[data-mode] .preview {
    display: block;
  }

  .write textarea {
    height: 100%;
  }

  .preview {
    max-height: 32rem;
    overflow-y: auto;
  }
}
</style>
