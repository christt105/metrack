<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import type { EpisodeOperation, NextEpisodeRow } from '@metrack/domain';
import ErrorNotice from '../components/ErrorNotice.vue';
import WrappedNotice from '../components/WrappedNotice.vue';
import NextSectionBlock from '../components/NextSectionBlock.vue';
import UndoToast from '../components/UndoToast.vue';
import { useApi } from '../composables/useApi';
import { useMessages } from '../composables/useMessages';
import { useSession } from '../composables/useSession';
import { inverseOperations } from '../logic/inverseOperations';
import { nextEpisodeKey } from '../logic/nextEpisodeKey';
import { isStaleOpen, rememberStaleOpen } from '../logic/nextStaleStore';
import { replaceNextRow } from '../logic/replaceNextRow';
import { sectionNextRows } from '../logic/sectionNextRows';
import { todayIso } from '../logic/todayIso';

const TOAST_MS = 7000;

interface Undoable {
  message: string;
  seriesId: number;
  revert: (() => Promise<void>) | null;
}

const messages = useMessages();
const api = useApi();
const session = useSession();
const staleDays = ref<number | null>(null);
const staleOpen = ref(false);
const sections = computed(() => sectionNextRows(rows.value ?? []));
const rows = ref<NextEpisodeRow[] | null>(null);
const loadError = ref<unknown>(null);
const busy = ref(new Set<number>());
const error = ref<unknown>(null);
const toast = ref<Undoable | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;

async function loadStaleDays(): Promise<void> {
  try {
    staleDays.value = (await api.settings.ownSettings()).settings.nextStaleAfterDays;
  } catch {
    staleDays.value = null;
  }
}

async function load(): Promise<void> {
  const userId = session.user.value?.id;
  staleOpen.value = userId === undefined ? false : isStaleOpen(userId);
  void loadStaleDays();
  try {
    rows.value = (await api.seasons.nextEpisodes()).rows;
  } catch (cause) {
    loadError.value = cause;
  }
}

function toggleStale(open: boolean): void {
  staleOpen.value = open;
  const userId = session.user.value?.id;
  if (userId !== undefined) rememberStaleOpen(userId, open);
}

function dismiss(): void {
  clearTimeout(timer);
  toast.value = null;
}

function say(next: Undoable): void {
  clearTimeout(timer);
  toast.value = next;
  timer = setTimeout(dismiss, TOAST_MS);
}

function setBusy(seriesId: number, on: boolean): void {
  const next = new Set(busy.value);
  if (on) next.add(seriesId);
  else next.delete(seriesId);
  busy.value = next;
}

async function refreshRow(seriesId: number): Promise<void> {
  const response = await api.seasons.nextEpisodes(seriesId);
  rows.value = replaceNextRow(rows.value ?? [], seriesId, response.rows[0] ?? null);
}

async function inverseFor(
  row: NextEpisodeRow,
  operation: EpisodeOperation,
): Promise<EpisodeOperation[]> {
  if (row.source !== 'numbers' && rewatching(row)) {
    return inverseOperations(operation, (await api.seasons.seasonEpisodes(row.season.id)).episodes);
  }
  const keys = [nextEpisodeKey(row)];
  return [operation.op === 'skip' ? { op: 'unskip', keys } : { op: 'unmark', keys }];
}

const rewatching = (row: NextEpisodeRow): boolean =>
  row.progress.rewatch || row.labels.includes('rewatch');

async function act(row: NextEpisodeRow, kind: 'mark' | 'skip'): Promise<void> {
  const seriesId = row.series.id;
  if (busy.value.has(seriesId) || row.availability !== 'ready') return;
  setBusy(seriesId, true);
  error.value = null;
  try {
    const keys = [nextEpisodeKey(row)];
    const operation: EpisodeOperation =
      kind === 'mark' ? { op: 'mark', keys, date: todayIso() } : { op: 'skip', keys };
    const inverse = await inverseFor(row, operation);
    const update = await api.seasons.updateSeasonEpisodes(row.season.id, operation);
    await refreshRow(seriesId);
    const done = kind === 'mark' ? messages.episodes.marked(1) : messages.episodes.skipped(1);
    const finished = update.tracking.status === 'completed' && !rewatching(row);
    say({
      message: finished ? `${done}. ${messages.next.seasonCompleted(row.season.number)}` : done,
      seriesId,
      revert: async () => {
        for (const reverse of inverse)
          await api.seasons.updateSeasonEpisodes(row.season.id, reverse);
        await refreshRow(seriesId);
      },
    });
  } catch (cause) {
    error.value = cause;
  } finally {
    setBusy(seriesId, false);
  }
}

