/** Owner-only routes without ids, with what a request needs to pass validation; user 2 must be refused with 403. */
export const ISOLATION_ADMIN_ONLY: Readonly<Record<string, unknown>> = {
  'GET /api/users': undefined,
  'GET /api/users/summary': undefined,
  'GET /api/invites': undefined,
  'POST /api/invites': { maxUses: 1 },
  'GET /api/backups': undefined,
  'POST /api/backups': undefined,
  'POST /api/images/cleanup': undefined,
  'GET /api/connector/operator-devices': undefined,
  'POST /api/connector/maintenance/season-catalogs': undefined,
  'POST /api/connector/maintenance/season-catalog-refresh': undefined,
  'POST /api/connector/maintenance/steam-achievements': undefined,
  'POST /api/connector/maintenance/steam-library': undefined,
  'POST /api/connector/maintenance/community-push': { claim: false, vapidPublicKey: 'k' },
  'POST /api/connector/maintenance/community-activity': { dryRun: true },
};
