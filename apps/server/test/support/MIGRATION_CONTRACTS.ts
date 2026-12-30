/**
 * Migrations allowed to contain destructive statements, keyed by file name (relative to `d1/migrations` for SQL and to
 * `src/storage/migrations` for TypeScript) with the reason. A new destructive migration is added here only in the
 * release after the code that stopped using what it removes; see the Migrations section of `docs/development.md`.
 */
export const MIGRATION_CONTRACTS: Readonly<Record<string, string>> = {
  'd1/0003_connector_token_scope.sql': 'rebuilds api_token to widen the scope check',
  'd1/0011_drop_season_override.sql': 'removes the unused season_override table',
  'd1/0013_drop_publish_settings.sql': 'removes the unused publish settings columns',
  'd1/0024_clear_public_render.sql': 'empties the public page cache, which is rebuilt on demand',
  'd1/0025_clear_public_render_share.sql':
    'empties the public page cache, which is rebuilt on demand',
  'd1/0026_clear_public_render_share_facts.sql':
    'empties the public page cache, which is rebuilt on demand',
  'd1/0027_episode_ordering.sql': 'rebuilds season and its dependants to add episode ordering',
  'd1/0045_community_push.sql': 'removes the giscus settings columns no code reads',
  'd1/0046_drop_ntfy_topic.sql': 'removes the ntfy topic column no code reads',
  'ts/0009-catalog-entries.ts':
    'rebuilds the catalog tables when splitting entries from the shared catalog',
  'ts/0011-data-owners.ts': 'rebuilds the data tables to add owners',
  'ts/0020-connector-token-scope.ts': 'rebuilds api_token to widen the scope check',
  'ts/0028-drop-season-override.ts': 'removes the unused season_override table',
  'ts/0030-drop-publish-settings.ts': 'removes the unused publish settings columns',
  'ts/0041-episode-ordering.ts': 'rebuilds season and its dependants to add episode ordering',
  'ts/0059-community-push.ts': 'removes the giscus settings columns no code reads',
  'ts/0060-drop-ntfy-topic.ts': 'removes the ntfy topic column no code reads',
};
