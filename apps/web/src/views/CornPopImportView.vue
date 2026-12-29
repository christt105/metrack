<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef } from 'vue';
import { CornPopFormatError, parseCornPopExport, shiftDay } from '@metrack/domain';
import ErrorNotice from '../components/ErrorNotice.vue';
import ImportProgress from '../components/import/ImportProgress.vue';
import ImportReview from '../components/import/ImportReview.vue';
import { useApi } from '../composables/useApi';
import { useMessages } from '../composables/useMessages';
import type { BatchProgress } from '../logic/BatchProgress';
import { CORNPOP_MAX_MEGABYTES } from '../logic/import/CORNPOP_MAX_MEGABYTES';
import { CornPopReportBuilder } from '../logic/import/CornPopReportBuilder';
import { ImportLookup } from '../logic/import/ImportLookup';
import type { ImportReport } from '../logic/import/ImportReport';
import { todayIso } from '../logic/todayIso';

const messages = useMessages();
const api = useApi();

const report = shallowRef<ImportReport | null>(null);
const progress = ref<BatchProgress | null>(null);
const problem = ref<string | null>(null);
const error = ref<unknown>(null);
const importing = ref(false);
let reading = 0;

onBeforeUnmount(() => (reading += 1));

function describe({ code, path }: CornPopFormatError): string {
  const text = messages.imports.cornPop.formatErrors[code];
  return code === 'invalid' ? `${text}: ${path}` : text;
}

async function read(event: Event): Promise<void> {
  const file = (event.target as HTMLInputElement).files?.[0];
  const turn = (reading += 1);
  report.value = null;
  problem.value = null;
  error.value = null;
  progress.value = null;
  if (!file) return;
  if (file.size > CORNPOP_MAX_MEGABYTES * 1_000_000) {
    problem.value = messages.imports.cornPop.tooLarge(CORNPOP_MAX_MEGABYTES);
    return;
  }
  try {
    const today = todayIso();
    const history = parseCornPopExport(await file.text(), shiftDay(today, 1));
    if (turn !== reading) return;
    const built = await new CornPopReportBuilder(new ImportLookup(api.imports)).build(
      history,
      today,
      (next) => {
        if (turn === reading) progress.value = next;
      },
    );
    if (turn === reading) report.value = built;
  } catch (cause) {
    if (turn !== reading) return;
    if (cause instanceof CornPopFormatError) problem.value = describe(cause);
    else error.value = cause;
  } finally {
    if (turn === reading) progress.value = null;
  }
}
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
