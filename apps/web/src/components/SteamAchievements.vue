<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { SteamAchievementsDetail, Videogame } from '@metrack/domain';
import { sortAchievements, type AchievementOrder } from '../logic/sortAchievements';
import { useApi } from '../composables/useApi';
import { useLocale } from '../composables/useLocale';
import { useMessages } from '../composables/useMessages';
import ErrorNotice from './ErrorNotice.vue';
import SteamAchievementList from './SteamAchievementList.vue';
import SteamAchievementsRefresh from './SteamAchievementsRefresh.vue';

const props = defineProps<{ game: Videogame }>();
const emit = defineEmits<{ refreshed: [] }>();

const messages = useMessages();
const api = useApi();
const locale = useLocale();
const open = ref(true);
const loading = ref(false);
const error = ref<unknown>(null);
const detail = ref<SteamAchievementsDetail | null>(null);
const order = ref<AchievementOrder>('steam');
const hasPercentages = computed(() =>
  (detail.value?.achievements ?? []).some((achievement) => achievement.percent !== null),
);
const ordered = computed(() => sortAchievements(detail.value?.achievements ?? [], order.value));

const text = computed(() => {
  const { achievementsUnlocked: unlocked, achievementsTotal: total } = props.game;
  if (total === null || unlocked === null) return messages.steam.achievements.unknown;
  if (total === 0) return messages.steam.achievements.none;
  const progress = messages.steam.achievements.progress(unlocked, total);
  const last = props.game.achievementsLastUnlockedAt;
  return last ? `${progress} (${messages.steam.achievements.lastUnlock(last)})` : progress;
});
const counts = computed(() => {
  const { achievementsUnlocked: unlocked, achievementsTotal: total } = props.game;
  return total !== null && unlocked !== null && total > 0 ? { unlocked, total } : null;
});
const canList = computed(() => props.game.achievementsTotal !== 0);
const sections = computed(() => {
  const answer = detail.value;
  if (!answer || answer.sections.length < 2) return null;
  return answer.sections.map((section) => ({
    ...section,
    title: section.name ?? messages.steam.achievements.baseSection,
    progress: messages.steam.achievements.progress(section.unlocked, section.total),
    achievements: ordered.value.filter((achievement) => achievement.groupId === section.groupId),
  }));
});

async function load(): Promise<void> {
  loading.value = true;
  error.value = null;
  try {
    const answer = await api.steam.steamAchievements(props.game.id, locale.language.value);
    detail.value = answer;
    const { achievementsUnlocked: unlocked, achievementsTotal: total } = props.game;
    if (
      answer.state !== 'unavailable' &&
      (answer.unlocked !== unlocked || answer.total !== total)
    ) {
      emit('refreshed');
    }
  } catch (cause) {
    error.value = cause;
  } finally {
    loading.value = false;
  }
}

async function toggle(): Promise<void> {
  open.value = !open.value;
  if (open.value && detail.value === null && !loading.value) await load();
}

onMounted(async () => {
  if (canList.value) await load();
});

async function refreshed(): Promise<void> {
  emit('refreshed');
  if (open.value) await load();
}
</script>

<template>
  <section class="achievements" data-test="achievements">
    <h2>{{ messages.steam.achievements.title }}</h2>
    <p data-test="achievements-text">{{ text }}</p>
    <progress
      v-if="counts"
      :value="counts.unlocked"
      :max="counts.total"
      :aria-label="messages.steam.achievements.title"
      data-test="achievements-bar"
    ></progress>
    <button
      v-if="canList"
      type="button"
      class="toggle"
      :aria-expanded="open"
      data-test="achievements-toggle"
      @click="toggle"
    >
      {{ open ? messages.steam.achievements.hide : messages.steam.achievements.show }}
    </button>
    <div v-if="open && canList" data-test="achievements-detail">
      <p v-if="loading" class="muted" data-test="achievements-loading">
        {{ messages.steam.achievements.loading }}
      </p>
      <ErrorNotice :error="error" />
      <label v-if="hasPercentages && detail?.state === 'ok'" class="order">
        <span class="muted">{{ messages.steam.achievements.sortLabel }}</span>
        <select v-model="order" data-test="achievements-order">
          <option value="steam">{{ messages.steam.achievements.sortDefault }}</option>
          <option value="rarity">{{ messages.steam.achievements.sortRarity }}</option>
        </select>
      </label>
      <p v-if="detail?.state === 'private'" class="muted" data-test="achievements-private">
        {{ messages.steam.achievements.private }}
      </p>
      <p
        v-else-if="detail?.state === 'unavailable'"
        class="muted"
        data-test="achievements-unavailable"
      >
        {{ messages.steam.achievements.unavailable }}
      </p>
      <div v-else-if="sections" class="sections">
        <section
          v-for="section in sections"
          :key="section.groupId"
          class="group"
          data-test="achievement-section"
        >
          <header class="group-head">
            <h3>
              <RouterLink
                v-if="section.gameId !== null && section.gameId !== game.id"
                :to="`/games/${section.gameId}`"
                >{{ section.title }}</RouterLink
              >
              <template v-else>{{ section.title }}</template>
            </h3>
            <span class="muted" data-test="achievement-section-progress">{{
              section.progress
            }}</span>
          </header>
          <progress
            v-if="section.total > 0"
            :value="section.unlocked"
            :max="section.total"
            :aria-label="`${section.title}: ${section.progress}`"
          ></progress>
          <SteamAchievementList :achievements="section.achievements" />
        </section>
      </div>
      <SteamAchievementList v-else-if="detail?.state === 'ok'" :achievements="ordered" />
    </div>
    <SteamAchievementsRefresh
      :game-id="game.id"
      :label="messages.steam.achievements.refresh"
      @done="refreshed"
    />
  </section>
</template>

<style scoped>
progress {
  display: block;
  width: 100%;
  max-width: 100%;
  height: 8px;
}

.order {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.toggle {
  margin: 8px 0;
}

.sections {
  display: grid;
  gap: var(--s-5);
}

.group {
  display: grid;
  gap: 8px;
}

.group-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px var(--s-3);
}

.group-head h3 {
  margin: 0;
}
</style>
