<script setup lang="ts">
import { ref } from 'vue';
import { MalFormatError, shiftDay } from '@metrack/domain';
import ErrorNotice from '../components/ErrorNotice.vue';
import LinkedText from '../components/LinkedText.vue';
import ImportProgress from '../components/import/ImportProgress.vue';
import ImportReview from '../components/import/ImportReview.vue';
import { useApi } from '../composables/useApi';
import { useImportReport } from '../composables/useImportReport';
import { useMessages } from '../composables/useMessages';
import { ImportLookup } from '../logic/import/ImportLookup';
import { loadAnimeTable } from '../logic/import/loadAnimeTable';
import { MalReportBuilder } from '../logic/import/MalReportBuilder';
import { parseMalExport } from '../logic/import/parseMalExport';
import { readMalFile } from '../logic/import/readMalFile';

const messages = useMessages();
const api = useApi();
const importing = ref(false);

const { report, progress, problem, error, read } = useImportReport(
  async ([file], today, onProgress) => {
    const list = parseMalExport(await readMalFile(file), shiftDay(today, 1));
    onProgress({ done: 0, total: list.entries.length });
    const table = await loadAnimeTable();
    return new MalReportBuilder(new ImportLookup(api.imports), table, today).build(
      list,
      onProgress,
    );
  },
  (cause) => {
    if (!(cause instanceof MalFormatError)) return null;
    const text = messages.imports.mal.formatErrors[cause.code];
    return cause.code === 'invalid' ? `${text}: ${cause.path}` : text;
  },
);
</script>

<template>
  <section>
    <h1>{{ messages.imports.mal.title }}</h1>
    <p class="muted">{{ messages.imports.mal.hint }}</p>
    <p data-test="mal-download"><LinkedText :text="messages.imports.mal.download" /></p>
    <label class="file">
      {{ messages.imports.mal.choose }}
      <input
        type="file"
        accept=".gz,.xml,application/gzip,application/x-gzip,application/xml,text/xml"
        :disabled="importing || progress !== null"
        data-test="mal-file"
        @change="read"
      />
    </label>
    <p v-if="problem" class="notice error" role="alert" data-test="mal-problem">{{ problem }}</p>
    <ErrorNotice :error="error" />
    <ImportProgress
      v-if="progress"
      v-bind="progress"
      :label="messages.imports.checking(progress.done, progress.total)"
      :hint="messages.imports.checkingHint"
    />
    <ImportReview v-if="report" :report="report" @busy="importing = $event" />
    <p class="muted credit">
      {{ messages.imports.mal.credit }}
      <a href="https://github.com/Fribb/anime-lists" target="_blank" rel="noopener noreferrer"
        >Fribb/anime-lists</a
      >, {{ messages.imports.mal.license }}
      <a
        href="https://opendatacommons.org/licenses/odbl/1-0/"
        target="_blank"
        rel="noopener noreferrer"
        >Open Database License (ODbL) 1.0</a
      >.
    </p>
  </section>
</template>

<style scoped>
section {
  max-width: 820px;
}

.file {
  display: block;
  margin-bottom: var(--s-5);
}

.file input {
  width: 100%;
  margin-top: var(--s-1);
}

.credit {
  margin-top: var(--s-5);
  font-size: var(--t-small);
}
</style>
