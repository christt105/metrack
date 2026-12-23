import { beforeEach, describe, expect, it } from 'vitest';
import type { Authenticator } from '../src/auth/Authenticator.js';
import { SqliteUserRepository } from '../src/storage/sqlite/SqliteUserRepository.js';
import { AsyncUserScope } from '../src/users/AsyncUserScope.js';
import { createTestApi, type TestApi } from './support/createTestApi.js';
import { fakeFetch } from './support/fakeFetch.js';

describe('PATCH /api/account', () => {
  let api: TestApi;
  let users: SqliteUserRepository;

  beforeEach(async () => {
    const authenticator: Authenticator = {
      userFor: async (headers) => users.get(Number(headers.get('x-test-user'))),
    };
    api = await createTestApi(fakeFetch({}).fetch, { authenticator, scope: new AsyncUserScope() });
    users = new SqliteUserRepository(api.db);
    await users.create({ name: 'Friend', email: 'friend@example.com' });
  });

  const rename = (payload: object, headers: Record<string, string> = { 'x-test-user': '2' }) =>
    api.app.inject({ method: 'PATCH', url: '/api/account', headers, payload });
  const names = async () => (await users.list()).map((user) => user.name);

  it('changes only the name of who asks, trimmed', async () => {
    const response = await rename({ name: '  Ana García ' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      id: 2,
      name: 'Ana García',
      email: 'friend@example.com',
      role: 'normal',
    });
    expect(await names()).toEqual(['Owner', 'Ana García']);
    expect((await rename({ name: 'x'.repeat(80) })).statusCode).toBe(200);
  });

  it('works for the owner too', async () => {
    expect((await rename({ name: 'Marta' }, { 'x-test-user': '1' })).statusCode).toBe(200);
    expect(await names()).toEqual(['Marta', 'Friend']);
  });

  it.each(['', '   ', 'x'.repeat(81), 'x'.repeat(500)])(
    'refuses an empty or too long name',
    async (name) => {
      const response = await rename({ name });
      expect(response.statusCode).toBe(400);
      expect(response.body).toContain('invalid_name');
      expect(response.body).toContain('1 to 80 characters');
      expect(await names()).toEqual(['Owner', 'Friend']);
    },
  );

  it('refuses anything else in the body, visitors and API tokens', async () => {
    expect((await rename({ name: 'Ana', role: 'owner' })).statusCode).toBe(400);
    expect((await rename({ name: 'Ana' }, {})).statusCode).toBe(401);
    const { secret } = await api.tokens.create(1, { name: 't', scope: 'write', expiresInDays: 30 });
    expect((await rename({ name: 'Ana' }, { authorization: `Bearer ${secret}` })).statusCode).toBe(
      403,
    );
    expect(await names()).toEqual(['Owner', 'Friend']);
  });
});
