/**
 * A group of Steam achievements that is not the base game's (Steam's group 0): the achievements one DLC adds. Steam
 * gives its name and, for some games, the app id of the DLC.
 */
export interface AchievementGroup {
  id: number;
  name: string;
  dlcAppId: string | null;
}
