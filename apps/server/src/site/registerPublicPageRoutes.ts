import { normalizeHandle, type Language } from '@metrack/domain';
import type { Context, Hono } from 'hono';
import {
  aboutPath,
  collagePath,
  homePath,
  profileShare,
  publicPreview,
  statsPath,
  isPublicKind,
  languageFromAcceptLanguage,
  messagesFor,
  chosenImageHashes,
  mentionedImageHashes,
  renderAbout,
  renderCollage,
  renderDetail,
  renderFeed,
  renderHome,
  renderPrivacy,
  renderIndex,
  renderStats,
  renderWrapped,
  siteAsset,
  siteAssetVersion,
  type Library,
  type ShareCard,
} from '@metrack/site';
import { isImageHash } from '../images/imageRef.js';
import type { ImageStore } from '../images/ImageStore.js';
import { requestedImageWidth } from '../images/requestedImageWidth.js';
import type { PublicProfileRepository } from '../storage/repositories/PublicProfileRepository.js';
import type { UserScope } from '../users/UserScope.js';
import { loadItemLibrary } from './loadItemLibrary.js';
import { loadLibrary } from './loadLibrary.js';
import type { PublicSiteSources } from './PublicSiteSources.js';
import type { ApiEnv } from '../api/ApiEnv.js';
import { publicNotFound } from './publicNotFound.js';
import { matchesEtag } from './matchesEtag.js';
import { notModified } from './notModified.js';
import type { PublicRenderCache } from './PublicRenderCache.js';
import type { PublicRenderLookup } from './PublicRenderLookup.js';
import { publicResponse } from './publicResponse.js';
import { renderEtag } from './renderEtag.js';
import type { WrappedService } from '../wrapped/WrappedService.js';
import { UncachedPublicRenders } from './UncachedPublicRenders.js';
import { robotsResponse } from './robotsResponse.js';
import { siteOrigin } from './siteOrigin.js';
import type { PreviewImageSource } from './PreviewImageSource.js';
import { PREVIEW_RECIPE_KEY, PREVIEW_STYLE_VERSION, previewRecipe } from './hashPreviewRecipe.js';
import { DEFAULT_PREVIEW_PNG } from './DEFAULT_PREVIEW_PNG.js';

export interface PublicPageDeps {
  profiles: PublicProfileRepository;
  sources: PublicSiteSources;
  scope: UserScope;
  images?: ImageStore;
  /** Stores rendered pages and tells their version; renders every request when unset. */
  renderCache?: PublicRenderCache;
  previewImages?: PreviewImageSource;
  /** Address the feed links to; the visitor's own address when unset. */
  publicUrl: string | null;
  /** Whether `X-Forwarded-Proto` and `X-Forwarded-Host` are the server's own reverse proxy's; false on the Worker. */
  trustForwardedHeaders: boolean;
  /** Computes the yearly summaries; the wrapped pages and the links to them are left out when unset. */
  wrapped?: WrappedService;
  /** Where the privacy page says to write about one's data; none when unset. */
  contactEmail: string | null;
}

const ID = /^[1-9]\d{0,9}$/;
const YEAR = /^\d{4}$/;
const HTML = 'text/html; charset=utf-8';
const JSON_TYPE = 'application/json; charset=utf-8';
const PUBLISHED_IMAGES = 'published-images';
const IMMUTABLE = 'public, max-age=31536000, immutable';
const STAND_IN = 'public, max-age=3600';
const GENERIC_PREVIEW_VERSION = `generic-${PREVIEW_STYLE_VERSION}`;
const PREVIEW_CACHE = 'public, max-age=0, must-revalidate';
const GENERIC_PREVIEW = Uint8Array.from(atob(DEFAULT_PREVIEW_PNG), (char) => char.charCodeAt(0));
const MAX_STORED_CHARS = 1_000_000;

/**
 * The privacy page at `/privacy` and the public pages under `/u/<handle>/`: the library home, one page per item, the statistics, the yearly summaries, the collage, the about
 * page, the index the scripts read, an RSS feed of what was finished and the images those pages show, plus the shared
 * theme files under `/u/assets/`. They need no sign-in, so they stay outside `/api`, and a page
 * exists only while its owner has a handle and has switched it on. Every other case answers with the same
 * 404, and every answer asks search engines to stay away.
 */
