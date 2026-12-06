const KEY = 'metrack.wrappedDismissed';

function deviceStorage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/** The summary years whose notice the user dismissed on this device. */
export function dismissedWrappedYears(
  storage: Pick<Storage, 'getItem'> | null = deviceStorage(),
): number[] {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(KEY) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter((item): item is number => typeof item === 'number')
      : [];
  } catch {
    return [];
  }
}

/** Remembers that the notice of a year was dismissed on this device. */
export function dismissWrappedYear(
  year: number,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = deviceStorage(),
): void {
  const known = dismissedWrappedYears(storage);
  if (known.includes(year)) return;
  try {
    storage?.setItem(KEY, JSON.stringify([...known, year]));
  } catch {
    return;
  }
}
