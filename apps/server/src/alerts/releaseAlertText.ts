import type { AlertKind, DateAlertKind } from '@metrack/domain';

/** The notification message for an alert kind. `date` is the release date. */
export function releaseAlertText(kind: AlertKind, date: string): string {
  switch (kind) {
    case 'releases_tomorrow':
      return `Releases tomorrow (${date})`;
    case 'releases_today':
      return `Releases today (${date})`;
    case 'available_es':
      return 'Now streaming in Spain on a subscription service';
  }
}

/** The notification message for a date alert. `date` is the release date it names. */
export function releaseDateAlertText(kind: DateAlertKind, date: string): string {
  switch (kind) {
    case 'date_announced':
      return `Official release date: ${date}`;
    case 'date_changed':
      return `Release date changed to ${date}`;
    case 'date_es':
      return `Release date in Spain: ${date}`;
  }
}
