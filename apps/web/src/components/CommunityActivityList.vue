<script setup lang="ts">
import { computed, ref } from 'vue';
import { communityDay, communityEntryPath, shiftDay, type CommunityFeed } from '@metrack/domain';
import { useLocale } from '../composables/useLocale';
import { useMessages } from '../composables/useMessages';
import { activityText } from '../logic/community/activityText';
import CommunityAvatar from './CommunityAvatar.vue';
import ErrorNotice from './ErrorNotice.vue';

const props = defineProps<{
  feed: CommunityFeed;
  empty: string;
  loadOlder: (from: string) => Promise<CommunityFeed>;
}>();
const messages = useMessages();
const locale = useLocale();
const older = ref<CommunityFeed | null>(null);
const truncatedDays = ref<string[]>([]);
const loading = ref(false);
const error = ref<unknown>(null);
const entries = computed(() => [...props.feed.entries, ...(older.value?.entries ?? [])]);
const next = computed(() => (older.value ? older.value.next : props.feed.next));
const today = communityDay(new Date().toISOString());
const yesterday = shiftDay(today, -1);

function dayLabel(day: string): string {
  if (day === today) return messages.community.today;
  if (day === yesterday) return messages.community.yesterday;
  return new Intl.DateTimeFormat(locale.language.value, {
    weekday: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${day}T00:00:00Z`));
}

async function more(): Promise<void> {
  if (!next.value) return;
  loading.value = true;
  error.value = null;
  try {
    const page = await props.loadOlder(next.value);
    if (page.truncatedDay) truncatedDays.value.push(page.truncatedDay);
    older.value = {
      entries: [...(older.value?.entries ?? []), ...page.entries],
      next: page.next,
    };
  } catch (cause) {
    error.value = cause;
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <p v-if="entries.length === 0" class="muted">{{ empty }}</p>
  <ul v-else class="activity-list">
    <li
      v-for="entry in entries"
      :key="`${entry.person.id}-${entry.day}-${entry.collection}-${entry.itemId}`"
    >
      <RouterLink
        class="activity"
        :to="communityEntryPath(entry.person.handle, entry.collection, entry.itemId)"
      >
        <CommunityAvatar :src="entry.person.avatar" />
        <span class="activity-text">
          <span>{{ activityText(entry, messages.community, locale.language.value) }}</span>
          <time class="muted" :datetime="entry.day">{{ dayLabel(entry.day) }}</time>
        </span>
        <span class="poster">
          <img v-if="entry.cover" :src="entry.cover" alt="" loading="lazy" decoding="async" />
        </span>
      </RouterLink>
    </li>
  </ul>
  <p
    v-for="day in [...(feed.truncatedDay ? [feed.truncatedDay] : []), ...truncatedDays]"
    :key="day"
    class="muted"
  >
    <time :datetime="day">{{ dayLabel(day) }}</time>. {{ messages.community.truncatedDay }}
  </p>
  <ErrorNotice :error="error" />
  <button v-if="next" type="button" class="ghost older" :disabled="loading" @click="more">
    {{ messages.community.older }}
  </button>
</template>

<style scoped>
.activity-list {
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--outline);
}

.activity {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--s-4);
  padding: var(--s-3) 0;
  border-bottom: 1px solid var(--outline);
  color: var(--on-surface);
}

.activity-text {
  display: grid;
  gap: var(--s-1);
  overflow-wrap: anywhere;
}

time {
  font-size: var(--t-label);
}

.poster {
  display: block;
  width: 44px;
  height: 60px;
  overflow: hidden;
  border-radius: var(--r-sm);
  background: var(--surface-high);
}

.poster img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.older {
  margin-top: var(--s-4);
}
</style>
