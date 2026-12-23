<script setup lang="ts">
import { computed, ref } from 'vue';
import type { EntryComment } from '@metrack/domain';
import { renderComment } from '@metrack/site/markdown';
import { useApi } from '../composables/useApi';
import { useLocale } from '../composables/useLocale';
import { useMessages } from '../composables/useMessages';
import CommentForm from './CommentForm.vue';
import CommunityAvatar from './CommunityAvatar.vue';
import ErrorNotice from './ErrorNotice.vue';

const props = defineProps<{ comment: EntryComment }>();
const emit = defineEmits<{ edited: [comment: EntryComment]; deleted: [] }>();
const api = useApi();
const messages = useMessages();
const locale = useLocale();
const editing = ref(false);
const busy = ref(false);
const error = ref<unknown>(null);
const html = computed(() => renderComment(props.comment.body));
const when = computed(() =>
  new Intl.DateTimeFormat(locale.language.value, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(props.comment.createdAt)),
);

async function edit(body: string): Promise<void> {
  emit('edited', await api.community.editComment(props.comment.id, body));
  editing.value = false;
}

async function remove(): Promise<void> {
  if (!window.confirm(messages.community.entry.deleteConfirm)) return;
  busy.value = true;
  error.value = null;
  try {
    await api.community.deleteComment(props.comment.id);
    emit('deleted');
  } catch (cause) {
    error.value = cause;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <li class="comment">
    <CommunityAvatar :src="comment.author.avatar" />
    <div class="content">
      <p class="about">
        <RouterLink v-if="comment.author.handle" :to="`/people/${comment.author.handle}`">{{
          comment.author.name
        }}</RouterLink>
        <strong v-else>{{ comment.author.name }}</strong>
        <time class="muted" :datetime="comment.createdAt">{{ when }}</time>
        <span v-if="comment.editedAt" class="muted">{{ messages.community.entry.edited }}</span>
      </p>
      <CommentForm
        v-if="editing"
        :label="messages.community.entry.editLabel"
        :action="messages.common.save"
        :initial="comment.body"
        :submit="edit"
        cancellable
        @cancel="editing = false"
      />
      <template v-else>
        <!-- eslint-disable-next-line vue/no-v-html -->
        <div class="body" dir="auto" v-html="html"></div>
        <div v-if="comment.own || comment.removable" class="actions">
          <button
            v-if="comment.own"
            type="button"
            class="ghost small"
            data-test="edit-comment"
            @click="editing = true"
          >
            {{ messages.common.edit }}
          </button>
          <button
            v-if="comment.removable"
            type="button"
            class="ghost small danger"
            data-test="delete-comment"
            :disabled="busy"
            @click="remove"
          >
            {{ messages.common.delete }}
          </button>
        </div>
      </template>
      <ErrorNotice :error="error" />
    </div>
  </li>
</template>

<style scoped>
.comment {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: var(--s-3);
  padding: var(--s-4) 0;
  border-bottom: 1px solid var(--outline);
}

.about {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px var(--s-2);
  margin: 0 0 var(--s-1);
  overflow-wrap: anywhere;
}

.about a,
.about strong {
  font-weight: 600;
}

.about time,
.about span {
  font-size: var(--t-label);
}

.body {
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.body > :deep(*) {
  margin: 0;
}

.body > :deep(* + *) {
  margin-top: var(--s-2);
}

.body :deep(ul),
.body :deep(ol) {
  padding-left: 1.4em;
}

.body :deep(blockquote) {
  padding: 2px 0 2px var(--s-3);
  border-left: 3px solid var(--primary);
}

.body :deep(blockquote > *) {
  margin: 0;
}

.body :deep(blockquote > * + *) {
  margin-top: var(--s-2);
}

.body :deep(hr) {
  border: 0;
  border-top: 1px solid var(--outline);
}

.body :deep(a) {
  color: var(--primary);
}

.body :deep(code) {
  padding: 2px 6px;
  border-radius: 6px;
  background: var(--surface-high);
  font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
  font-size: 0.88em;
}

.body :deep(pre) {
  overflow-x: auto;
  padding: var(--s-3);
  border-radius: var(--r-sm);
  background: var(--surface-high);
}

.body :deep(pre code) {
  padding: 0;
  background: none;
}

.actions {
  display: flex;
  gap: var(--s-1);
  margin: var(--s-1) 0 0 -12px;
}
</style>
