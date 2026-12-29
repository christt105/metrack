import { HttpTransport } from './HttpTransport';
import { recodeToWebp } from '../logic/recodeToWebp';
import { AuthApi } from './areas/AuthApi';
import { AvatarsApi } from './areas/AvatarsApi';
import { LibraryApi } from './areas/LibraryApi';
import { SeasonsApi } from './areas/SeasonsApi';
import { ImagesApi } from './areas/ImagesApi';
import { FollowingApi } from './areas/FollowingApi';
import { SettingsApi } from './areas/SettingsApi';
import { PushApi } from './areas/PushApi';
import { SteamApi } from './areas/SteamApi';
import { ImportApi } from './areas/ImportApi';
import { CommunityApi } from './areas/CommunityApi';
import { AccountApi } from './areas/AccountApi';
import { AdminApi } from './areas/AdminApi';
import { WrappedApi } from './areas/WrappedApi';
import { TimeEntriesApi } from './areas/TimeEntriesApi';

/**
 * Typed access to the private editing API. The fetch function is injected so tests can fake the network.
 * `onUnauthenticated` runs when a call outside `/auth` is refused for lack of a session.
 */
export class ApiClient {
  readonly auth: AuthApi;
  readonly avatars: AvatarsApi;
  readonly library: LibraryApi;
  readonly seasons: SeasonsApi;
  readonly images: ImagesApi;
  readonly following: FollowingApi;
  readonly settings: SettingsApi;
  readonly push: PushApi;
  readonly steam: SteamApi;
  readonly imports: ImportApi;
  readonly account: AccountApi;
  readonly community: CommunityApi;
  readonly admin: AdminApi;
  readonly wrapped: WrappedApi;
  readonly timeEntries: TimeEntriesApi;

  constructor(
    fetchFn: typeof fetch = (...args) => fetch(...args),
    onUnauthenticated: () => void = () => {},
    recode: (file: Blob, maxSide: number) => Promise<Blob> = recodeToWebp,
    onReachable: (reachable: boolean) => void = () => {},
  ) {
    const transport = new HttpTransport(fetchFn, onUnauthenticated, onReachable);
    this.auth = new AuthApi(transport);
    this.avatars = new AvatarsApi(transport);
    this.library = new LibraryApi(transport);
    this.seasons = new SeasonsApi(transport);
    this.images = new ImagesApi(transport, recode);
    this.following = new FollowingApi(transport);
    this.settings = new SettingsApi(transport);
    this.push = new PushApi(transport);
    this.steam = new SteamApi(transport);
    this.imports = new ImportApi(transport);
    this.account = new AccountApi(transport);
    this.community = new CommunityApi(transport);
    this.admin = new AdminApi(transport);
    this.wrapped = new WrappedApi(transport);
    this.timeEntries = new TimeEntriesApi(transport);
  }
}
