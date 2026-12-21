import type { Language } from '@metrack/domain';
import type { PublicRenderLookup } from './PublicRenderLookup.js';

/**
 * Resolves the owner of a handle and what was last rendered for one public page. A stored body is valid only
 * while the version it was rendered at equals the user's content version, it was rendered in the language the
 * owner has now and, where the cache tells a build, by the build that is running.
 */
export interface PublicRenderCache {
  /** The user a handle belongs to with the stored body for `cacheKey` in the owner's current language, or undefined for an unknown handle. */
  lookup(
    handle: string,
    cacheKey: string,
    variant?: string,
  ): Promise<PublicRenderLookup | undefined>;
  /** Keeps a body rendered in `language` at `version`, replacing the previous one. Answers when it was rendered (epoch seconds). */
  store(
    userId: number,
    cacheKey: string,
    language: Language,
    version: number,
    contentType: string,
    body: string,
    variant?: string,
  ): Promise<number | null>;
}
