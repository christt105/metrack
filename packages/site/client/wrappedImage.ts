import type { WrappedImageData } from '../src/wrapped/WrappedImageData.js';
import { renderWrappedImage } from '../src/wrapped-image/renderWrappedImage.js';
import { shareWrappedImage } from '../src/wrapped-image/shareWrappedImage.js';
import type { WrappedImageBlob } from '../src/wrapped-image/WrappedImageBlob.js';
import type { WrappedImageFormat } from '../src/wrapped-image/WrappedImageFormat.js';

export function wrappedImage(siteData: object): void {
  const root = document.getElementById('wrapped-image');
  const data = (siteData as Partial<WrappedImageData>).wrappedImage;
  if (!root || !data || typeof HTMLCanvasElement === 'undefined') return;
  const share = document.querySelector<HTMLButtonElement>('#wrapped-image-share')!;
  const status = document.getElementById('wrapped-image-status')!;
  const chips = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-format]'));
  const drawn = new Map<WrappedImageFormat, WrappedImageBlob>();
  let format: WrappedImageFormat = 'story';

  chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      format = chip.dataset.format === 'post' ? 'post' : 'story';
      chips.forEach((other) => other.setAttribute('aria-pressed', String(other === chip)));
      status.textContent = '';
    });
  });

  share.addEventListener('click', () => {
    const chosen = format;
    share.disabled = true;
    status.textContent = drawn.has(chosen) ? '' : data.labels.working;
    const ready = drawn.get(chosen);
    (ready ? Promise.resolve(ready) : renderWrappedImage(window, data.content, chosen))
      .then((blob) => {
        drawn.set(chosen, blob);
        return shareWrappedImage(window, blob, data.content, chosen);
      })
      .then((result) => {
        status.textContent = result === 'cancelled' ? '' : data.labels[result];
      })
      .catch(() => {
        status.textContent = data.labels.failed;
      })
      .finally(() => {
        share.disabled = false;
      });
  });

  root.hidden = false;
}
