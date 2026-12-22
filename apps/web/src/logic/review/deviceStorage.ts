/** The browser's local storage, or null where it cannot be reached. */
export function deviceStorage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}
