<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { MEDIA_TYPE_OF_COLLECTION, offersFillerSkip } from '@metrack/domain';
import type {
  Collection,
  Season,
  SeasonEpisodesResponse,
  SeasonEpisodesUpdateResponse,
  SeriesDetail,
  TimeEntriesResponse,
  UnmatchedEpisode,
  VideogameDetail,
} from '@metrack/domain';
import type { AnyDetail } from '../api/AnyDetail';
import AppIcon from '../components/AppIcon.vue';
import DetailHero from '../components/DetailHero.vue';
import ErrorNotice from '../components/ErrorNotice.vue';
import FollowToggle from '../components/FollowToggle.vue';
import GameDlcList from '../components/GameDlcList.vue';
import ManagePanel from '../components/ManagePanel.vue';
import PublicShare from '../components/PublicShare.vue';
import QuickActions from '../components/QuickActions.vue';
import ReviewPanel from '../components/ReviewPanel.vue';
import SeasonEpisodes from '../components/SeasonEpisodes.vue';
import SeasonOwnHistory from '../components/SeasonOwnHistory.vue';
import SteamAchievements from '../components/SteamAchievements.vue';
import TitleFriends from '../components/TitleFriends.vue';
import TimeSpentSection from '../components/TimeSpentSection.vue';
import SkipFiller from '../components/SkipFiller.vue';
import RestartSeries from '../components/RestartSeries.vue';
import SeasonList from '../components/SeasonList.vue';
import SeasonOrderingNotices from '../components/SeasonOrderingNotices.vue';
import UnmatchedEpisodes from '../components/UnmatchedEpisodes.vue';
import { useApi } from '../composables/useApi';
import { useMessages } from '../composables/useMessages';
import { useSession } from '../composables/useSession';
import { isDetailPublished } from '../logic/isDetailPublished';
import { isTracked } from '../logic/fieldSchemas';
import { mediaSourceUrl } from '../logic/mediaSourceUrl';
import { publicEntryUrl } from '../logic/publicEntryUrl';
import { publicHandle } from '../logic/publicHandle';
import { seasonWatched } from '../logic/seasonWatched';
import { withTracking } from '../logic/withTracking';

const messages = useMessages();
const props = defineProps<{ collection: Collection; id: number }>();

const api = useApi();
const session = useSession();
const detail = ref<AnyDetail | null>(null);
const error = ref<unknown>(null);
let ticket = 0;

const type = computed(() => MEDIA_TYPE_OF_COLLECTION[props.collection]);
const followCollection = computed(() =>
  props.collection === 'movies' || props.collection === 'series' ? props.collection : null,
);
const series = computed(() =>
  props.collection === 'series' ? (detail.value as SeriesDetail | null) : null,
);
const fillerOffered = computed(() => series.value !== null && offersFillerSkip(series.value));
const game = computed(() =>
  props.collection === 'games' ? (detail.value as unknown as VideogameDetail | null) : null,
);
const steamGame = computed(() => {
  const shown = game.value;
  if (!shown) return null;
  const base = shown.parentId === null ? shown : shown.parent;
  return base?.steamAppId ? shown : null;
});
const seasonOf = computed(() =>
  props.collection === 'seasons' ? (detail.value as unknown as Season | null) : null,
);
const trackedStatus = computed(() =>
  detail.value && isTracked(props.collection) && 'status' in detail.value
    ? detail.value.status
    : null,
);
const parent = ref<SeriesDetail | null>(null);
const sourceUrl = computed(() =>
  detail.value ? mediaSourceUrl(props.collection, detail.value, parent.value) : null,
);
const sourceLabel = computed(() => {
  if (props.collection === 'games') return messages.detail.viewOnSteam;
  if (props.collection === 'books') return messages.detail.viewOnOpenLibrary;
  return messages.detail.viewOnTmdb;
});
const timeCollection = computed(() =>
  props.collection === 'games' || props.collection === 'books' ? props.collection : null,
);
const TIME_HASH = '#time-spent';
const timeLoaded = ref(false);
const timeSection = ref<InstanceType<typeof TimeSpentSection> | null>(null);
const route = useRoute();
const seasonUnmatched = ref<UnmatchedEpisode[]>([]);

