import type { WrappedHabitsCard } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { WrappedContext } from '../WrappedContext.js';
import { wrappedLine, wrappedRows } from '../wrappedRows.js';
import { wrappedShell } from '../wrappedShell.js';

export function renderHabitsCard(card: WrappedHabitsCard, context: WrappedContext): string {
  const t = context.t.card.habits;
  const day = card.favouriteWeekday;
  const streak = card.streak;
  const rows = [
    ...(streak === null ? [] : [{ label: escapeHtml(t.streak), value: t.streakDays(streak.days) }]),
    { label: escapeHtml(t.active), value: t.activeOf(card.activeDays, card.days) },
  ];
  return wrappedShell({
    kind: 'habits',
    kicker: t.kicker,
    body: `${day === null ? '' : `<h2 class="wc-mid">${escapeHtml(t.title(day))}</h2>${wrappedLine(escapeHtml(t.onDay(day, card.weekdays[day] ?? 0)))}`}${wrappedRows(rows)}${streak === null ? '' : wrappedLine(escapeHtml(t.streakRange(streak.start, streak.end)), 'small')}`,
  });
}
