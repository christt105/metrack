<script setup lang="ts">
import { computed, ref } from 'vue';
import { useApi } from '../../composables/useApi';
import { useMessages } from '../../composables/useMessages';
import type { BatchProgress } from '../../logic/BatchProgress';
import { applyImportItems } from '../../logic/import/applyImportItems';
import { prepareImportArtwork } from '../../logic/import/prepareImportArtwork';
import type { ImportReport } from '../../logic/import/ImportReport';
import type { ImportReportRow } from '../../logic/import/ImportReportRow';
import type { ImportTally } from '../../logic/import/ImportTally';
import ErrorNotice from '../ErrorNotice.vue';
import ImportLeftOut from './ImportLeftOut.vue';
import ImportProgress from './ImportProgress.vue';
import ImportRowCard from './ImportRowCard.vue';

const props = defineProps<{ report: ImportReport }>();
const emit = defineEmits<{ busy: [busy: boolean] }>();
const messages = useMessages();
const api = useApi();

const sure = computed(() => props.report.rows.filter((row) => !row.doubtful));
const doubtful = computed(() => props.report.rows.filter((row) => row.doubtful));
const selected = ref(new Set(sure.value.map((row) => row.key)));
const progress = ref<BatchProgress | null>(null);
const result = ref<ImportTally | null>(null);
const error = ref<unknown>(null);
const artworkLeft = ref<number | null>(null);
const coversPending = ref(false);

const added = computed(() => sure.value.reduce((sum, row) => sum + row.added, 0));
const notes = computed(() => {
  const { upToDate, unwatched, favorites, unsupportedLists, extras } = props.report;
  return [
    ...(upToDate > 0 ? [messages.imports.upToDate(upToDate)] : []),
    ...(unwatched > 0 ? [messages.imports.unwatched(unwatched)] : []),
    ...(favorites > 0 ? [messages.imports.favorites(favorites)] : []),
    ...(unsupportedLists ? [messages.imports.unsupportedLists(unsupportedLists)] : []),
    ...(extras?.dates ? [messages.imports.mal.dates(extras.dates)] : []),
    ...(extras?.rewatched ? [messages.imports.mal.rewatched(extras.rewatched)] : []),
    ...(extras?.comments ? [messages.imports.mal.comments(extras.comments)] : []),
    ...(extras?.tags ? [messages.imports.mal.tags(extras.tags)] : []),
  ];
});
const isWork = ({ item }: ImportReportRow): boolean => item.kind === 'game' || item.kind === 'book';
const summary = computed(() =>
  added.value === 0 && sure.value.some(isWork)
    ? messages.imports.summaryTitles(sure.value.length)
    : messages.imports.summary(sure.value.length, added.value),
);
const done = (tally: ImportTally): string =>
  tally.added === 0 && (tally.games || tally.books)
    ? messages.imports.doneTitles(tally.titles)
    : messages.imports.done(tally.titles, tally.added);
const titleOf = (key: string): string =>
  props.report.rows.find((row) => row.key === key)?.title ?? key;

function toggle(key: string): void {
  const next = new Set(selected.value);
  if (!next.delete(key)) next.add(key);
  selected.value = next;
}

function selectAll(): void {
  selected.value = new Set([...selected.value, ...sure.value.map((row) => row.key)]);
}
const selectNone = () => (selected.value = new Set());

async function importSelected(): Promise<void> {
  const items = props.report.rows.filter((r) => selected.value.has(r.key)).map((r) => r.item);
  error.value = null;
  progress.value = { done: 0, total: items.length };
  emit('busy', true);
  try {
    const written = await applyImportItems(
      items,
      (batch) => api.imports.apply(batch),
      (next) => (progress.value = next),
    );
    result.value = written;
    progress.value = null;
    await prepareImportArtwork(
      written,
      (request) => api.imports.artwork(request),
      (left) => (artworkLeft.value = left),
    ).catch(() => (coversPending.value = true));
  } catch (cause) {
    error.value = cause;
  } finally {
    progress.value = null;
    artworkLeft.value = null;
    emit('busy', false);
  }
}
</script>

<template>
  <div>
    <div v-if="result" class="notice" role="status" data-test="import-result">
      <p v-if="artworkLeft !== null" data-test="import-artwork">
        {{ messages.imports.artwork(artworkLeft) }}
      </p>
      <p v-if="coversPending" data-test="import-artwork-pending">
        {{ messages.imports.artworkLeft }}
      </p>
      <p>{{ done(result) }}</p>
      <p v-if="result.skipped > 0">{{ messages.imports.skipped(result.skipped) }}</p>
      <p v-if="result.rejected > 0">{{ messages.imports.rejected(result.rejected) }}</p>
      <template v-if="result.failed.length > 0">
        <p>{{ messages.imports.failed(result.failed.length) }}</p>
        <ul>
          <li v-for="key in result.failed" :key="key">{{ titleOf(key) }}</li>
        </ul>
      </template>
    </div>
    <template v-else>
      <p v-if="sure.length > 0 || doubtful.length === 0" data-test="import-summary">
        {{ summary }}
      </p>
      <ul v-if="notes.length > 0" class="notes muted" data-test="import-notes">
        <li v-for="note in notes" :key="note">{{ note }}</li>
      </ul>
      <template v-if="report.rows.length > 0">
        <div v-if="sure.length > 0" class="row">
          <button
            type="button"
            class="small"
            :disabled="progress !== null"
            data-test="import-all"
            @click="selectAll"
          >
            {{ messages.imports.selectAll }}
          </button>
          <button
            type="button"
            class="small"
            :disabled="progress !== null"
            data-test="import-none"
            @click="selectNone"
          >
            {{ messages.imports.selectNone }}
          </button>
        </div>
        <ul v-if="sure.length > 0" class="rows" data-test="import-rows">
          <ImportRowCard
            v-for="row in sure"
            :key="row.key"
            :row="row"
            :selected="selected.has(row.key)"
            :disabled="progress !== null"
            @toggle="toggle(row.key)"
          />
        </ul>
        <section v-if="doubtful.length > 0" data-test="import-doubtful">
          <h2>{{ messages.imports.doubtful(doubtful.length) }}</h2>
          <p class="muted">{{ messages.imports.doubtfulHint }}</p>
          <ul class="rows">
            <ImportRowCard
              v-for="row in doubtful"
              :key="row.key"
              :row="row"
              :selected="selected.has(row.key)"
              :disabled="progress !== null"
              @toggle="toggle(row.key)"
            />
          </ul>
        </section>
        <ImportProgress
          v-if="progress"
          v-bind="progress"
          :label="messages.imports.importing(progress.done, progress.total)"
          :hint="messages.imports.importingHint"
        />
        <button
          type="button"
          class="primary apply"
          :disabled="progress !== null || selected.size === 0"
          data-test="import-apply"
          @click="importSelected"
        >
          {{ messages.imports.importSelected(selected.size) }}
        </button>
      </template>
    </template>
    <ErrorNotice :error="error" />
    <ImportLeftOut
      :unmatched="report.unmatched"
      :unplaced="report.unplaced"
      :entries="report.leftOut"
    />
  </div>
</template>

<style scoped>
.notice p {
  margin: 0;
}

.notice ul {
  margin: var(--s-2) 0 0;
}

.notes {
  margin: 0 0 var(--s-4);
  padding-left: 20px;
}

.rows {
  display: grid;
  gap: var(--s-2);
  margin: var(--s-4) 0;
  padding: 0;
  list-style: none;
}

.apply {
  margin-bottom: var(--s-5);
}
</style>
