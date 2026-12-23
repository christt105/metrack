function deviceStorage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

const keyFor = (userId: number): string => `metrack.nextStaleOpen.${userId}`;

/** Whether the user left the Stalled section open on this device; closed by default. */
export function isStaleOpen(
  userId: number,
  storage: Pick<Storage, 'getItem'> | null = deviceStorage(),
): boolean {
  try {
    return storage?.getItem(keyFor(userId)) === '1';
  } catch {
    return false;
  }
}

/** Remembers whether the user left the Stalled section open. */
export function rememberStaleOpen(
  userId: number,
  open: boolean,
  storage: Pick<Storage, 'setItem' | 'removeItem'> | null = deviceStorage(),
): void {
  try {
    if (open) storage?.setItem(keyFor(userId), '1');
    else storage?.removeItem(keyFor(userId));
  } catch {
    return;
  }
}
