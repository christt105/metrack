import type { Invite } from '@metrack/domain';
import { inviteStatus } from '../invites/inviteStatus.js';
import { OWNER_ID } from '../users/OWNER_ID.js';
import type { StoredImage } from '../images/StoredImage.js';
import { ZipArchive } from './ZipArchive.js';
import type { AccountArchive } from './AccountArchive.js';
import type { AccountExport, ExportedImage } from './AccountExport.js';
import type { AccountExporterDeps } from './AccountExporterDeps.js';

const DATA_FILE = 'data.json';

/**
 * Collects what a user takes with them: `data.json` with everything they have and the list of the images they
 * own plus those their own titles use as cover or banner that someone else owns, and the ZIP that packs both with the image files under `images/`. Only that user's rows are read, so
 * it must run with the user bound in scope. With `checkFiles` off an image counts as present without asking
 * the store, which saves one lookup per image; the client then drops the entries whose bytes it cannot fetch.
 */
export class AccountExporter {
  constructor(
    private readonly deps: AccountExporterDeps,
    private readonly now: () => Date = () => new Date(),
    private readonly checkFiles = true,
  ) {}

  async build(userId: number): Promise<AccountArchive> {
    const exportedAt = this.now();
    const data = await this.data(userId, exportedAt);
    const zip = new ZipArchive(exportedAt);
    const present = new Set(data.images.filter((entry) => entry.file !== null).map((e) => e.hash));
    for (const image of await this.exportable(userId)) {
      if (present.has(image.hash)) {
        zip.add(archivePath(image), await this.deps.images.read(image));
      }
    }
    zip.add(DATA_FILE, Buffer.from(JSON.stringify(data, null, 2), 'utf8'), true);
    return { fileName: fileNameFor(userId, exportedAt), bytes: zip.toBuffer() };
  }

  private async exportable(userId: number): Promise<StoredImage[]> {
    const byHash = new Map<string, StoredImage>();
    for (const image of await this.deps.images.ownedBy(userId)) byHash.set(image.hash, image);
    for (const image of await this.deps.images.referencedBy(userId)) {
      if (!byHash.has(image.hash)) byHash.set(image.hash, image);
    }
    return [...byHash.values()];
  }

  private async invites(): Promise<Invite[]> {
    const now = this.now();
    return (await this.deps.invites.list()).map((stored) => ({
      ...stored,
      status: inviteStatus(stored, now),
    }));
  }

  async data(userId: number, exportedAt: Date = this.now()): Promise<AccountExport> {
    const { deps } = this;
    const user = await deps.users.get(userId);
    if (!user) throw new Error(`There is no user ${userId}`);
    const images: ExportedImage[] = [];
    const owned = new Set((await deps.images.ownedBy(userId)).map((image) => image.hash));
    for (const image of await this.exportable(userId)) {
      const present = !this.checkFiles || (await deps.images.hasFile(image));
      const file = present ? archivePath(image) : null;
      images.push({
        hash: image.hash,
        ref: image.ref,
        owned: owned.has(image.hash),
        file,
        mimeType: image.mimeType,
        width: image.width,
        height: image.height,
        byteSize: image.byteSize,
        sourceUrl: image.sourceUrl,
        createdAt: image.createdAt,
      });
    }
    const series = await deps.series.list();
    const seasons = await deps.seasons.listAllOrderings();
    const episodeWatches = (await deps.episodeWatches.list()).map((row) => ({
      seriesId: row.seriesId,
      watched: row.watched,
      skipped: row.skipped,
    }));
    const settings = await deps.settings.get(userId);
    return {
      format: 1,
      exportedAt: exportedAt.toISOString(),
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      settings: settings ?? null,
      publicPage: await deps.profiles.get(userId),
      tokens: await deps.apiTokens.listForUser(userId),
      invites: userId === OWNER_ID ? await this.invites() : [],
      movies: await deps.movies.list(),
      series,
      seasons,
      videogames: await deps.videogames.list(),
      playtimeSnapshots: await deps.steamLibrary.snapshots(userId),
      playtimeDays: await deps.steamLibrary.playtimeDays(userId),
      books: await deps.books.list(),
      timeEntries: await deps.timeEntries.list(),
      episodeWatches,
      unlinkedTitles: await deps.unlinked.list(),
      releaseAlerts: await deps.releaseAlerts.list(),
      images,
      follows: await deps.community.follows(userId),
      activity: await deps.community.activity(userId),
      comments: await deps.entryThreads.commentsBy(userId),
      reactions: await deps.entryThreads.reactionsBy(userId),
    };
  }
}

function archivePath(image: StoredImage): string {
  return `images/${image.hash}.${image.extension}`;
}

function fileNameFor(userId: number, at: Date): string {
  return `metrack-export-user-${userId}-${at.toISOString().slice(0, 10)}.zip`;
}
