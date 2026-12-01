/** Runs the jobs that follow a successful cloud backup in order; one that fails does not stop the ones after it. */
export class AfterBackupTasks {
  constructor(private readonly jobs: readonly { run(): Promise<unknown> }[]) {}

  async run(): Promise<void> {
    for (const job of this.jobs) {
      try {
        await job.run();
      } catch {
        continue;
      }
    }
  }
}
