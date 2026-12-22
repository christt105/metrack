<script setup lang="ts">
import type { CommunityEntry, EntryComment } from '@metrack/domain';
import { useApi } from '../composables/useApi';
import { useMessages } from '../composables/useMessages';
import CommentForm from './CommentForm.vue';
import CommentItem from './CommentItem.vue';

const props = defineProps<{ entry: CommunityEntry }>();
const emit = defineEmits<{ changed: [comments: EntryComment[]] }>();
const api = useApi();
const messages = useMessages();

async function write(body: string): Promise<void> {
  const { person, collection, id } = props.entry;
  const comment = await api.community.comment(person.handle, collection, id, body);
  emit('changed', [...props.entry.comments, comment]);
}

function replace(edited: EntryComment): void {
  emit(
    'changed',
    props.entry.comments.map((comment) => (comment.id === edited.id ? edited : comment)),
  );
}

function drop(id: number): void {
  emit(
    'changed',
    props.entry.comments.filter((comment) => comment.id !== id),
  );
}
</script>

<template>
  <section aria-labelledby="comments-title">
    <h2 id="comments-title">{{ messages.community.entry.comments }}</h2>
    <p v-if="entry.comments.length === 0" class="muted">
      {{ messages.community.entry.noComments }}
    </p>
    <ol v-else class="comments">
      <CommentItem
        v-for="comment in entry.comments"
        :key="comment.id"
        :comment="comment"
        @edited="replace"
        @deleted="drop(comment.id)"
      />
    </ol>
    <CommentForm
      :label="messages.community.entry.write"
      :action="messages.community.entry.send"
      :note="messages.community.entry.note(entry.person.name)"
      :submit="write"
    />
  </section>
</template>

<style scoped>
.comments {
  margin: 0 0 var(--s-5);
  padding: 0;
  border-top: 1px solid var(--outline);
  list-style: none;
}
</style>
