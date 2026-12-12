import type { FetchFn } from '../../http/FetchFn.js';
import { getJson } from '../../http/getJson.js';
import { HttpError } from '../../http/HttpError.js';
import type { SteamAchievementGroups } from './SteamAchievementGroups.js';
import type { SteamOwnedGame } from './SteamOwnedGame.js';
import type { SteamPlayerStats } from './SteamPlayerStats.js';
import type { SteamLanguage } from './SteamLanguage.js';
import type { SteamPlayerAchievement } from './SteamPlayerAchievement.js';
import type { SteamPlayerAchievements } from './SteamPlayerAchievements.js';
import type { SteamSchemaAchievement } from './SteamSchemaAchievement.js';
import { summarizeAchievements } from './summarizeAchievements.js';

const BASE = 'https://api.steampowered.com';

/**
 * Steam Web API. The key travels in the query string, as Steam requires, and never appears in an error: `getJson`
 * reports only the host and path of a failed request.
 */
export class SteamClient {
  constructor(
    private readonly fetchFn: FetchFn,
    private readonly apiKey: string,
  ) {}

  /**
   * Every game the account owns, free ones included. A private profile, or one whose game details are private,
   * is answered with an empty response, which is returned as an empty list.
   */
  async ownedGames(steamId: string): Promise<SteamOwnedGame[]> {
    const response = await getJson<{ response?: { games?: SteamOwnedGame[] } }>(
      this.fetchFn,
      `${BASE}/IPlayerService/GetOwnedGames/v1/`,
      {
        key: this.apiKey,
        steamid: steamId,
        include_appinfo: 1,
        include_played_free_games: 1,
        format: 'json',
      },
    );
    return response.response?.games ?? [];
  }

  /** The SteamID64 behind a vanity profile name, or null when no profile has it. */
  async resolveVanity(name: string): Promise<string | null> {
    const response = await getJson<{ response?: { success?: number; steamid?: string } }>(
      this.fetchFn,
      `${BASE}/ISteamUser/ResolveVanityURL/v1/`,
      { key: this.apiKey, vanityurl: name, format: 'json' },
    );
    return response.response?.success === 1 && response.response.steamid
      ? response.response.steamid
      : null;
  }

  /**
   * The achievements of one game for a player, in a single request: the list holds every achievement of the game
   * with whether the player unlocked it, so the total needs no schema request. Steam answers a game without
   * achievements or stats ("Requested app has no stats") with a 400, which is returned as `total: 0`. Any other
   * failure, a private profile included, throws, so it is never mistaken for a game without achievements.
   */
  async playerAchievements(steamId: string, appId: string): Promise<SteamPlayerAchievements> {
    return summarizeAchievements(await this.achievementList(steamId, appId));
  }

  /**
   * The raw list behind `playerAchievements`, with the same failure rules. With a `language` Steam also answers the
   * display name and description of each achievement in it.
   */
  async achievementList(
    steamId: string,
    appId: string,
    language?: SteamLanguage,
  ): Promise<SteamPlayerAchievement[]> {
    const target = new URL(`${BASE}/ISteamUserStats/GetPlayerAchievements/v1/`);
    target.searchParams.set('key', this.apiKey);
    target.searchParams.set('steamid', steamId);
    target.searchParams.set('appid', appId);
    if (language) target.searchParams.set('l', language);
    const response = await this.fetchFn(target, { headers: { Accept: 'application/json' } });
    const stats = await readStats(response);
    if (stats?.error !== undefined && /no stats/i.test(stats.error)) return [];
    if (!response.ok || !stats || stats.success === false) {
      throw new HttpError(
        `Request failed (${response.status}) for ${target.origin}${target.pathname}`,
        response.status,
      );
    }
    return stats.achievements ?? [];
  }

  /** The achievements a game defines, with names, descriptions and icon addresses in `language`; empty for a game without any. */
  async achievementSchema(
    appId: string,
    language: SteamLanguage,
  ): Promise<SteamSchemaAchievement[]> {
    const response = await getJson<{
      game?: { availableGameStats?: { achievements?: SteamSchemaAchievement[] } };
    }>(this.fetchFn, `${BASE}/ISteamUserStats/GetSchemaForGame/v2/`, {
      key: this.apiKey,
      appid: appId,
      l: language,
    });
    return response.game?.availableGameStats?.achievements ?? [];
  }

  /**
   * The share of the players of a game that unlocked each of its achievements, by API name, from an endpoint that
   * needs no key. Empty for a game without achievements or one Steam does not know.
   */
  async globalAchievementPercentages(appId: string): Promise<Map<string, number>> {
    const response = await getJson<{
      achievementpercentages?: { achievements?: { name?: string; percent?: number | string }[] };
    }>(this.fetchFn, `${BASE}/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/`, {
      gameid: appId,
      format: 'json',
    });
    const percentages = new Map<string, number>();
    for (const entry of response.achievementpercentages?.achievements ?? []) {
      const percent = Number(entry.percent);
      if (entry.name && Number.isFinite(percent)) percentages.set(entry.name, percent);
    }
    return percentages;
  }

  /**
   * Which achievements of a game belong to the base game and which to each DLC, from the endpoint the Steam client
   * uses, which needs no key. Group names come in `language`; a game Steam does not know answers no groups.
   */
  async achievementGroups(appId: string, language: SteamLanguage): Promise<SteamAchievementGroups> {
    const response = await getJson<{
      response?: {
        achievements?: { internal_name?: string; groupid?: number }[];
        groups?: { groupid?: number; localized_name?: string; dlcappid?: number }[];
      };
    }>(this.fetchFn, `${BASE}/IPlayerService/GetGameAchievements/v1/`, {
      appid: appId,
      language,
    });
    const groupOf = new Map<string, number>();
    for (const achievement of response.response?.achievements ?? []) {
      if (achievement.internal_name) {
        groupOf.set(achievement.internal_name, achievement.groupid ?? 0);
      }
    }
    const groups = (response.response?.groups ?? []).flatMap((group) =>
      group.groupid && group.groupid > 0
        ? [
            {
              id: group.groupid,
              name: group.localized_name?.trim() ?? '',
              dlcAppId: group.dlcappid ? String(group.dlcappid) : null,
            },
          ]
        : [],
    );
    return { groupOf, groups };
  }
}

async function readStats(response: Response): Promise<SteamPlayerStats | undefined> {
  try {
    return ((await response.json()) as { playerstats?: SteamPlayerStats }).playerstats;
  } catch {
    return undefined;
  }
}
