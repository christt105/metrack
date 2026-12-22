import { normalizeHandle } from '@metrack/domain';
import { PREVIEW_HEIGHT, PREVIEW_WIDTH, publicPreview } from '@metrack/site';
import { ApiError } from '../api/ApiError.js';
import type { ApiRoutes } from '../api/ApiRoutes.js';
import type { RouteRequest } from '../api/RouteRequest.js';
import type { PublicProfileRepository } from '../storage/repositories/PublicProfileRepository.js';
import type { UserScope } from '../users/UserScope.js';
import { loadLibrary } from './loadLibrary.js';
import type { PublicRenderCache } from './PublicRenderCache.js';
import {
  MAX_PREVIEW_BYTES,
  PREVIEW_RECIPE_KEY,
  PREVIEW_STYLE_VERSION,
} from './hashPreviewRecipe.js';
import type { PublicSiteSources } from './PublicSiteSources.js';
import type { R2PreviewImages } from './R2PreviewImages.js';

const ROOT = '/api/connector/public-previews';
const OPTIONS = { config: { connector: true } };
const PNG_HEADER = [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82];

function isPreviewPng(bytes: unknown): bytes is Uint8Array {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 33) return false;
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return (
    PNG_HEADER.every((value, i) => bytes[i] === value) &&
    header.getUint32(16) === PREVIEW_WIDTH &&
    header.getUint32(20) === PREVIEW_HEIGHT
  );
}

export function registerPreviewConnectorRoutes(
  routes: ApiRoutes,
  images: R2PreviewImages,
  renders: PublicRenderCache,
  listHandles: () => Promise<string[]>,
  profiles: PublicProfileRepository,
  sources: PublicSiteSources,
  scope: UserScope,
): void {
  const authorize = (request: RouteRequest): void => {
    if (request.tokenScope !== 'connector') {
      throw ApiError.forbidden(
        'connector_scope_required',
        'Only a connector token renders previews',
      );
    }
  };

  const profile = async (request: RouteRequest) => {
    authorize(request);
    const handle = normalizeHandle(request.params.handle ?? '');
    const found = await renders.lookup(handle, PREVIEW_RECIPE_KEY);
    if (!found?.enabled) throw ApiError.notFound('Public profile not found');
    return { handle, found };
  };

  routes.get(ROOT, OPTIONS, (request) => {
    authorize(request);
    return listHandles();
  });
  routes.get(`${ROOT}/:handle`, OPTIONS, async (request) => {
    const { handle, found } = await profile(request);
    if (request.query.style !== String(PREVIEW_STYLE_VERSION)) return null;
    return images.pending(found, async () =>
      publicPreview(
        await loadLibrary(
          sources,
          scope,
          found.userId,
          handle,
          await profiles.get(found.userId),
          found.language,
          false,
        ),
      ),
    );
  });
  routes.put(
    `${ROOT}/:handle`,
    { ...OPTIONS, bodyLimit: MAX_PREVIEW_BYTES, rawBodyTypes: /^image\/png$/ },
    async (request) => {
      const { found } = await profile(request);
      const digest = request.query.digest;
      const replaces = request.query.replaces ?? null;
      if (
        request.query.style !== String(PREVIEW_STYLE_VERSION) ||
        typeof digest !== 'string' ||
        !/^[0-9a-f]{64}$/.test(digest) ||
        (replaces !== null && (typeof replaces !== 'string' || !/^[0-9a-f]{32}$/.test(replaces))) ||
        !isPreviewPng(request.body)
      ) {
        throw new ApiError(400, 'bad_preview', 'Expected a versioned 1200 by 630 PNG');
      }
      if (!(await images.publish(found, digest, replaces, request.body))) {
        throw new ApiError(409, 'preview_changed', 'The preview changed while it was rendering');
      }
      return { stored: true };
    },
  );
}
