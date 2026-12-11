import {
  canUseOwnArtwork,
  type Collection,
  type ImageCandidateList,
  type ImageKind,
  type MediaDetail,
  type User,
  type Videogame,
} from '@metrack/domain';
import { ApiError } from '../api/ApiError.js';
import { imageRef, isImageHash } from '../images/imageRef.js';
import { ImageRejectedError } from '../images/ImageRejectedError.js';
import type { ImageStore } from '../images/ImageStore.js';
import type { MediaEditor } from '../media/MediaEditor.js';
import type { MediaEntity } from '../media/MediaEntity.js';
import type { SeriesRepository } from '../storage/repositories/SeriesRepository.js';
import type { ImageProvider } from './ImageProvider.js';
import type { ImageSubject } from './ImageSubject.js';

/** Lists artwork candidates from the providers and sets the one the user picks. */
export class ArtworkService {
  constructor(
    private readonly editor: MediaEditor,
    private readonly series: SeriesRepository,
    private readonly providers: readonly ImageProvider[],
    private readonly images: ImageStore,
  ) {}

  /**
   * The candidates every provider offers. A game linked to its base game (a DLC or an expansion) is also offered the
   * provider images of the base game, marked as such, after its own.
   */
  async candidates(
    collection: Collection,
    id: number,
    kind: ImageKind,
    user: User,
  ): Promise<ImageCandidateList> {
    const subject = await this.subject(collection, id);
    this.assertKind(collection, kind);
    const base = await this.baseGameOf(subject);
    const [result, fromBase] = await Promise.all([
      this.collect(subject, kind, user.id),
      base ? this.collect(base, kind, user.id) : null,
    ]);
    if (!base || !fromBase) return result;
    const offered = new Set(result.candidates.map((candidate) => candidate.url));
    for (const candidate of fromBase.candidates) {
      if (offered.has(candidate.url) || !this.fromProvider(base, kind, candidate.url)) continue;
      offered.add(candidate.url);
      result.candidates.push({ ...candidate, baseGame: true });
    }
    const failed = new Set(result.failures.map((failure) => failure.provider));
    result.failures.push(...fromBase.failures.filter((failure) => !failed.has(failure.provider)));
    return result;
  }

  /**
   * Points the entity at an image. A provider candidate is linked or copied as that provider requires;
   * owner and trusted users may also give a URL of any public site, copied as their own, or the reference
   * of an image they uploaded. Any user may pick an image of someone else that another user currently
   * uses for that same title and kind, which stays owned by its uploader.
   */
  async choose(
    collection: Collection,
    id: number,
    kind: ImageKind,
    url: string,
    user: User,
  ): Promise<MediaDetail<MediaEntity>> {
    const subject = await this.subject(collection, id);
    this.assertKind(collection, kind);
    let ref: string;
    if (this.fromProvider(subject, kind, url)) {
      ref = await this.fetching(() => this.images.reference(url, kind));
    } else if (await this.sharedImage(subject, kind, url, user)) {
      ref = url;
    } else if (!canUseOwnArtwork(user.role)) {
      throw new ApiError(
        403,
        'trusted_only',
        'Only trusted users can use covers and banners of their own',
      );
    } else if (url.startsWith(imageRef(''))) {
      const hash = url.slice(imageRef('').length);
      if (!isImageHash(hash) || !(await this.images.owns(hash, user.id))) {
        throw ApiError.badRequest('image_not_found', 'That image is not one of yours');
      }
      ref = url;
    } else {
      ref = await this.fetching(() =>
        this.images.copyOrLinkForUser(url, user.id, user.role === 'owner'),
      );
    }
    return this.editor.setImage(collection, id, kind, ref);
  }

  private async collect(
    subject: ImageSubject,
    kind: ImageKind,
    userId: number,
  ): Promise<ImageCandidateList> {
    const result: ImageCandidateList = { candidates: [], failures: [] };
    for (const provider of this.providers) {
      if (!provider.supports(subject.type, kind)) continue;
      try {
        result.candidates.push(...(await provider.candidates(subject, kind, userId)));
      } catch (error) {
        result.failures.push({
          provider: provider.name,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    return result;
  }

  private fromProvider(subject: ImageSubject, kind: ImageKind, url: string): boolean {
    return this.providers.some((p) => p.supports(subject.type, kind) && p.owns(url));
  }

  private async baseGameOf(subject: ImageSubject): Promise<ImageSubject | null> {
    if (subject.type !== 'videogame' || subject.entity.parentId === null) return null;
    const base = await this.editor.kind('games').repository.get(subject.entity.parentId);
    return base ? { type: 'videogame', entity: base as Videogame } : null;
  }

  private async sharedImage(
    subject: ImageSubject,
    kind: ImageKind,
    url: string,
    user: User,
  ): Promise<boolean> {
    if (!url.startsWith(imageRef(''))) return false;
    const hash = url.slice(imageRef('').length);
    if (!isImageHash(hash)) return false;
    const shared = await this.images.usedByOthers(subject.type, kind, subject.entity.id, user.id);
    return shared.some((image) => image.hash === hash);
  }

  private async fetching(work: () => Promise<string>): Promise<string> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof ImageRejectedError) throw error;
      throw new ApiError(
        502,
        'image_download_failed',
        error instanceof Error ? error.message : 'Image download failed',
      );
    }
  }

  private assertKind(collection: Collection, kind: ImageKind): void {
    if (!this.editor.kind(collection).imageKinds.includes(kind)) {
      throw ApiError.badRequest('unsupported_image_kind', `${collection} have no ${kind}`);
    }
  }

  private async subject(collection: Collection, id: number): Promise<ImageSubject> {
    const entity = await this.editor.require(collection, id);
    const type = this.editor.kind(collection).type;
    if (type === 'season') {
      const season = entity as Extract<ImageSubject, { type: 'season' }>['entity'];
      const series = await this.series.get(season.seriesId);
      if (!series) throw ApiError.notFound();
      return { type, entity: season, series };
    }
    return { type, entity } as ImageSubject;
  }
}
