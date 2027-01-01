import { onBeforeUnmount, ref, shallowRef } from 'vue';
import type { BatchProgress } from '../logic/BatchProgress';
import { todayIso } from '../logic/todayIso';
import type { ImportReport } from '../logic/import/ImportReport';

/** Reads the chosen files into a report. Gets today and where to tell the progress. */
type Build = (
  files: [File, ...File[]],
  today: string,
  onProgress: (progress: BatchProgress) => void,
) => Promise<ImportReport>;

/**
 * The state of a page that turns chosen files into an import report. `explain` gives the text for what is wrong with
 * the file, or null for any other error. Choosing another file, or leaving, drops the one being read.
 */
export function useImportReport(build: Build, explain: (cause: unknown) => string | null) {
  const report = shallowRef<ImportReport | null>(null);
  const progress = ref<BatchProgress | null>(null);
  const problem = ref<string | null>(null);
  const error = ref<unknown>(null);
  let reading = 0;

  onBeforeUnmount(() => (reading += 1));

  async function read(event: Event): Promise<void> {
    const [first, ...rest] = (event.target as HTMLInputElement).files ?? [];
    const turn = (reading += 1);
    report.value = null;
    problem.value = null;
    error.value = null;
    progress.value = null;
    if (!first) return;
    try {
      const built = await build([first, ...rest], todayIso(), (next) => {
        if (turn === reading) progress.value = next;
      });
      if (turn === reading) report.value = built;
    } catch (cause) {
      if (turn !== reading) return;
      problem.value = explain(cause);
      if (problem.value === null) error.value = cause;
    } finally {
      if (turn === reading) progress.value = null;
    }
  }

  return { report, progress, problem, error, read };
}
