<script setup lang="ts">
import type { CommunityPerson } from '@metrack/domain';
import CommunityFollowButton from './CommunityFollowButton.vue';
import CommunityNotifyButton from './CommunityNotifyButton.vue';

defineProps<{ person: CommunityPerson }>();
const emit = defineEmits<{
  changed: [change: Partial<Pick<CommunityPerson, 'following' | 'notify'>>];
}>();
</script>

<template>
  <div class="actions">
    <CommunityNotifyButton
      v-if="person.following"
      :person="person"
      @changed="emit('changed', { notify: $event })"
    />
    <CommunityFollowButton
      :person="person"
      @changed="emit('changed', { following: $event, notify: $event })"
    />
  </div>
</template>

<style scoped>
.actions {
  display: flex;
  align-items: center;
  gap: var(--s-1);
  white-space: nowrap;
}
</style>
