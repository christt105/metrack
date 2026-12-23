<script setup lang="ts">
import { computed, watch } from 'vue';
import { useRouter } from 'vue-router';
import { MEDIA_TYPE_OF_COLLECTION, type Collection } from '@metrack/domain';
import CommentThread from '../components/CommentThread.vue';
import CommunityAvatar from '../components/CommunityAvatar.vue';
import ErrorNotice from '../components/ErrorNotice.vue';
import HeroLayout from '../components/HeroLayout.vue';
import RatingBadge from '../components/RatingBadge.vue';
import ReactionBar from '../components/ReactionBar.vue';
import RelatedEntryList from '../components/RelatedEntryList.vue';
import ReviewQuote from '../components/ReviewQuote.vue';
import StatusBadge from '../components/StatusBadge.vue';
import { useApi } from '../composables/useApi';
import { useLoader } from '../composables/useLoader';
import { useLocale } from '../composables/useLocale';
import { useMessages } from '../composables/useMessages';
import { renderCommunityReview } from '../logic/community/renderCommunityReview';

const props = defineProps<{ handle: string; collection: Collection; id: number }>();
const api = useApi();
const messages = useMessages();
const locale = useLocale();
const router = useRouter();
const { data, loading, error, reload } = useLoader(() =>
  api.community.entry(props.handle, props.collection, props.id),
);
const entry = computed(() =>
  data.value?.id === props.id &&
  data.value.collection === props.collection &&
  data.value.person.handle.toLowerCase() === props.handle.toLowerCase()
    ? data.value
    : null,
);
const type = computed(() => MEDIA_TYPE_OF_COLLECTION[props.collection]);
const reviewHtml = computed(() =>
  entry.value?.review
    ? renderCommunityReview(entry.value.review, entry.value.person.handle, entry.value.links)
    : '',
);
const dates = computed(() => {
  if (!entry.value) return [];
  const { finishedAt, rewatches } = entry.value;
  const text = messages.community.entry;
  return [
    ...(finishedAt ? [text.finishedOn(dayText(finishedAt))] : []),
    ...(rewatches.length
      ? [
          text.againOn(
            new Intl.ListFormat(locale.language.value).format(rewatches.map((day) => dayText(day))),
          ),
        ]
      : []),
  ];
});

function dayText(day: string): string {
  return new Intl.DateTimeFormat(locale.language.value, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(`${day}T00:00:00Z`));
}

function followReviewLink(event: MouseEvent): void {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
    return;
  }
  const href = (event.target as Element).closest('a')?.getAttribute('href');
  if (!href?.startsWith('/people/')) return;
  event.preventDefault();
  void router.push(href);
}

watch(() => [props.handle, props.collection, props.id], reload);
</script>

<template>
  <div>
    <ErrorNotice v-if="!entry" :error="error" />
    <p v-if="loading && !entry" class="muted">{{ messages.common.loading }}</p>
    <article v-if="entry" class="community-entry">
      <HeroLayout
        :title="entry.title"
        :meta="messages.typeLabels[type]"
        :cover="entry.cover"
        :banner="entry.banner"
      >
        <template #before-title>
          <RouterLink class="person" :to="`/people/${entry.person.handle}`">
            <CommunityAvatar :src="entry.person.avatar" />
            <span>{{ entry.person.name }}</span>
          </RouterLink>
        </template>
        <template #state>
          <div v-if="entry.status || entry.rating !== null" class="state">
            <StatusBadge v-if="entry.status" :status="entry.status" />
            <RatingBadge v-if="entry.rating !== null" :rating="entry.rating" />
          </div>
          <p v-for="line in dates" :key="line" class="muted dates">{{ line }}</p>
        </template>
        <template #actions>
          <a :href="`/u/${entry.person.handle}/${type}/${entry.id}`">{{
            messages.community.publicPage
          }}</a>
        </template>
      </HeroLayout>
      <ReviewQuote
        v-if="reviewHtml"
        :label="messages.community.entry.review"
        :html="reviewHtml"
        @click="followReviewLink"
      />
      <ReactionBar
        :key="`reactions-${entry.collection}-${entry.id}`"
        :entry="entry"
        @changed="
          (mine, counts) => {
            if (entry) Object.assign(entry, { myReaction: mine, reactions: counts });
          }
        "
      />
      <RelatedEntryList
        v-if="entry.related?.entries.length"
        :title="messages.community.entry.related[entry.related.kind]"
        :handle="entry.person.handle"
        :entries="entry.related.entries"
      />
      <CommentThread
        :key="`comments-${entry.collection}-${entry.id}`"
        :entry="entry"
        @changed="
          (comments) => {
            if (entry) entry.comments = comments;
          }
        "
      />
    </article>
  </div>
</template>

<style scoped>
.community-entry {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--s-6);
}

.community-entry > :deep(.hero) {
  margin-bottom: 0;
}

.person {
  display: inline-flex;
  align-items: center;
  gap: var(--s-2);
  min-height: 44px;
  overflow-wrap: anywhere;
}

.state {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-2) var(--s-4);
}

.dates {
  margin: 0;
  font-size: var(--t-small);
}
</style>
