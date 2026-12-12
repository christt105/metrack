import {
  type Language,
  type SteamAchievementSection,
  type SteamAchievementsDetail,
  type SteamAchievementsRequest,
  type SteamAchievementsResponse,
  type Videogame,
} from '@metrack/domain';
import { ApiError } from '../api/ApiError.js';
import { HttpError } from '../http/HttpError.js';
import type { SteamAchievementGroups } from '../providers/steam/SteamAchievementGroups.js';
import type { SteamClient } from '../providers/steam/SteamClient.js';
import type { SteamLanguage } from '../providers/steam/SteamLanguage.js';
import type { SteamPlayerAchievement } from '../providers/steam/SteamPlayerAchievement.js';
import { toSteamLanguage } from '../providers/steam/toSteamLanguage.js';
import type { UserSettingsRepository } from '../storage/repositories/UserSettingsRepository.js';
import type { VideogameRepository } from '../storage/repositories/VideogameRepository.js';
import { STEAM_ACHIEVEMENTS_BUDGET } from './SteamAchievementsBudget.js';
import type { SteamAchievementsGame } from './SteamAchievementsGame.js';
import type { SteamAchievementsSplit } from './SteamAchievementsSplit.js';
import { mergeAchievements } from './mergeAchievements.js';
import { splitAchievements } from './splitAchievements.js';

const SPENDABLE = STEAM_ACHIEVEMENTS_BUDGET.limit - STEAM_ACHIEVEMENTS_BUDGET.overhead;

function played(game: Videogame): number {
  return (game.timeSpentMinutes ?? 0) > 0 ? 1 : 0;
}

function cost(dlcs: number): number {
  return STEAM_ACHIEVEMENTS_BUDGET.game + dlcs * STEAM_ACHIEVEMENTS_BUDGET.dlc;
}

/**
 * Stores, for the games of the signed-in user that have a Steam app id, how many achievements Steam says they have and
 * how many the user unlocked. A game Steam says has no achievements is stored with a total of 0; a game Steam could
 * not answer for keeps its previous counts, so unknown is never turned into "0 of N" nor into a complete game.
 *
 * Steam keeps the achievements of a DLC in its base game, in a group of their own. Each group goes to the DLC of the
 * library linked to the base game that `matchAchievementGroups` pairs with it; a linked DLC without a group has none.
 * The base game counts every other group except those Steam names a DLC app for, so a game whose groups are not DLC
 * (a co-op campaign) keeps them all. The unlock days of a group no DLC of the library takes stay with the base game,
 * so they still count as activity. A DLC is never asked about by itself: its base game is.
 */
