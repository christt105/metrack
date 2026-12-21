import type { Logger } from '../notify/Logger.js';
import { fetchPreviewArtwork } from '../site/fetchPreviewArtwork.js';
import type { PreviewRenderer } from '../site/PreviewRenderer.js';
import type { CloudClient } from './CloudClient.js';
import { CloudError } from './CloudError.js';

const REFRESH_MS = 15 * 60_000;

export class PublicPreviewRefresh {
  constructor(
    private readonly cloud: Pick<
      CloudClient,
      'publicPreviewHandles' | 'publicPreview' | 'publishPublicPreview'
    >,
    private readonly renderer: Pick<PreviewRenderer, 'render'>,
    private readonly origin: string,
    private readonly logger: Logger,
  ) {}

  start(): () => void {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async (): Promise<void> => {
      try {
        await this.run();
      } catch (error) {
        if (!(error instanceof CloudError && error.status === 404)) {
          this.logger.error(`Public previews: ${String(error)}`);
        }
      } finally {
        if (!stopped) timer = setTimeout(() => void refresh(), REFRESH_MS).unref();
      }
    };
    void refresh();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }

  async run(): Promise<void> {
    const handles = await this.cloud.publicPreviewHandles();
    for (const handle of handles) {
      try {
        const job = await this.cloud.publicPreview(handle);
        if (!job) continue;
        const png = await this.renderer.render(job.preview, (src) =>
          fetchPreviewArtwork(src, this.origin),
        );
        await this.cloud.publishPublicPreview(handle, job, png);
        this.logger.info(`Published public preview for @${handle}`);
      } catch (error) {
        if (!(error instanceof CloudError && (error.status === 404 || error.status === 409))) {
          this.logger.error(`Public preview for @${handle}: ${String(error)}`);
        }
      }
    }
  }
}
