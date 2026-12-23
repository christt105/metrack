import { USER_NAME_MAX } from './USER_NAME_MAX.js';

/** The display name to store for a typed one, trimmed. Null when nothing is left or it is too long. */
export function normalizeUserName(typed: string): string | null {
  const name = typed.trim();
  return name === '' || name.length > USER_NAME_MAX ? null : name;
}
