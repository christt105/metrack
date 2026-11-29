import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from './support/buildTestApp.js';
import { DiskStaticFiles } from '../src/web/DiskStaticFiles.js';
import { MigrationRunner } from '../src/storage/MigrationRunner.js';
import { migrations } from '../src/storage/migrations/index.js';
import { openTestDatabase } from './support/openTestDatabase.js';
import { signedInAs } from './support/signedInAs.js';
import { OWNER_SCOPE } from './support/ownerScope.js';
import { APP_CONTENT_SECURITY_POLICY } from '../src/api/appContentSecurityPolicy.js';

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'metrack-web-'));
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'index.html'), '<html>home</html>');
  writeFileSync(join(dir, 'assets', 'app.js'), 'console.log(1)');
  writeFileSync(join(dir, 'manifest.webmanifest'), '{}');
  writeFileSync(join(dir, 'sw.js'), 'self.skipWaiting()');
  return buildTestApp({
    appVersion: 'test',
    authenticator: signedInAs(),
    scope: OWNER_SCOPE,
    migrationRunner: new MigrationRunner(openTestDatabase(), migrations),
    web: new DiskStaticFiles(dir),
  });
}

describe('web app files', () => {
  it('gives the index and the static files the app policy once', async () => {
    const app = setup();
    for (const url of ['/', '/assets/app.js', '/movies/3']) {
      const response = await app.inject({ method: 'GET', url });
      const policy = String(response.headers['content-security-policy']);
      if (url === '/assets/app.js') expect(policy).toBe(APP_CONTENT_SECURITY_POLICY);
      else expect(policy).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+';/);
    }
  });

  it('serves files with validators and the index for app routes', async () => {
    const app = setup();
    const file = await app.inject({ method: 'GET', url: '/assets/app.js' });
    expect(file.statusCode).toBe(200);
    expect(file.body).toBe('console.log(1)');
    expect(file.headers['content-type']).toContain('javascript');
    expect(file.headers['cache-control']).toBe('public, max-age=0');
    expect(file.headers.etag).toMatch(/^W\//);
    const root = await app.inject({ method: 'GET', url: '/' });
    expect(root.body).toBe('<html>home</html>');
    const deep = await app.inject({ method: 'GET', url: '/movies/3' });
    expect(deep.statusCode).toBe(200);
    expect(deep.body).toBe('<html>home</html>');
  });

  it('returns a JSON 404 for missing app assets', async () => {
    const app = setup();
    const missing = await app.inject({ method: 'GET', url: '/assets/missing.js' });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ error: 'Not found', code: 'not_found' });
  });

  it('serves the manifest and the service worker with their types and no long cache', async () => {
    const app = setup();
    const manifest = await app.inject({ method: 'GET', url: '/manifest.webmanifest' });
    expect(manifest.statusCode).toBe(200);
    expect(manifest.headers['content-type']).toContain('application/manifest+json');
    expect(manifest.headers['cache-control']).toBe('public, max-age=0');
    const worker = await app.inject({ method: 'GET', url: '/sw.js' });
    expect(worker.statusCode).toBe(200);
    expect(worker.headers['content-type']).toContain('application/javascript');
    expect(worker.headers['cache-control']).toBe('public, max-age=0');
  });

  it('answers 304 to a matching validator', async () => {
    const app = setup();
    const first = await app.inject({ method: 'GET', url: '/assets/app.js' });
    const again = await app.inject({
      method: 'GET',
      url: '/assets/app.js',
      headers: { 'if-none-match': first.headers.etag ?? '' },
    });
    expect(again.statusCode).toBe(304);
  });

  it('serves byte ranges and refuses ones past the end', async () => {
    const app = setup();
    const part = await app.inject({
      method: 'GET',
      url: '/assets/app.js',
      headers: { range: 'bytes=0-6' },
    });
    expect(part.statusCode).toBe(206);
    expect(part.body).toBe('console');
    expect(part.headers['content-range']).toBe('bytes 0-6/14');
    const past = await app.inject({
      method: 'GET',
      url: '/assets/app.js',
      headers: { range: 'bytes=50-60' },
    });
    expect(past.statusCode).toBe(416);
  });

  it('keeps unknown API addresses and other methods as JSON 404s and never leaves the directory', async () => {
    const app = setup();
    const api = await app.inject({ method: 'GET', url: '/api/nothing' });
    expect(api.statusCode).toBe(404);
    expect(api.json()).toEqual({ error: 'Not found', code: 'not_found' });
    expect((await app.inject({ method: 'POST', url: '/movies/3' })).statusCode).toBe(404);
    const escape = await app.inject({ method: 'GET', url: '/..%2F..%2Fetc%2Fpasswd' });
    expect(escape.body).toBe('<html>home</html>');
  });
});
