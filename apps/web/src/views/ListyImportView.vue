<script setup lang="ts">
import { ref } from 'vue';
import { ListyFormatError, mergeListyExports, parseListyExport, shiftDay } from '@metrack/domain';
import ErrorNotice from '../components/ErrorNotice.vue';
import ImportProgress from '../components/import/ImportProgress.vue';
import ImportReview from '../components/import/ImportReview.vue';
import { useApi } from '../composables/useApi';
import { useImportReport } from '../composables/useImportReport';
import { useMessages } from '../composables/useMessages';
import { ImportLookup } from '../logic/import/ImportLookup';
import { LISTY_MAX_MEGABYTES } from '../logic/import/LISTY_MAX_MEGABYTES';
import { ListyReportBuilder } from '../logic/import/ListyReportBuilder';

const messages = useMessages();
const api = useApi();
const importing = ref(false);

const { report, progress, problem, error, read } = useImportReport(
  async (files, today, onProgress) => {
    const parsed = [];
    for (const file of files) {
      try {
        if (file.size > LISTY_MAX_MEGABYTES * 1_000_000) throw new ListyFormatError('too_large');
        parsed.push(parseListyExport(await file.text(), shiftDay(today, 1)));
      } catch (cause) {
        if (!(cause instanceof ListyFormatError)) throw cause;
        const where = cause.path === '' ? file.name : `${file.name}, ${cause.path}`;
        throw new ListyFormatError(cause.code, where);
      }
    }
    const builder = new ListyReportBuilder(new ImportLookup(api.imports));
    return builder.build(mergeListyExports(parsed), today, onProgress);
  },
  (cause) =>
    cause instanceof ListyFormatError
      ? `${messages.imports.listy.formatErrors[cause.code]} (${cause.path})`
      : null,
);
</script>

<template>
  <section>
    <h1>{{ messages.imports.listy.title }}</h1>
    <p class="muted">{{ messages.imports.listy.hint }}</p>
    <p data-test="listy-export">{{ messages.imports.listy.export }}</p>
    <label class="file">
      {{ messages.imports.listy.choose }}
      <input
        type="file"
        multiple
        accept=".listy,application/json"
        :disabled="importing || progress !== null"
        data-test="listy-file"
        @change="read"
      />
    </label>
    <p v-if="problem" class="notice error" role="alert" data-test="listy-problem">{{ problem }}</p>
    <ErrorNotice :error="error" />
    <ImportProgress
      v-if="progress"
      v-bind="progress"
      :label="messages.imports.checking(progress.done, progress.total)"
      :hint="messages.imports.checkingHint"
    />
    <ImportReview v-if="report" :report="report" @busy="importing = $event" />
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
</style>