async function restart(row: NextEpisodeRow): Promise<void> {
  const seriesId = row.series.id;
  if (busy.value.has(seriesId)) return;
  setBusy(seriesId, true);
  error.value = null;
  try {
    await api.seasons.restartSeason(row.season.id);
    await refreshRow(seriesId);
    say({
      message: messages.episodes.restartDone,
      seriesId,
      revert: async () => {
        await api.seasons.undoSeasonRestart(row.season.id);
        await refreshRow(seriesId);
      },
    });
  } catch (cause) {
    error.value = cause;
  } finally {
    setBusy(seriesId, false);
  }
}

async function hide(row: NextEpisodeRow): Promise<void> {
  const seriesId = row.series.id;
  if (busy.value.has(seriesId)) return;
  setBusy(seriesId, true);
  error.value = null;
  try {
    await api.seasons.hideFromNext(seriesId);
    rows.value = replaceNextRow(rows.value ?? [], seriesId, null);
    say({
      message: messages.next.hidden(row.series.title),
      seriesId,
      revert: async () => {
        await api.seasons.showInNext(seriesId);
        await load();
      },
    });
  } catch (cause) {
    error.value = cause;
  } finally {
    setBusy(seriesId, false);
  }
}

async function pin(row: NextEpisodeRow, pinned: boolean): Promise<void> {
  const seriesId = row.series.id;
  if (busy.value.has(seriesId)) return;
  setBusy(seriesId, true);
  error.value = null;
  try {
    if (pinned) await api.seasons.pinInNext(seriesId);
    else await api.seasons.unpinFromNext(seriesId);
    await refreshRow(seriesId);
    say({
      message: pinned
        ? messages.next.pinned(row.series.title)
        : messages.next.unpinned(row.series.title),
      seriesId,
      revert: async () => {
        if (pinned) await api.seasons.unpinFromNext(seriesId);
        else await api.seasons.pinInNext(seriesId);
        await refreshRow(seriesId);
      },
    });
  } catch (cause) {
    error.value = cause;
  } finally {
    setBusy(seriesId, false);
  }
}

async function undo(): Promise<void> {
  const current = toast.value;
  dismiss();
  if (!current?.revert || busy.value.has(current.seriesId)) return;
  setBusy(current.seriesId, true);
  error.value = null;
  try {
    await current.revert();
    say({ ...current, message: messages.quick.undone, revert: null });
  } catch (cause) {
    error.value = cause;
  } finally {
    setBusy(current.seriesId, false);
  }
}

onMounted(load);
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <section>
    <WrappedNotice />
    <h1>{{ messages.next.title }}</h1>
    <ErrorNotice :error="loadError" />
    <ErrorNotice :error="error" />
    <p v-if="!rows && !loadError" class="muted">{{ messages.next.loading }}</p>
    <div v-else-if="rows && rows.length === 0" class="empty">
      <p class="muted">{{ messages.next.empty }}</p>
      <RouterLink to="/">{{ messages.next.emptyLink }}</RouterLink>
    </div>
    <template v-else-if="rows">
      <NextSectionBlock
        v-for="section in sections"
        :key="section.group"
        :section="section"
        :titled="sections.length > 1"
        :busy="busy"
        :stale-days="staleDays"
        :open="staleOpen"
        @mark="act($event, 'mark')"
        @skip="act($event, 'skip')"
        @restart="restart"
        @hide="hide"
        @pin="pin($event, true)"
        @unpin="pin($event, false)"
        @toggle="toggleStale"
      />
    </template>
    <Teleport to="body">
      <UndoToast
        v-if="toast"
        :message="toast.message"
        :undoable="toast.revert !== null"
        @undo="undo"
        @dismiss="dismiss"
      />
    </Teleport>
  </section>
</template>
