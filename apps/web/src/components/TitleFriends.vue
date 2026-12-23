<script setup lang="ts">
import { onMounted, ref, useId } from 'vue';
import {
  communityEntryPath,
  MEDIA_TYPE_OF_COLLECTION,
  type Collection,
  type TitleFriend,
} from '@metrack/domain';
import { useApi } from '../composables/useApi';
import { useMessages } from '../composables/useMessages';
import { progressText } from '../logic/community/progressText';
import CommunityAvatar from './CommunityAvatar.vue';
import RatingBadge from './RatingBadge.vue';

const props = defineProps<{ collection: Collection; id: number }>();
const api = useApi();
const messages = useMessages();
const titleId = useId();
const friends = ref<TitleFriend[]>([]);
const type = MEDIA_TYPE_OF_COLLECTION[props.collection];

function textOf({ progress, status }: TitleFriend): string {
  if (progress) return progressText(progress, messages.community.progress);
  if (!status || type === 'series' || type === 'season') return '';
  return messages.community.titleStatus(type, status);
}

onMounted(async () => {
  try {
    friends.value = await api.community.titleFriends(props.collection, props.id);
  } catch {
    friends.value = [];
  }
});
</script>

<template>
  <section v-if="friends.length > 0" class="friends" :aria-labelledby="titleId">
    <h2 :id="titleId">{{ messages.community.friends }}</h2>
    <ul>
      <li v-for="friend in friends" :key="friend.person.id">
        <RouterLink class="friend" :to="communityEntryPath(friend.person.handle, type, id)">
          <CommunityAvatar :src="friend.person.avatar" />
          <span class="words">
            <span
              ><strong>{{ friend.person.name }}</strong> {{ textOf(friend) }}</span
            >
            <RatingBadge v-if="friend.rating !== null" :rating="friend.rating" :size="16" />
          </span>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.friends {
  margin-bottom: var(--s-7);
}

ul {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: var(--s-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.friend {
  display: flex;
  align-items: center;
  gap: var(--s-3);
  height: 100%;
  min-height: 44px;
  padding: var(--s-3);
  border: 1px solid var(--outline);
  border-radius: var(--r-md);
  background: var(--surface-low);
  color: var(--on-surface);
}

.words {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
