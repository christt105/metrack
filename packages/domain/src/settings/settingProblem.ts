import type { EditableSetting } from './EditableSetting.js';

const MAX_LENGTH = 512;

/** Why a value cannot be stored for a setting, or null when it can. The value is already trimmed and not empty. */
export function settingProblem(
  key: Exclude<EditableSetting, 'language'>,
  value: string,
): string | null {
  if (value.length > MAX_LENGTH) return `at most ${MAX_LENGTH} characters`;
  if ([...value].some((char) => char.charCodeAt(0) < 32)) return 'no control characters';
  switch (key) {
    case 'jellyfinUser':
      return null;
    case 'mirrorDir':
      return value.startsWith('/') ? null : 'an absolute path';
    case 'mirrorLinkPrefix':
      return value.startsWith('/') || value.split('/').includes('..')
        ? 'a path inside the vault, without a leading "/" or ".."'
        : null;
  }
}
