import type { ImageCandidate, ImageKind, MediaType, Season } from '@metrack/domain';
import type { TvdbArtwork } from '../providers/tvdb/TvdbArtwork.js';
import type { TvdbArtworkRecordType } from '../providers/tvdb/TvdbArtworkRecordType.js';
import type { TvdbClient } from '../providers/tvdb/TvdbClient.js';
import { TvdbIdResolver } from '../providers/tvdb/TvdbIdResolver.js';
import { tvdbLanguage } from '../providers/tvdb/tvdbLanguage.js';
import type { ImageProvider } from './ImageProvider.js';
import type { ImageSubject } from './ImageSubject.js';

const TVDB_IMAGE_HOST = 'artworks.thetvdb.com';

/**
 * Covers (posters) and banners (backgrounds) from TheTVDB. Its scores have no stated scale, so candidates
 * are ordered by them within the provider and carry none.
 */
export class TvdbImageProvider implements ImageProvider {
  readonly name = 'tvdb';
  private readonly ids: TvdbIdResolver;

  constructor(private readonly client: TvdbClient) {
    this.ids = new TvdbIdResolver(client);
  }

  supports(type: MediaType): boolean {
    return type === 'movie' || type === 'series' || type === 'season';
  }

  async candidates(subject: ImageSubject, kind: ImageKind): Promise<ImageCandidate[]> {
    const artworks = await this.load(subject, kind);
    return artworks.map((artwork) => ({
      provider: this.name,
      url: artwork.image,
      thumbUrl: artwork.thumbnail || artwork.image,
      width: artwork.width ?? null,
      height: artwork.height ?? null,
      score: null,
      language: tvdbLanguage(artwork.language),
    }));
  }

  owns(url: string): boolean {
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'https:' && parsed.hostname === TVDB_IMAGE_HOST;
    } catch {
      return false;
    }
  }

  private async load(subject: ImageSubject, kind: ImageKind): Promise<TvdbArtwork[]> {
    const name = kind === 'cover' ? 'Poster' : 'Background';
    if (subject.type === 'movie') {
      const movieId = await this.ids.movie(subject.entity);
      if (movieId === null) return [];
      return this.ofType(await this.client.movieArtworks(movieId), 'movie', name);
    }
    if (subject.type === 'series') {
      const seriesId = await this.ids.series(subject.entity);
      return seriesId === null ? [] : this.seriesArtworks(seriesId, name);
    }
    if (subject.type === 'season' && kind === 'cover') {
      const seriesId = await this.ids.series(subject.series);
      if (seriesId === null) return [];
      const [own, shared] = await Promise.all([
        this.seasonPosters(seriesId, subject.entity),
        this.seriesArtworks(seriesId, name),
      ]);
      return [...own, ...shared];
    }
    return [];
  }

  private async seriesArtworks(seriesId: number, name: string): Promise<TvdbArtwork[]> {
    const typeId = await this.client.artworkTypeId('series', name);
    if (typeId === null) return [];
    return this.byScore(await this.client.seriesArtworks(seriesId, typeId), typeId);
  }

  private async seasonPosters(seriesId: number, season: Season): Promise<TvdbArtwork[]> {
    if (season.episodeGroup) return [];
    const number = season.tmdbSeasonNumber ?? season.number;
    const seasons = await this.client.seriesSeasons(seriesId);
    const match = seasons.find((s) => s.type?.type === 'official' && s.number === number);
    if (!match) return [];
    return this.ofType(await this.client.seasonArtworks(match.id), 'season', 'Poster');
  }

  private async ofType(
    artworks: TvdbArtwork[],
    recordType: TvdbArtworkRecordType,
    name: string,
  ): Promise<TvdbArtwork[]> {
    const typeId = await this.client.artworkTypeId(recordType, name);
    return typeId === null ? [] : this.byScore(artworks, typeId);
  }

  private byScore(artworks: TvdbArtwork[], typeId: number): TvdbArtwork[] {
    return artworks
      .filter((artwork) => artwork.type === typeId && artwork.image)
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  }
}
