import type { WrappedComparisonCard } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { WrappedTotals } from '@metrack/domain';
import type { WrappedContext } from '../WrappedContext.js';
import { wrappedShell } from '../wrappedShell.js';

type Key = Exclude<keyof WrappedTotals, 'rewatches' | 'reviews'>;
const KEYS: Key[] = ['movies', 'seasonsFinished', 'episodes', 'gamesFinished', 'books'];

function trend(before: number, now: number): 'up' | 'down' | 'same' {
  return now > before ? 'up' : now < before ? 'down' : 'same';
}

function line(
  label: string,
  before: string,
  now: string,
  kind: 'up' | 'down' | 'same',
  context: WrappedContext,
): string {
  const t = context.t.card.comparison;
  const hidden =
    kind === 'same'
      ? ''
      : ` <span class="visually-hidden">${escapeHtml(kind === 'up' ? t.up : t.down)}</span>`;
  return `<li class="wc-row"><span>${escapeHtml(label)}</span><b class="${kind}">${escapeHtml(before)} → ${escapeHtml(now)}${hidden}</b></li>`;
}

export function renderComparisonCard(card: WrappedComparisonCard, context: WrappedContext): string {
  const t = context.t.card.comparison;
  const lines = KEYS.flatMap((key) => {
    const before = card.previous.totals[key];
    const now = card.totals[key];
    return before === 0 && now === 0
      ? []
      : [line(t[key], t.value(before), t.value(now), trend(before, now), context)];
  });
  if (card.previous.minutes > 0 || card.minutes > 0) {
    lines.push(
      line(
        t.hours,
        t.hoursValue(card.previous.minutes),
        t.hoursValue(card.minutes),
        trend(card.previous.minutes, card.minutes),
        context,
      ),
    );
  }
  return wrappedShell({
    kind: 'comparison',
    kicker: t.kicker(card.previous.year),
    body: `<ul class="wc-rows">${lines.join('')}</ul>`,
  });
}