export class SteamAchievementsService {
  constructor(
    private readonly steam: SteamClient,
    private readonly games: VideogameRepository,
    private readonly settings: UserSettingsRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /**
   * Checks the next games of a pass, as many as fit in `STEAM_ACHIEVEMENTS_BUDGET` with their linked DLC: games with
   * playtime first, then games never checked, then the least recently checked. A pass is the games not checked since
   * its `asOf`, which the first request creates and every answer returns; every game asked is stamped, answered or
   * not, so a pass always ends. Call it again until `remaining` is 0. Asking for a DLC checks its base game.
   */
  async refresh(
    userId: number,
    request: SteamAchievementsRequest,
  ): Promise<SteamAchievementsResponse> {
    const steamId = (await this.settings.get(userId))?.steamId;
    if (!steamId) {
      throw ApiError.badRequest('steam_id_missing', 'Set your Steam account in the settings first');
    }
    const asOf = request.asOf ?? this.now().toISOString();
    if (Number.isNaN(Date.parse(asOf))) {
      throw ApiError.badRequest('invalid_as_of', 'asOf must be a date and time');
    }
    const library = await this.games.list();
    const dlcsOf = new Map<number, Videogame[]>();
    for (const game of library) {
      if (game.parentId === null) continue;
      dlcsOf.set(game.parentId, [...(dlcsOf.get(game.parentId) ?? []), game]);
    }
    const linked = library.filter((game) => game.steamAppId !== null && game.parentId === null);
    let pending: Videogame[];
    if (request.gameId !== undefined) {
      const asked = library.find((candidate) => candidate.id === request.gameId);
      const game = linked.find((candidate) => candidate.id === (asked?.parentId ?? asked?.id));
      if (!game) throw ApiError.notFound('Game not found or without a Steam app id');
      pending = [game];
    } else {
      pending = linked
        .filter((game) => game.achievementsCheckedAt === null || game.achievementsCheckedAt < asOf)
        .sort(
          (a, b) =>
            played(b) - played(a) ||
            (a.achievementsCheckedAt ?? '').localeCompare(b.achievementsCheckedAt ?? '') ||
            a.id - b.id,
        );
    }
    const batch: Videogame[] = [];
    let spent = 0;
    for (const game of pending) {
      const next = cost(dlcsOf.get(game.id)?.length ?? 0);
      if (batch.length > 0 && spent + next > SPENDABLE) break;
      batch.push(game);
      spent += next;
    }
    let failed = 0;
    for (const game of batch) {
      const outcome = await this.check(steamId, game, dlcsOf.get(game.id) ?? []);
      if (outcome === 'unanswered') failed += 1;
    }
    return {
      processed: batch.length,
      failed,
      remaining: pending.length - batch.length,
      asOf,
    };
  }

  /**
   * The achievements of one game of the user with names, descriptions and icons in `language` (the user's setting
   * when omitted), split by group as Steam's achievements page shows them. A DLC answers only its own group, from its
   * base game. It also stores the counts the same way `refresh` does, unless `readOnly`, for a token that may not
   * write. A game Steam could not answer for keeps its counts and is stamped as checked, as in `refresh`; a private
   * profile and any other failure are states of the answer, not errors.
   */
  async details(
    userId: number,
    gameId: number,
    options: { language?: Language; readOnly?: boolean } = {},
  ): Promise<SteamAchievementsDetail> {
    const library = await this.games.list();
    const asked = library.find((candidate) => candidate.id === gameId);
    const parent =
      asked?.parentId == null
        ? undefined
        : library.find((candidate) => candidate.id === asked.parentId);
    const game = parent ?? asked;
    if (!asked || !game || game.steamAppId === null) {
      throw ApiError.notFound('Game not found or without a Steam app id');
    }
    const settings = await this.settings.get(userId);
    if (!settings?.steamId) {
      throw ApiError.badRequest('steam_id_missing', 'Set your Steam account in the settings first');
    }
    const language = toSteamLanguage(options.language ?? settings.language);
    const dlcs = library.filter((candidate) => candidate.parentId === game.id);
    const checkedAt = this.now().toISOString();
    let own: { unlocked: number; total: number } | undefined;
    try {
      const player = await this.steam.achievementList(settings.steamId, game.steamAppId, language);
      const groups = await this.groupsFor(game.steamAppId, player, language, dlcs);
      if (!groups && asked.id !== game.id) throw new Error('Steam did not split the achievements');
      const split = splitAchievements(player, groups?.groups, dlcs);
      const counted = asked.id === game.id ? split.base : split.dlcs.get(asked.id);
      own = { unlocked: counted?.unlocked ?? 0, total: counted?.total ?? 0 };
      if (!options.readOnly && groups !== undefined) {
        await this.store(game, dlcs, split, checkedAt);
      }
      const schema =
        player.length === 0 ? [] : await this.steam.achievementSchema(game.steamAppId, language);
      const percentages =
        player.length === 0
          ? new Map<string, number>()
          : await this.percentages(game.steamAppId, groups?.display, schema);
      const all = mergeAchievements(schema, player, groups?.display.groupOf, percentages);
      const sections = this.sections(all, groups?.display, split.groupGames).filter((section) =>
        asked.id === game.id ? section.total > 0 : section.gameId === asked.id,
      );
      const shown = new Set(sections.map((section) => section.groupId));
      return {
        state: own.total === 0 ? 'none' : 'ok',
        unlocked: own.unlocked,
        total: own.total,
        achievements: all.filter((achievement) => shown.has(achievement.groupId)),
        sections,
      };
    } catch (cause) {
      if (!options.readOnly) {
        await this.games.update(game.id, { achievementsCheckedAt: checkedAt });
      }
      const status = cause instanceof HttpError ? cause.status : 0;
      return {
        state: status === 403 ? 'private' : 'unavailable',
        unlocked: own?.unlocked ?? asked.achievementsUnlocked ?? 0,
        total: own?.total ?? asked.achievementsTotal ?? 0,
        achievements: [],
        sections: [],
      };
    }
  }

  /**
   * Checks the given games of a user with a Steam id, two Steam requests each, and answers how many of them now store
   * different achievements, their DLC included. A game Steam could not answer for keeps its previous data and is
   * stamped as checked. The DLC of a game are only read when Steam splits its achievements in groups.
   */
  async refreshGames(steamId: string, games: readonly SteamAchievementsGame[]): Promise<number> {
    let changed = 0;
    for (const game of games) {
      if ((await this.check(steamId, game)) === 'changed') changed += 1;
    }
    return changed;
  }

  private async check(
    steamId: string,
    game: SteamAchievementsGame,
    known?: readonly Videogame[],
  ): Promise<'unanswered' | 'unchanged' | 'changed'> {
    const checkedAt = this.now().toISOString();
    const appId = game.steamAppId as string;
    let player: SteamPlayerAchievement[];
    let groups: SteamAchievementGroups | undefined;
    try {
      player = await this.steam.achievementList(steamId, appId);
      groups =
        player.length === 0
          ? { groupOf: new Map(), groups: [] }
          : await this.steam.achievementGroups(appId, 'english');
    } catch {
      await this.games.update(game.id, { achievementsCheckedAt: checkedAt });
      return 'unanswered';
    }
    const dlcs = known ?? (groups.groups.length === 0 ? [] : await this.games.listDlcs(game.id));
    const split = splitAchievements(player, groups, dlcs);
    return (await this.store(game, dlcs, split, checkedAt)) ? 'changed' : 'unchanged';
  }

  /**
   * The groups of a game: matched in English, whose group names are what the DLC titles of IGDB are written in, and
   * shown in `language`. Undefined when Steam could not answer, so nothing is split nor stored.
   */
  private async groupsFor(
    appId: string,
    player: readonly SteamPlayerAchievement[],
    language: SteamLanguage,
    dlcs: readonly Videogame[],
  ): Promise<{ groups: SteamAchievementGroups; display: SteamAchievementGroups } | undefined> {
    if (player.length === 0) {
      const none = { groupOf: new Map<string, number>(), groups: [] };
      return { groups: none, display: none };
    }
    try {
      const display = await this.steam.achievementGroups(appId, language);
      const groups =
        language === 'english' || display.groups.length === 0 || dlcs.length === 0
          ? display
          : await this.steam.achievementGroups(appId, 'english');
      return { groups, display };
    } catch {
      return undefined;
    }
  }

  /**
   * The share of players per achievement of a game and, for the achievements its base game's list does not cover, of
   * each DLC app Steam names for a group. A failed request only leaves those achievements without a percentage.
   */
  private async percentages(
    appId: string,
    groups: SteamAchievementGroups | undefined,
    schema: readonly { name: string }[],
  ): Promise<Map<string, number>> {
    const percentages = await this.percentagesOf(appId);
    const dlcApps = new Set((groups?.groups ?? []).flatMap((group) => group.dlcAppId ?? []));
    dlcApps.delete(appId);
    if (dlcApps.size === 0 || schema.every((definition) => percentages.has(definition.name))) {
      return percentages;
    }
    for (const dlcApp of dlcApps) {
      for (const [name, percent] of await this.percentagesOf(dlcApp)) {
        if (!percentages.has(name)) percentages.set(name, percent);
      }
    }
    return percentages;
  }

  private async percentagesOf(appId: string): Promise<Map<string, number>> {
    try {
      return await this.steam.globalAchievementPercentages(appId);
    } catch {
      return new Map();
    }
  }

  private sections(
    achievements: readonly { groupId: number; unlocked: boolean }[],
    groups: SteamAchievementGroups | undefined,
    groupGames: ReadonlyMap<number, number>,
  ): SteamAchievementSection[] {
    const ids = [0, ...(groups?.groups ?? []).map((group) => group.id)];
    for (const achievement of achievements) {
      if (!ids.includes(achievement.groupId)) ids.push(achievement.groupId);
    }
    return ids.map((groupId) => {
      const members = achievements.filter((achievement) => achievement.groupId === groupId);
      return {
        groupId,
        name:
          groupId === 0
            ? null
            : (groups?.groups.find((group) => group.id === groupId)?.name ?? null),
        gameId: groupId === 0 ? null : (groupGames.get(groupId) ?? null),
        unlocked: members.filter((achievement) => achievement.unlocked).length,
        total: members.length,
      };
    });
  }

  /** Stores what Steam answered for a game and its DLC and tells whether any of them differs from what it stored. */
  private async store(
    game: SteamAchievementsGame,
    dlcs: readonly Videogame[],
    split: SteamAchievementsSplit,
    checkedAt: string,
  ): Promise<boolean> {
    let changed = await this.write(game, split.base, checkedAt);
    for (const dlc of dlcs) {
      const own = split.dlcs.get(dlc.id);
      if (own && (await this.write(dlc, own, checkedAt))) changed = true;
    }
    return changed;
  }

  private async write(
    game: SteamAchievementsGame,
    found: SteamAchievementsSplit['base'],
    checkedAt: string,
  ): Promise<boolean> {
    const lastUnlockedAt =
      found.lastUnlockTime === null
        ? null
        : new Date(found.lastUnlockTime * 1000).toISOString().slice(0, 10);
    await this.games.update(game.id, {
      achievementsUnlocked: found.unlocked,
      achievementsTotal: found.total,
      achievementsLastUnlockedAt: lastUnlockedAt,
      achievementUnlocks: found.unlockDays,
      achievementsCheckedAt: checkedAt,
    });
    return (
      found.unlocked !== game.achievementsUnlocked ||
      found.total !== game.achievementsTotal ||
      lastUnlockedAt !== game.achievementsLastUnlockedAt ||
      JSON.stringify(found.unlockDays) !== JSON.stringify(game.achievementUnlocks)
    );
  }
}
