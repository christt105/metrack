# Developing metrack

## Layout

- `packages/domain`: pure domain logic, no HTTP or database.
- `packages/site`: pure renderer of the public pages (HTML, RSS and its own stylesheet, script, font and images) from one user's data; no database, no disk, no Node-only APIs.
- `packages/export`: pure builder of the vault mirror notes from stored data, plus the helpers the public pages share.
- `apps/server`: Hono API, SQLite storage and migrations; also serves the built web app.
- `apps/web`: Vue 3 + Vite frontend.
- `apps/e2e`: Playwright smoke tests of the self-hosted app and the local Worker in desktop and mobile Chromium.

## Development

Requires Node 22.13 or later and npm 10.

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
```

The HTTP API used by the private editing interface is documented in [api.md](api.md); its types live in `@metrack/domain`.

The Cloudflare Workers build (D1, R2, Static Assets) is described in [worker.md](worker.md), including the tag-driven production deploy. The Worker cannot reach Jellyfin, so a second mode of the same image, the home connector (`metrack connector`), reads Jellyfin and Jellystat at home and syncs into it; see [connector.md](connector.md).

Run the API with `npm run dev:server` (port 8097, data in `./data`) and the web app with `npm run dev:web`, which proxies `/api` to the API.

## Browser smoke tests

```sh
npx playwright install --only-shell chromium
npm run build
npm run e2e
```

The suite starts the self-hosted server on `127.0.0.1:18097` with SQLite and starts Wrangler on a free loopback port with local D1, R2 and the built web app. Both servers use fresh temporary databases and a fake movie provider. Set `METRACK_E2E_PORT` if the self-hosted port is busy. Run `npm run e2e -- --project=worker-desktop` to select one project. These tests run separately from `npm test`.

## Dependencies

- The web app's packages (`vue`, `vue-router`, Vite and the rest) are dev dependencies because Vite bundles them into static files, so the image ships none of them.
- `node:sqlite` (built into Node 22): avoids a native module and a build toolchain in the image; it is still marked experimental, so it is confined to `apps/server/src/storage` and the image silences its warning.
- `hono` (MIT, no dependencies of its own) and `@hono/node-server` (MIT): routing on web-standard `Request` and `Response`, so the same app can later run outside Node; the Node adapter, the static files and `node:sqlite` stay in Node-only modules (`main.ts`, `web/`, `storage/`). Tests send requests in-process through `app.request`.
- `pg`: the only way to read Jellystat, which exposes its history through its own login-protected API and its Postgres database; used for one read-only query.
- `vue`, `vite`, `@vitejs/plugin-vue`, `vue-tsc`: the frontend.
- `yaml`: parses note frontmatter (quoted strings, block lists, multi-line values) and quotes values when writing front matter, both of which a hand-written implementation would get subtly wrong; zero dependencies of its own.
- `vitest`, `eslint`, `prettier`, `typescript`, `tsx`: tests, lint, formatting, type checking and dev reload.

## Migrations

Migrations are TypeScript modules in `apps/server/src/storage/migrations`, numbered from 1 and registered in `index.ts`; versions only have to increase, so a number can be left free for a branch that has not landed yet. At startup every migration not yet recorded in `schema_migrations` runs, in order and each in its own transaction, even one numbered below the latest already applied.

### Safe schema evolution

The Worker applies D1 migrations before it deploys the code, so for a while the previous code runs on the new schema. Every migration must therefore be additive: new tables, new nullable or defaulted columns, new indexes, data fixes that old code tolerates.

`apps/server/test/MigrationSafety.test.ts` scans `apps/server/d1/migrations/*.sql` and the TypeScript migrations and fails on `DROP TABLE|COLUMN|INDEX|VIEW|TRIGGER`, `ALTER TABLE ... RENAME` (so also table rebuilds), `DELETE FROM` and `TRUNCATE`, after lower-casing, collapsing whitespace and removing comments. A migration that really needs one is a contract migration:

1. Ship the code that stops using the column, table or rows in one release.
2. Ship the destructive migration (its SQL file and its TypeScript twin) in the next release, once nothing running reads what it removes.
3. Add both files to `apps/server/test/support/MIGRATION_CONTRACTS.ts` with a one-line reason (`d1/<file>.sql`, `ts/<file>.ts`). The test also fails when a listed file no longer exists or is no longer destructive.

Every destructive migration applied before the check existed is already listed.
