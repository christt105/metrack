import type {
  Language,
  ApiToken,
  CreatedToken,
  CreateTokenRequest,
  SelfSettingsPatch,
  UserSettings,
  OwnSettings,
  PublicPage,
  PublicPagePatch,
} from '@metrack/domain';
import type { HttpTransport } from '../HttpTransport';

export class SettingsApi {
  constructor(private readonly transport: HttpTransport) {}

  ownSettings(): Promise<OwnSettings> {
    return this.transport.request('GET', '/settings');
  }

  updateLanguage(language: Language | null): Promise<UserSettings> {
    return this.transport.request('PATCH', '/settings', { language });
  }

  updateSteamId(steamId: string | null): Promise<UserSettings> {
    return this.transport.request('PATCH', '/settings', { steamId });
  }

  updateAlerts(
    alerts: Pick<SelfSettingsPatch, 'reviewAlerts' | 'communityAlerts' | 'commentAlerts'>,
  ): Promise<UserSettings> {
    return this.transport.request('PATCH', '/settings', alerts);
  }

  updateNextStaleAfterDays(nextStaleAfterDays: number | null): Promise<UserSettings> {
    return this.transport.request('PATCH', '/settings', { nextStaleAfterDays });
  }

  updatePublicPage(patch: PublicPagePatch): Promise<PublicPage> {
    return this.transport.request('PATCH', '/settings/public-page', patch);
  }

  listTokens(): Promise<ApiToken[]> {
    return this.transport.request('GET', '/tokens');
  }

  createToken(request: CreateTokenRequest): Promise<CreatedToken> {
    return this.transport.request('POST', '/tokens', request);
  }

  revokeToken(id: number): Promise<void> {
    return this.transport.request('DELETE', `/tokens/${id}`);
  }
}
