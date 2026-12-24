import type { FetchFn } from '../http/FetchFn.js';
import { PublicAddressGuard } from '../images/PublicAddressGuard.js';
import type { UrlGuard } from '../images/UrlGuard.js';

/**
 * Reaches only push services at public addresses, without following redirects: any user registers the address of
 * their devices, and the connector runs inside the home network.
 */
export function publicPushFetch(
  guard: UrlGuard = new PublicAddressGuard(),
  fetchFn: FetchFn = fetch,
): FetchFn {
  return async (input, init) => {
    try {
      await guard.check(new URL(String(input)));
    } catch {
      throw new Error('the push service has no public address');
    }
    return fetchFn(input, { ...init, redirect: 'manual' });
  };
}
