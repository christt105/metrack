import type { PublicPage } from '@metrack/domain';

/** The handle the user's public page is served under, or null while the page is off or has no handle. */
export function publicHandle(page: PublicPage | null): string | null {
  return page?.enabled && page.handle ? page.handle : null;
}
