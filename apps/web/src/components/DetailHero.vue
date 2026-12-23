<script setup lang="ts">
import { computed } from 'vue';
import type { MediaStatus } from '@metrack/domain';
import type { AnyDetail } from '../api/AnyDetail';
import { useMessages } from '../composables/useMessages';
import { readDetailFacts } from '../logic/readDetailFacts';
import { formatDuration } from '../logic/formatDuration';
import HeroLayout from './HeroLayout.vue';
import PendingBadge from './PendingBadge.vue';
import RatingBadge from './RatingBadge.vue';
import StatusBadge from './StatusBadge.vue';

const messages = useMessages();
const props = defineProps<{
  detail: AnyDetail;
  title: string;
  eyebrow: string;
  status: MediaStatus | null;
  fallback?: { cover: string | null; banner: string | null } | null;
  watched?: number | null;
}>();

const facts = computed(() => readDetailFacts(props.detail));
const timeText = computed(() =>
  facts.value.timeSpentMinutes === null ? null : formatDuration(facts.value.timeSpentMinutes),
);
const cover = computed(() => {
  const own = 'cover' in props.detail ? props.detail.cover : null;
  return own ?? props.fallback?.cover ?? null;
});
const banner = computed(() => {
  const own = 'banner' in props.detail ? props.detail.banner : null;
  return own ?? props.fallback?.banner ?? null;
});
const pending = computed(() => 'pendingReview' in props.detail && props.detail.pendingReview);
const premiereLabel = computed(() => {
  const { premiere, dateEstimated, year } = facts.value;
  if (premiere) return messages.hero.premiere(premiere);
  return dateEstimated && year ? messages.hero.estimatedYear(year) : year;
});
const meta = computed(() =>
  [
    props.eyebrow,
    premiereLabel.value,
    facts.value.episodeCount
      ? props.watched
        ? messages.seasons.watchedOf(props.watched, facts.value.episodeCount)
        : messages.hero.episodes(facts.value.episodeCount)
      : null,
  ]
    .filter(Boolean)
    .join(' · '),
);
</script>

<template>
  <HeroLayout :title="title" :meta="meta" :cover="cover" :banner="banner">
    <template #before-title><slot name="before-title" /></template>
    <template #state>
      <p v-if="facts.originalTitle && facts.originalTitle !== title" class="original">
        {{ facts.originalTitle }}
      </p>
      <div v-if="status || facts.rating !== null || pending" class="state">
        <StatusBadge v-if="status" :status="status" />
        <RatingBadge v-if="facts.rating !== null" :rating="facts.rating" />
        <PendingBadge v-if="pending" />
      </div>
    </template>
    <template #actions><slot name="actions" /></template>
    <div
      v-if="
        facts.overview || $slots.review || facts.genres.length || timeText || facts.durationUnknown
      "
      class="about"
    >
      <div class="text">
        <p v-if="facts.overview" class="overview">{{ facts.overview }}</p>
        <slot name="review" />
      </div>
      <dl class="facts">
        <template v-if="timeText || facts.durationUnknown">
          <dt>{{ messages.hero.timeSpent }}</dt>
          <dd>{{ timeText ?? messages.hero.noDuration }}</dd>
        </template>
        <template v-if="facts.genres.length">
          <dt>{{ messages.hero.genres }}</dt>
          <dd class="tags">
            <span v-for="genre in facts.genres" :key="genre" class="tag">{{ genre }}</span>
          </dd>
        </template>
        <template v-if="facts.people.length">
          <dt>{{ messages.hero.people }}</dt>
          <dd>{{ facts.people.join(', ') }}</dd>
        </template>
        <template v-if="facts.platforms.length">
          <dt>{{ messages.hero.platforms }}</dt>
          <dd>{{ facts.platforms.join(', ') }}</dd>
        </template>
        <template v-if="facts.cast.length">
          <dt>{{ messages.hero.cast }}</dt>
          <dd>{{ facts.cast.join(', ') }}</dd>
        </template>
      </dl>
    </div>
  </HeroLayout>
</template>

<style scoped>
.original {
  margin: 0;
  color: var(--muted);
}

.state {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-2) var(--s-4);
  margin-top: var(--s-1);
}

.state :deep(.badge) {
  font-size: var(--t-small);
}

.about {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) minmax(240px, 1fr);
  gap: var(--s-7);
  margin-top: var(--s-7);
  padding: 0 var(--s-6);
}

.no-banner .about {
  padding: 0;
}

.overview {
  max-width: 68ch;
  margin: 0;
  font-size: 17px;
  line-height: 1.7;
}

.facts {
  display: grid;
  gap: var(--s-1);
  margin: 0;
  align-content: start;
}

.facts dt {
  margin-top: var(--s-3);
  color: var(--muted);
  font-size: var(--t-label);
  font-weight: 500;
}

.facts dt:first-child {
  margin-top: 0;
}

.facts dd {
  margin: 0;
  line-height: 1.6;
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 2px !important;
}

.tag {
  padding: 3px 10px;
  border: 1px solid var(--outline);
  border-radius: 999px;
  font-size: var(--t-small);
}

@media (max-width: 899px) {
  .about {
    grid-template-columns: 1fr;
    gap: var(--s-5);
    margin-top: var(--s-5);
    padding: 0;
  }
}
</style>
