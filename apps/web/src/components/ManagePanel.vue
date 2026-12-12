<script setup lang="ts">
import { computed } from 'vue';
import { MEDIA_TYPE_OF_COLLECTION } from '@metrack/domain';
import type { Collection, Season, SeriesDetail, VideogameDetail } from '@metrack/domain';
import type { AnyDetail } from '../api/AnyDetail';
import { useMessages } from '../composables/useMessages';
import { isTracked } from '../logic/fieldSchemas';
import { viewingMediumOfCollection } from '../logic/viewingMediumOfCollection';
import ArtworkPanel from './ArtworkPanel.vue';
import DeleteEntry from './DeleteEntry.vue';
import GameParentPanel from './GameParentPanel.vue';
import ManageDisclosure from './ManageDisclosure.vue';
import ManageGroup from './ManageGroup.vue';
import MetadataRefresh from './MetadataRefresh.vue';
import RewatchList from './RewatchList.vue';
import SeasonOrderingPanel from './SeasonOrderingPanel.vue';

const messages = useMessages();
const props = defineProps<{
  collection: Collection;
  detail: AnyDetail;
  title: string;
  fallback: { cover: string | null; banner: string | null } | null;
}>();
const emit = defineEmits<{ load: []; saved: [detail: AnyDetail] }>();

const viewingMedium = computed(() => viewingMediumOfCollection(props.collection));
const type = computed(() => MEDIA_TYPE_OF_COLLECTION[props.collection]);
const refreshable = computed(() => props.collection === 'movies' || props.collection === 'series');
const series = computed(() =>
  props.collection === 'series' ? (props.detail as SeriesDetail) : null,
);
const game = computed(() =>
  props.collection === 'games' ? (props.detail as unknown as VideogameDetail) : null,
);
const seasonOf = computed(() =>
  props.collection === 'seasons' ? (props.detail as unknown as Season) : null,
);
const trackedStatus = computed(() =>
  isTracked(props.collection) && 'status' in props.detail ? props.detail.status : null,
);
const rewatches = computed(() => ('rewatches' in props.detail ? props.detail.rewatches : []));
const viewingsTitle = computed(() => messages.manage.viewings[viewingMedium.value]);
const hasUnlinkedSeasons = computed(() =>
  (series.value?.seasons ?? []).some((s) => s.number >= 1 && s.tmdbSeasonNumber === null),
);
const redirectTo = computed(() => (seasonOf.value ? `/series/${seasonOf.value.seriesId}` : '/'));

function onArtwork(updated: AnyDetail): void {
  emit('saved', updated);
  emit('load');
}
</script>

<template>
  <section class="manage" aria-labelledby="manage-title">
    <h2 id="manage-title">{{ messages.manage.title }}</h2>
    <p class="muted intro">{{ messages.manage.intro }}</p>
    <div class="groups">
      <ManageGroup v-if="trackedStatus && collection !== 'seasons'" :title="viewingsTitle">
        <RewatchList
          :id="detail.id"
          :collection="collection"
          :rewatches="rewatches"
          :completed="trackedStatus === 'completed'"
          @updated="emit('saved', $event)"
        />
      </ManageGroup>
      <ManageDisclosure :title="messages.manage.images" :hint="messages.manage.imagesHint">
        <ArtworkPanel
          :collection="collection"
          :detail="detail"
          :fallback="fallback"
          @updated="onArtwork"
        />
      </ManageDisclosure>
      <ManageDisclosure
        v-if="game"
        :title="messages.manage.baseGame"
        :hint="messages.manage.baseGameHint"
      >
        <GameParentPanel :game="game" @changed="emit('load')" />
      </ManageDisclosure>
      <SeasonOrderingPanel
        v-if="series && series.tmdbId !== null"
        :series-id="series.id"
        :has-unlinked-seasons="hasUnlinkedSeasons"
        @changed="emit('load')"
      />
      <ManageGroup v-if="refreshable" :title="messages.manage.metadata">
        <MetadataRefresh
          :id="detail.id"
          :type="type"
          :fetched-at="detail.fetchedAt"
          @refreshed="emit('load')"
        />
      </ManageGroup>
      <ManageGroup class="danger-zone" :title="messages.manage.dangerZone">
        <DeleteEntry
          :id="detail.id"
          :collection="collection"
          :title="title"
          :redirect-to="redirectTo"
        />
      </ManageGroup>
    </div>
  </section>
</template>

<style scoped>
.manage {
  margin-top: var(--s-7);
}

.intro {
  margin: 0 0 var(--s-4);
}

.groups {
  display: grid;
  gap: var(--s-3);
}

.groups :deep(.panel) {
  margin-bottom: 0;
}

.danger-zone {
  margin-top: var(--s-4);
  border-color: var(--danger);
}
</style>
