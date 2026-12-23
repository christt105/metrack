<script setup lang="ts">
import { ref } from 'vue';
import {
  REACTION_EMOJIS,
  REACTION_GLYPHS,
  type CommunityEntry,
  type ReactionCounts,
  type ReactionEmoji,
} from '@metrack/domain';
import { useApi } from '../composables/useApi';
import { useMessages } from '../composables/useMessages';
import { toggleReaction } from '../logic/community/toggleReaction';
import ErrorNotice from './ErrorNotice.vue';

const props = defineProps<{ entry: CommunityEntry }>();
const emit = defineEmits<{ changed: [mine: ReactionEmoji | null, counts: ReactionCounts] }>();
const api = useApi();
const messages = useMessages();
const busy = ref(false);
const error = ref<unknown>(null);

async function react(emoji: ReactionEmoji): Promise<void> {
  if (busy.value) return;
  const { person, collection, id, reactions, myReaction } = props.entry;
  const next = myReaction === emoji ? null : emoji;
  busy.value = true;
  error.value = null;
  try {
    await api.community.react(person.handle, collection, id, next);
    emit('changed', next, toggleReaction(reactions, myReaction, next));
  } catch (cause) {
    error.value = cause;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div>
    <div class="reactions" role="group" :aria-label="messages.community.entry.reactions">
      <button
        v-for="emoji in REACTION_EMOJIS"
        :key="emoji"
        type="button"
        class="reaction"
        :data-reaction="emoji"
        :aria-pressed="entry.myReaction === emoji"
        :title="messages.community.reactionLabels[emoji]"
        @click="react(emoji)"
      >
        <span role="img" :aria-label="messages.community.reactionLabels[emoji]">{{
          REACTION_GLYPHS[emoji]
        }}</span>
        <span v-if="entry.reactions[emoji]" class="count">{{ entry.reactions[emoji] }}</span>
      </button>
    </div>
    <ErrorNotice :error="error" />
  </div>
</template>

<style scoped>
.reactions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--s-2);
}

.reaction {
  min-width: 48px;
  padding: 6px 12px;
  border-radius: 999px;
  background: transparent;
  font-size: 18px;
}

.reaction[aria-pressed='true'] {
  border-color: var(--primary);
  background: var(--surface-high);
}

.count {
  font-size: var(--t-small);
}
</style>