export function registerPublicPageRoutes(app: Hono<ApiEnv>, deps: PublicPageDeps): void {
  const visitorLanguage = (context: Context): Language =>
    languageFromAcceptLanguage(context.req.header('accept-language'));
  const notFound = (context: Context): Response => publicNotFound(visitorLanguage(context));

  app.get('/robots.txt', () => robotsResponse());
  app.get('/privacy', (context) =>
    publicResponse(
      renderPrivacy({ contactEmail: deps.contactEmail }, messagesFor(visitorLanguage(context))),
      'text/html; charset=utf-8',
      'private, max-age=300',
      200,
      undefined,
      true,
    ),
  );

  app.get('/u/assets/*', (context) => {
    const name = decodePath(new URL(context.req.url).pathname.slice('/u/assets/'.length));
    const asset = name === undefined ? undefined : siteAsset(name);
    if (!asset) return notFound(context);
    const current = context.req.query('v') === siteAssetVersion(name!);
    return publicResponse(asset.body, asset.contentType, current ? IMMUTABLE : STAND_IN);
  });

  const renders = deps.renderCache ?? new UncachedPublicRenders(deps.profiles);

  const libraryOf = async (
    userId: number,
    handle: string,
    language: Language,
    withTimeStats = true,
  ): Promise<Library> => {
    const page = await deps.profiles.get(userId);
    return loadLibrary(
      deps.sources,
      deps.scope,
      userId,
      normalizeHandle(handle),
      page,
      language,
      withTimeStats,
    );
  };

  /**
   * Answers from the stored render when it is current, with 304 when the visitor already holds it, and
   * otherwise produces the page and stores the result. A `null` page is a 404 and is never stored.
   */
  const answer = async (
    context: Context,
    cacheKey: string,
    contentType: string,
    produce: (found: PublicRenderLookup, handle: string) => Promise<string | null>,
    variant = '',
  ): Promise<Response> => {
    const handle = context.req.param('handle') ?? '';
    const found = await renders.lookup(handle, cacheKey, variant);
    if (!found?.enabled) return notFound(context);
    const tagOf = (renderedAt: number | null): string | undefined =>
      found.version === null || found.build === null || renderedAt === null
        ? undefined
        : renderEtag(
            found.userId,
            found.version,
            renderedAt,
            `${cacheKey}#${found.language}@${found.build}${variant}`,
          );
    if (found.cached) {
      const etag = tagOf(found.cached.renderedAt);
      if (etag !== undefined && matchesEtag(context.req.header('if-none-match') ?? null, etag)) {
        return notModified(etag, 'no-cache');
      }
      return publicResponse(found.cached.body, found.cached.contentType, 'no-cache', 200, etag);
    }
    const body = await produce(found, handle);
    if (body === null) return notFound(context);
    const renderedAt = await keep(found, cacheKey, contentType, body, variant);
    return publicResponse(body, contentType, 'no-cache', 200, tagOf(renderedAt));
  };

  const cached = (
    context: Context,
    cacheKey: string,
    contentType: string,
    render: (library: Library, userId: number) => string | Promise<string | null> | null,
    variant = '',
  ): Promise<Response> =>
    answer(
      context,
      cacheKey,
      contentType,
      async (found, handle) =>
        render(await libraryOf(found.userId, handle, found.language), found.userId),
      variant,
    );

  const keep = async (
    found: PublicRenderLookup,
    cacheKey: string,
    contentType: string,
    body: string,
    variant = '',
  ): Promise<number | null> => {
    if (found.version === null || body.length > MAX_STORED_CHARS) return null;
    try {
      return await renders.store(
        found.userId,
        cacheKey,
        found.language,
        found.version,
        contentType,
        body,
        variant,
      );
    } catch {
      return null;
    }
  };

  const accountPage =
    (
      key: string | (() => string),
      path: (handle: string) => string,
      render: (
        library: Library,
        share: ShareCard,
        userId: number,
      ) => string | null | Promise<string | null>,
    ) =>
    async (context: Context): Promise<Response> => {
      const origin = siteOrigin(context.req.raw, deps.publicUrl, deps.trustForwardedHeaders);
      const previews = deps.previewImages;
      const cloudVersion = previews?.publishedVersion
        ? ((await previews
            .publishedVersion(context.req.param('handle') ?? '')
            .catch(() => undefined)) ?? GENERIC_PREVIEW_VERSION)
        : undefined;
      return cached(
        context,
        `${typeof key === 'function' ? key() : key}@${origin}`,
        HTML,
        async (library, userId) => {
          const version =
            cloudVersion ?? (previews && (await previewRecipe(publicPreview(library))).digest);
          return render(
            library,
            profileShare(library, origin, path(library.handle), version),
            userId,
          );
        },
        cloudVersion === undefined ? '' : `.${cloudVersion}`,
      );
    };
  const home = accountPage('home', homePath, renderHome);
  app.get('/u/:handle', home);
  app.get('/u/:handle/', home);
  const statsKey = () => (deps.wrapped ? `stats@wrapped${deps.wrapped.latestYear()}` : 'stats');
  const stats = accountPage(statsKey, statsPath, async (library, share, userId) =>
    renderStats(library, (await deps.wrapped?.publicYears(userId)) ?? [], share),
  );
  app.get('/u/:handle/stats', stats);
  app.get('/u/:handle/stats/', stats);
  const collage = accountPage('collage', collagePath, renderCollage);
  app.get('/u/:handle/collage', collage);
  app.get('/u/:handle/collage/', collage);
  const about = accountPage('about', aboutPath, renderAbout);
  app.get('/u/:handle/about', about);
  app.get('/u/:handle/about/', about);
  if (deps.previewImages) {
    const previews = deps.previewImages;
    app.get('/u/:handle/preview.png', async (context) => {
      const handle = context.req.param('handle');
      const found = await renders.lookup(handle, PREVIEW_RECIPE_KEY);
      if (!found?.enabled) {
        const response = notFound(context);
        response.headers.set('Cache-Control', 'no-store');
        return response;
      }
      const image = await previews.read(found, async () =>
        publicPreview(await libraryOf(found.userId, handle, found.language, false)),
      );
      if (!image) {
        return publicResponse(GENERIC_PREVIEW, 'image/png', 'no-store');
      }
      return matchesEtag(context.req.header('if-none-match') ?? null, image.etag)
        ? notModified(image.etag, PREVIEW_CACHE)
        : publicResponse(await image.bytes(), 'image/png', PREVIEW_CACHE, 200, image.etag);
    });
  }
  const wrapped = deps.wrapped;
  if (wrapped) {
    const wrappedPage = async (context: Context): Promise<Response> => {
      const year = context.req.param('year') ?? '';
      if (!YEAR.test(year)) return notFound(context);
      const origin = siteOrigin(context.req.raw, deps.publicUrl, deps.trustForwardedHeaders);
      return cached(
        context,
        `wrapped/${year}@${origin}`,
        HTML,
        async (library, userId) => {
          const summary = await wrapped.publicSummary(userId, Number(year));
          return summary === null ? null : renderWrapped(library, summary, origin);
        },
        wrapped.renderVariant(Number(year)),
      );
    };
    app.get('/u/:handle/wrapped/:year', wrappedPage);
    app.get('/u/:handle/wrapped/:year/', wrappedPage);
  }
  app.get('/u/:handle/index.json', (context) =>
    cached(context, 'index.json', JSON_TYPE, renderIndex),
  );

  app.get('/u/:handle/feed.xml', (context) => {
    const origin = siteOrigin(context.req.raw, deps.publicUrl, deps.trustForwardedHeaders);
    return cached(context, `feed.xml@${origin}`, 'application/rss+xml; charset=utf-8', (library) =>
      renderFeed(library, origin),
    );
  });

  app.get('/u/:handle/images/:hash', async (context) => {
    const { handle, hash } = context.req.param();
    const width = requestedImageWidth(context.req.query('w'));
    if (!deps.images || !isImageHash(hash) || width === null) return notFound(context);
    const found = await renders.lookup(handle, PUBLISHED_IMAGES);
    if (!found?.enabled) return notFound(context);
    let list = found.cached?.body;
    if (list === undefined) {
      const library = await libraryOf(found.userId, handle, found.language);
      const hashes = chosenImageHashes(library);
      for (const mentioned of mentionedImageHashes(library)) {
        if (!hashes.has(mentioned) && (await deps.images.canPublish(mentioned, found.userId))) {
          hashes.add(mentioned);
        }
      }
      list = JSON.stringify([...hashes]);
      await keep(found, PUBLISHED_IMAGES, JSON_TYPE, list);
    }
    if (!list.includes(`"${hash}"`)) return notFound(context);
    const image = await deps.images.get(hash);
    if (!image || !(await deps.images.hasFile(image))) return notFound(context);
    if (width === undefined) {
      return publicResponse(await deps.images.read(image), image.mimeType, IMMUTABLE);
    }
    const sized = await deps.images.readSized(image, width);
    return publicResponse(sized.bytes, sized.mimeType, sized.variant ? IMMUTABLE : STAND_IN);
  });

  app.get('/u/:handle/:type/:id', async (context) => {
    const { type, id } = context.req.param();
    if (!isPublicKind(type) || !ID.test(id)) return notFound(context);
    const origin = siteOrigin(context.req.raw, deps.publicUrl, deps.trustForwardedHeaders);
    return answer(context, `${type}/${Number(id)}@${origin}`, HTML, async (found, handle) => {
      const library = await loadItemLibrary(
        deps.sources,
        deps.profiles,
        deps.scope,
        found.userId,
        handle,
        type,
        Number(id),
        found.language,
      );
      return library === null ? null : renderDetail(library, type, Number(id), origin);
    });
  });
}

function decodePath(path: string): string | undefined {
  try {
    return decodeURIComponent(path);
  } catch {
    return undefined;
  }
}
