import { describe, expect, it } from 'vitest';
import { ApiRequestError } from '../src/api/ApiRequestError';
import { en } from '../src/i18n/messages/en';
import { errorMessage } from '../src/logic/errorMessage';

describe('errorMessage for time entries', () => {
  it('says how much is left when the limit is exceeded', () => {
    const error = new ApiRequestError('x', 409, 'time_limit_exceeded', { availableMinutes: 150 });
    expect(errorMessage(error, en)).toBe('That is more than there is left to place (2 h 30 min).');
  });

  it('says nothing is left when none is available or the detail is missing', () => {
    const none = new ApiRequestError('x', 409, 'time_limit_exceeded', { availableMinutes: 0 });
    const missing = new ApiRequestError('x', 409, 'time_limit_exceeded');
    expect(errorMessage(none, en)).toBe(en.errors.timeLimitNone);
    expect(errorMessage(missing, en)).toBe(en.errors.timeLimitNone);
  });

  it('explains a total below the recorded days and a Steam-kept time', () => {
    expect(errorMessage(new ApiRequestError('x', 400, 'time_below_entries'), en)).toBe(
      en.errors.timeBelowEntries,
    );
    expect(errorMessage(new ApiRequestError('x', 409, 'steam_managed'), en)).toBe(
      en.errors.steamManaged,
    );
  });
});
