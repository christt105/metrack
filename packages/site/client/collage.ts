import type { IndexItem } from '../src/renderIndex.js';
import type { CollageData } from './CollageData.js';
import {
  TILE_HEIGHT,
  TILE_WIDTH,
  estimateBytes,
  formatBytes,
  outputSize,
  scaleChoices,
  sourceScale,
} from './exportScales.js';
import { PngEncoder } from './png/PngEncoder.js';

const SEPARATOR = ' ' + String.fromCharCode(0xb7) + ' ';
const TIMES = String.fromCharCode(0xd7);
const TILE_COLOR = '#1f2725';

export function collage(siteData: Partial<CollageData>): void {
  const grid = document.getElementById('collage-grid');
  if (!grid) return;
  const data = siteData as CollageData;
  const from = document.querySelector<HTMLInputElement>('#collage-from')!;
  const to = document.querySelector<HTMLInputElement>('#collage-to')!;
  const columns = document.querySelector<HTMLInputElement>('#collage-columns')!;
  const columnsValue = document.getElementById('collage-columns-value')!;
  const count = document.getElementById('collage-count')!;
  const download = document.querySelector<HTMLButtonElement>('#collage-download')!;
  const quality = document.querySelector<HTMLSelectElement>('#collage-quality')!;
  const downloadLabel = document.getElementById('collage-download-label')!;
  const controls = document.querySelector<HTMLDetailsElement>('#collage-controls')!;
  let items: IndexItem[] = [];
  let shownColumns = 1;

  function day(date: Date) {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return date.getFullYear() + '-' + month + '-' + String(date.getDate()).padStart(2, '0');
  }

  function corsSource(src: string) {
    const url = new URL(src, location.href);
    if (url.origin === location.origin) return url.href;
    url.searchParams.set('collage', '1');
    return url.href;
  }

  const render = () => {
    const types = Array.from(
      document.querySelectorAll<HTMLInputElement>('.collage-controls input[name="type"]:checked'),
      (input) => input.value,
    );
    if (types.indexOf('tv') !== -1) types.push('season');
    const start = from.value || '0000-00-00';
    const end = to.value || '9999-99-99';
    const chosen = items.filter((item) => {
      if (!item.date || types.indexOf(item.type) === -1) return false;
      const date = item.date.slice(0, 10);
      return date >= start && date <= end;
    });
    const wanted = Number(columns.value);
    shownColumns = chosen.length > 0 ? Math.min(wanted, chosen.length) : wanted;
    columnsValue.textContent = String(wanted);
    count.textContent = String(chosen.length);
    grid.style.setProperty('--columns', String(shownColumns));
    grid.replaceChildren(
      ...chosen.map((item) => {
        const image = new Image(TILE_WIDTH, TILE_HEIGHT);
        image.crossOrigin = 'anonymous';
        image.alt = item.title;
        image.decoding = 'async';
        image.src = corsSource(item.image);
        return image;
      }),
    );
    download.disabled = chosen.length === 0;
    refreshQuality();
  };

  function drawTile(context: CanvasRenderingContext2D, image: HTMLImageElement, x: number) {
    context.fillStyle = TILE_COLOR;
    context.fillRect(x, 0, TILE_WIDTH, TILE_HEIGHT);
    if (!image.complete || image.naturalWidth === 0) return;
    const scale = Math.max(TILE_WIDTH / image.naturalWidth, TILE_HEIGHT / image.naturalHeight);
    const width = TILE_WIDTH / scale;
    const height = TILE_HEIGHT / scale;
    const left = (image.naturalWidth - width) / 2;
    const top = (image.naturalHeight - height) / 2;
    context.drawImage(image, left, top, width, height, x, 0, TILE_WIDTH, TILE_HEIGHT);
  }

  function settle(image: HTMLImageElement): Promise<void> {
    if (image.complete) return Promise.resolve();
    return new Promise((resolve) => {
      image.addEventListener('load', () => resolve(), { once: true });
      image.addEventListener('error', () => resolve(), { once: true });
    });
  }

  function finish(text: string) {
    downloadLabel.textContent = text;
    setTimeout(
      () => {
        downloadLabel.textContent = data.download;
        download.disabled = items.length === 0;
      },
      text === data.download ? 0 : 2000,
    );
  }

  function loadedSizes(images: HTMLImageElement[]) {
    return images
      .filter((image) => image.complete && image.naturalWidth > 0)
      .map((image) => ({ width: image.naturalWidth, height: image.naturalHeight }));
  }

  function chosenScale(images: HTMLImageElement[]): number {
    const choices = scaleChoices(sourceScale(loadedSizes(images)));
    return (choices.find((choice) => choice.key === quality.value) ?? choices[0]!).scale;
  }

  let qualityRun = 0;
  function refreshQuality() {
    const run = ++qualityRun;
    const images = Array.from(document.querySelectorAll<HTMLImageElement>('#collage-grid img'));
    quality.disabled = true;
    Promise.all(images.map(settle)).then(() => {
      if (run !== qualityRun || images.length === 0) return;
      const previous = quality.value;
      const rows = Math.ceil(images.length / shownColumns);
      const choices = scaleChoices(sourceScale(loadedSizes(images)));
      quality.replaceChildren(
        ...choices.map((choice) => {
          const size = outputSize(choice.scale, shownColumns, rows);
          const name = choice.original ? data.original : choice.key + 'x';
          const option = document.createElement('option');
          option.value = choice.key;
          option.textContent =
            name +
            SEPARATOR +
            size.width +
            TIMES +
            size.height +
            SEPARATOR +
            '~' +
            formatBytes(estimateBytes(size.width, size.height, choice.scale));
          option.selected = choice.key === previous;
          return option;
        }),
      );
      quality.disabled = false;
    });
  }

  async function encode(images: HTMLImageElement[], scale: number): Promise<Blob> {
    const columnsCount = shownColumns;
    const rows = Math.ceil(images.length / columnsCount);
    const size = outputSize(scale, columnsCount, 1);
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('no canvas');
    context.imageSmoothingQuality = 'high';
    const encoder = new PngEncoder(size.width, size.height * rows);
    for (let row = 0; row < rows; row++) {
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.fillStyle = TILE_COLOR;
      context.fillRect(0, 0, columnsCount * TILE_WIDTH, TILE_HEIGHT);
      for (let column = 0; column < columnsCount; column++) {
        const image = images[row * columnsCount + column];
        if (image) drawTile(context, image, column * TILE_WIDTH);
      }
      const pixels = context.getImageData(0, 0, size.width, size.height);
      await encoder.addRows(pixels.data, size.height);
      downloadLabel.textContent =
        data.generating + ' ' + Math.round(((row + 1) / rows) * 100) + '%';
      await new Promise((resolve) => setTimeout(resolve));
    }
    return encoder.finish();
  }

  download.addEventListener('click', () => {
    const images = Array.from(grid.querySelectorAll('img'));
    if (images.length === 0) return;
    download.disabled = true;
    quality.disabled = true;
    downloadLabel.textContent = data.generating;
    Promise.all(images.map(settle))
      .then(() => encode(images, chosenScale(images)))
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.download = 'collage_' + day(new Date()) + '.png';
        link.href = url;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => {
          URL.revokeObjectURL(url);
        }, 1000);
        finish(data.download);
      })
      .catch(() => {
        finish(data.failed);
      })
      .finally(() => {
        quality.disabled = false;
      });
  });

  if (window.matchMedia('(max-width: 759px)').matches) {
    columns.value = '3';
    controls.open = false;
  }
  const today = new Date();
  from.value = today.getFullYear() + '-01-01';
  to.value = day(today);
  [from, to, columns].forEach((input) => {
    input.addEventListener('input', render);
  });
  document.querySelectorAll('.collage-controls input[name="type"]').forEach((input) => {
    input.addEventListener('change', render);
  });
  fetch(data.index)
    .then((response) => response.json() as Promise<IndexItem[]>)
    .then((index) => {
      items = index;
      render();
    })
    .catch(() => {
      count.textContent = '0';
    });
}
