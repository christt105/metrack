import { shortestColumn } from './shortestColumn.js';

const MIN_COLUMN = 280;
const MAX_COLUMNS = 4;

function columnCount(flow: HTMLElement): number {
  const gap = parseFloat(getComputedStyle(flow).columnGap) || 16;
  return Math.max(
    1,
    Math.min(MAX_COLUMNS, Math.floor((flow.clientWidth + gap) / (MIN_COLUMN + gap))),
  );
}

export function wrappedMasonry(): void {
  const flow = document.querySelector<HTMLElement>('main.wrapped > .wm-flow');
  if (!flow) return;
  const cards = Array.from(flow.querySelectorAll<HTMLElement>('.wc'));
  let current = 0;
  const layout = (force: boolean) => {
    const count = columnCount(flow);
    if (!force && count === current) return;
    current = count;
    flow.classList.add('wm-cols');
    const columns = Array.from({ length: count }, () => {
      const column = document.createElement('div');
      column.className = 'wm-col';
      return column;
    });
    flow.replaceChildren(...columns);
    for (const card of cards) {
      const heights = columns.map((column) => column.offsetHeight);
      columns[shortestColumn(heights)]!.append(card);
    }
  };
  layout(true);
  window.addEventListener('resize', () => layout(false));
  window.addEventListener('load', () => layout(true));
}
