import { USER_NAME_MAX, normalizeUserName } from '@metrack/domain';
import { ApiError } from './ApiError.js';

/** The display name to store for a typed one; throws a 400 when it is empty or too long. */
export function parseUserName(typed: string): string {
  const name = normalizeUserName(typed);
  if (name === null) {
    throw ApiError.badRequest(
      'invalid_name',
      `The name must have 1 to ${USER_NAME_MAX} characters`,
    );
  }
  return name;
}