const unmatchedSource = computed(() => {
  if (series.value) {
    return {
      unmatched: series.value.unmatched ?? [],
      tmdbId: series.value.tmdbId,
      known: series.value.seasons.map((s) => s.tmdbSeasonNumber ?? s.number),
      only: undefined,
    };
  }
  if (!seasonOf.value) return null;
  const number = seasonOf.value.tmdbSeasonNumber ?? seasonOf.value.number;
  return {
    unmatched: seasonUnmatched.value,
    tmdbId: parent.value?.tmdbId ?? null,
    known: [number],
    only: number,
  };
});

async function load(): Promise<void> {
  const mine = ++ticket;
  try {
    const result = (await api.library.getDetail(props.collection, props.id)) as AnyDetail;
    if (mine !== ticket) return;
    detail.value = result;
    error.value = null;
    parent.value = null;
    seasonUnmatched.value = [];
    if (props.collection === 'seasons') {
      const resultParent = await api.library
        .getDetail('series', (result as unknown as Season).seriesId)
        .catch(() => null);
      if (mine === ticket) parent.value = resultParent;
    }
  } catch (cause) {
    if (mine !== ticket) return;
    detail.value = null;
    error.value = cause;
  }
}

function onTimeEntries(answer: TimeEntriesResponse): void {
  timeLoaded.value = true;
  if (detail.value && 'timeSpentMinutes' in detail.value) {
    detail.value.timeSpentMinutes = answer.totalMinutes;
  }
}

function setFollowing(value: boolean): void {
  if (detail.value && 'follow' in detail.value) detail.value.follow = value;
}

function onSaved(updated: AnyDetail): void {
  detail.value =
    props.collection === 'series' && series.value
      ? ({ ...series.value, ...updated } as AnyDetail)
      : updated;
}

function onEpisodes(update: SeasonEpisodesUpdateResponse): void {
  if (seasonOf.value) detail.value = withTracking(seasonOf.value, update) as unknown as AnyDetail;
}

const hasCatalog = ref<boolean | null>(null);

function onEpisodesLoaded(data: SeasonEpisodesResponse): void {
  hasCatalog.value = data.source !== 'numbers';
  seasonUnmatched.value = data.unmatched ?? [];
}

const watchedEpisodes = computed(() => (seasonOf.value ? seasonWatched(seasonOf.value) : null));

const titleText = computed(() => {
  if (!detail.value) return '';
  if ('title' in detail.value && detail.value.title) return detail.value.title;
  return `${messages.typeLabels.season} ${seasonOf.value?.number ?? ''}`;
});
const eyebrow = computed(() => messages.typeLabels[type.value]);
const publicUrl = computed(() => {
  const handle = publicHandle(session.publicPage.value);
  if (!handle || !detail.value) return null;
  if (!isDetailPublished(props.collection, detail.value, parent.value)) return null;
  return publicEntryUrl(window.location.origin, handle, props.collection, detail.value.id);
});

watch([() => route.hash, timeLoaded], ([hash, loaded]) => {
  if (hash === TIME_HASH && loaded) void nextTick(() => timeSection.value?.reveal(false));
});

watch(
  () => [props.collection, props.id],
  () => {
    detail.value = null;
    error.value = null;
    hasCatalog.value = null;
    timeLoaded.value = false;
    void load();
  },
  { immediate: true },
);
</script>

