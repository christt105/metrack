<script setup lang="ts">
import { computed } from 'vue';
import { sizedImageUrl, type GameRelative } from '@metrack/domain';
import { useMessages } from '../composables/useMessages';
import { ratingDisplay } from '../logic/ratingDisplay';
import PendingBadge from './PendingBadge.vue';
import StatusBadge from './StatusBadge.vue';

const messages = useMessages();
const props = defineProps<{ dlcs: GameRelative[]; title: string }>();

const rows = computed(() =>
  props.dlcs.map((dlc) => {
    const { achievementsUnlocked: unlocked, achievementsTotal: total } = dlc;
    return {
      dlc,
      subtitle: [dlc.gameType ? messages.detail.gameTypes[dlc.gameType] : null, dlc.releaseDate]
        .filter(Boolean)
        .join(' · '),
      achievements:
        unlocked !== null && total !== null && total > 0
          ? {
              unlocked,
              total,
              label: `${messages.steam.achievements.title}: ${messages.steam.achievements.progress(unlocked, total)}`,
            }
          : null,
    };
  }),
);
</script>

<template>
  <section class="dlcs-section" aria-labelledby="dlcs-title" data-test="game-dlcs">
    <h2 id="dlcs-title">{{ title }}</h2>
    <ul class="dlcs">
      <li v-for="{ dlc, subtitle, achievements } in rows" :key="dlc.id">
        <RouterLink :to="`/games/${dlc.id}`" class="dlc" data-test="game-dlc">
          <span class="poster">
            <img
              v-if="dlc.cover"
              :src="sizedImageUrl(dlc.cover, 'thumb')"
              alt=""
              width="342"
              height="513"
              loading="lazy"
              decoding="async"
            />
          </span>
          <span class="body">
            <strong class="name">{{ dlc.title }}</strong>
            <span v-if="subtitle" class="subtitle muted">{{ subtitle }}</span>
            <span class="states">
              <StatusBadge :status="dlc.status" />
              <span v-if="dlc.rating !== null" class="rating">{{
                ratingDisplay(dlc.rating, messages).label
              }}</span>
              <PendingBadge v-if="dlc.pendingReview" />
            </span>
            <span v-if="achievements" class="achievements">
              <span class="muted label">{{ achievements.label }}</span>
              <progress
                :value="achievements.unlocked"
                :max="achievements.total"
                :aria-label="achievements.label"
              ></progress>
            </span>
          </span>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.dlcs-section {
  margin-bottom: var(--s-7);
}

.dlcs {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: var(--s-3);
  list-style: none;
  padding: 0;
  margin: 0 0 var(--s-4);
}

.dlc {
  display: flex;
  gap: var(--s-4);
  height: 100%;
  padding: var(--s-3);
  border: 1px solid var(--outline);
  border-radius: var(--r-md);
  background: var(--surface-low);
  color: var(--on-surface);
  transition:
    transform 120ms var(--ease),
    border-color 120ms var(--ease);
}

.dlc:hover {
  text-decoration: none;
}

.poster {
  flex: none;
  width: 72px;
  aspect-ratio: 2 / 3;
  overflow: hidden;
  border-radius: var(--r-sm);
  background: var(--surface-high);
}

.poster img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.name {
  font-weight: 500;
  overflow-wrap: anywhere;
}

.subtitle {
  margin-top: -4px;
  font-size: var(--t-small);
}

.states {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
}

.rating {
  font-size: var(--t-label);
  font-weight: 600;
}

.achievements {
  display: grid;
  gap: 6px;
  margin-top: auto;
}

.label {
  font-size: var(--t-label);
}

progress {
  display: block;
  width: 100%;
  height: 6px;
}

@media (hover: hover) and (pointer: fine) {
  .dlc:hover {
    transform: translateY(-2px);
    border-color: var(--outline-strong);
    transition-duration: 180ms;
  }
}

@media (max-width: 599px) {
  .dlcs {
    grid-template-columns: 1fr;
  }
}
</style>
