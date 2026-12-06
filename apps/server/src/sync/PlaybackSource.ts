import type { ArchivedLibrary, PlayRecord } from '@metrack/domain';

/** Read-only history of what was played, for one account. */
export interface PlaybackSource {
  listPlays(): Promise<PlayRecord[]>;
  /** Playback of the companion accounts; undefined when none are configured, which leaves hand-marked items alone. */
  listCompanionPlays?(): Promise<PlayRecord[] | undefined>;
  /** The movies and episodes the history remembers after they left the library; undefined when it keeps none. */
  listArchivedItems?(): Promise<ArchivedLibrary | undefined>;
}