<template>
  <article v-if="detail" class="detail">
    <DetailHero
      :detail="detail"
      :title="titleText"
      :eyebrow="eyebrow"
      :status="trackedStatus"
      :fallback="parent"
      :watched="watchedEpisodes"
    >
      <template #before-title>
        <RouterLink v-if="seasonOf" :to="`/series/${seasonOf.seriesId}`" class="back tap">
          <AppIcon name="back" :size="18" />
          {{ parent?.title ?? `${messages.detail.seasonOf} #${seasonOf.seriesId}` }}
        </RouterLink>
        <RouterLink
          v-else-if="game?.parent"
          :to="`/games/${game.parent.id}`"
          class="back tap"
          data-test="game-base-link"
        >
          <AppIcon name="back" :size="18" />
          {{ `${messages.detail.dlcOf} ${game.parent.title}` }}
        </RouterLink>
      </template>
      <template #actions>
        <FollowToggle
          v-if="followCollection && 'follow' in detail"
          :id="detail.id"
          :collection="followCollection"
          :following="detail.follow"
          @changed="setFollowing"
        />
        <QuickActions
          v-if="trackedStatus"
          :collection="collection"
          :detail="detail"
          :episode-mode="hasCatalog === true"
          @saved="onSaved"
          @time="timeSection?.reveal(true)"
        />
        <RouterLink :to="`/${collection}/${detail.id}/edit`" class="button">
          <AppIcon name="edit" :size="18" />
          {{ messages.hero.edit }}
        </RouterLink>
        <a
          v-if="sourceUrl"
          :href="sourceUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="source-link tap"
        >
          {{ sourceLabel }}
        </a>
        <PublicShare v-if="publicUrl" :url="publicUrl" :title="titleText" />
      </template>
      <template v-if="trackedStatus" #review>
        <ReviewPanel :collection="collection" :detail="detail" @saved="onSaved" />
      </template>
    </DetailHero>

    <TitleFriends :id="id" :key="`${collection}-${id}`" :collection="collection" />

    <TimeSpentSection
      v-if="timeCollection"
      :id="detail.id"
      ref="timeSection"
      :collection="timeCollection"
      @changed="onTimeEntries"
    />

    <GameDlcList
      v-if="game && game.dlcs.length > 0"
      :dlcs="game.dlcs"
      :title="messages.detail.sectionDlcs"
    />

    <SteamAchievements v-if="steamGame" :game="steamGame" @refreshed="load" />

    <UnmatchedEpisodes
      v-if="unmatchedSource"
      :unmatched="unmatchedSource.unmatched"
      :tmdb-id="unmatchedSource.tmdbId"
      :known-seasons="unmatchedSource.known"
      :only="unmatchedSource.only"
    />

    <SeasonOrderingNotices
      v-if="series && series.otherOrderings?.length"
      :series-id="series.id"
      :notices="series.otherOrderings"
      @changed="load"
    />

    <SeasonList v-if="series" :seasons="series.seasons" :series-cover="series.cover" />

    <RestartSeries v-if="series" :seasons="series.seasons" @changed="load" />

    <SkipFiller v-if="series && fillerOffered" :series-id="series.id" @changed="load" />

    <SeasonEpisodes
      v-if="seasonOf"
      :season-id="seasonOf.id"
      :series-id="seasonOf.seriesId"
      :status="seasonOf.status"
      :rewatches="seasonOf.rewatches"
      :finished-at="seasonOf.finishedAt"
      :wants-rewatch="seasonOf.wantsRewatch"
      @updated="onEpisodes"
      @loaded="onEpisodesLoaded"
    />

    <SeasonOwnHistory
      v-if="seasonOf && hasCatalog === false && trackedStatus"
      :season="seasonOf"
      @updated="onSaved"
    />

    <ManagePanel
      :collection="collection"
      :detail="detail"
      :title="titleText"
      :fallback="parent"
      @load="load"
      @saved="onSaved"
    />
  </article>
  <ErrorNotice :error="error" :collection="collection" />
  <p v-if="!detail && !error" class="muted">{{ messages.common.loading }}</p>
</template>

<style scoped>
.detail {
  max-width: 1120px;
  margin: 0 auto;
}

.source-link {
  color: var(--muted);
  font-size: var(--t-small);
  text-decoration: underline;
}

.source-link:hover {
  color: var(--on-surface);
}

.back {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-bottom: var(--s-1);
  color: var(--muted);
  font-size: var(--t-small);
  font-weight: 500;
}

.back:hover {
  color: var(--on-surface);
  text-decoration: none;
}
</style>
