<script setup lang="ts">
import { ref } from 'vue';
import { CornPopFormatError, parseCornPopExport, shiftDay } from '@metrack/domain';
import ErrorNotice from '../components/ErrorNotice.vue';
import ImportProgress from '../components/import/ImportProgress.vue';
import ImportReview from '../components/import/ImportReview.vue';
import { useApi } from '../composables/useApi';
import { useImportReport } from '../composables/useImportReport';
import { useMessages } from '../composables/useMessages';
import { CORNPOP_MAX_MEGABYTES } from '../logic/import/CORNPOP_MAX_MEGABYTES';
import { CornPopReportBuilder } from '../logic/import/CornPopReportBuilder';
import { ImportLookup } from '../logic/import/ImportLookup';

const messages = useMessages();
const api = useApi();
const importing = ref(false);

const { report, progress, problem, error, read } = useImportReport(
  async ([file], today, onProgress) => {
    if (file.size > CORNPOP_MAX_MEGABYTES * 1_000_000) throw new CornPopFormatError('too_large');
    const history = parseCornPopExport(await file.text(), shiftDay(today, 1));
    const builder = new CornPopReportBuilder(new ImportLookup(api.imports));
    return builder.build(history, today, onProgress);
  },
  (cause) => {
    if (!(cause instanceof CornPopFormatError)) return null;
    const text = messages.imports.cornPop.formatErrors[cause.code];
    return cause.code === 'invalid' ? `${text}: ${cause.path}` : text;
  },
);
</script>

<template>
  <section>
    <h1>{{ messages.imports.cornPop.title }}</h1>
    <p class="muted">{{ messages.imports.cornPop.hint }}</p>
    <label class="file">
      {{ messages.imports.cornPop.choose }}
      <input
        type="file"
        accept=".json,application/json"
        :disabled="importing || progress !== null"
        data-test="cornpop-file"
        @change="read"
      />
    </label>
    <p v-if="problem" class="notice error" role="alert" data-test="cornpop-problem">
      {{ problem }}
    </p>
    <ErrorNotice :error="error" />
    <ImportProgress
      v-if="progress"
      v-bind="progress"
      :label="messages.imports.checking(progress.done, progress.total)"
      :hint="messages.imports.checkingHint"
    />
    <ImportReview v-if="report" :report="report" @busy="importing = $event" />
    <p class="muted credit">
      {{ messages.imports.cornPop.credit }}
      <a href="https://www.tvmaze.com" target="_blank" rel="noopener noreferrer">TVmaze</a>,
      {{ messages.imports.cornPop.license }}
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
