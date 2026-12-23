import type { User, UserRole } from '@metrack/domain';
import { text } from '../mapping/rowMapping.js';
import { userFromRow } from '../mapping/userFromRow.js';
import type { NewUser } from '../repositories/NewUser.js';
import type { UserRepository } from '../repositories/UserRepository.js';
import type { D1Database } from './D1Database.js';
import { execute, queryAll, queryFirst } from './d1Query.js';

export class D1UserRepository implements UserRepository {
  constructor(
    private readonly db: D1Database,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async create(user: NewUser): Promise<User> {
    const meta = await execute(
      this.db,
      'INSERT INTO user (name, email, created_at, onboarded_at) VALUES (?, ?, ?, ?)',
      user.name,
      user.email,
      this.now().toISOString(),
      this.now().toISOString(),
    );
    const created = await this.get(meta.last_row_id);
    if (!created) throw new Error('The new user was not stored');
    return created;
  }

  async get(id: number): Promise<User | undefined> {
    const row = await queryFirst(this.db, 'SELECT * FROM user WHERE id = ?', id);
    return row ? userFromRow(row) : undefined;
  }

  /** Reads every account; cache it or keep it to admin screens (nr8fn1). */
  async list(): Promise<User[]> {
    return (await queryAll(this.db, 'SELECT * FROM user ORDER BY id')).map(userFromRow);
  }

  async setRole(id: number, role: UserRole): Promise<void> {
    await execute(this.db, 'UPDATE user SET role = ? WHERE id = ?', role, id);
  }

  async findByGoogleSub(sub: string): Promise<User | undefined> {
    const row = await queryFirst(this.db, 'SELECT * FROM user WHERE google_sub = ?', sub);
    return row ? userFromRow(row) : undefined;
  }

  async findByEmail(email: string): Promise<User | undefined> {
    const row = await queryFirst(this.db, 'SELECT * FROM user WHERE email = ?', email);
    return row ? userFromRow(row) : undefined;
  }

  async linkGoogleSub(id: number, sub: string): Promise<boolean> {
    const meta = await execute(
      this.db,
      'UPDATE user SET google_sub = ? WHERE id = ? AND google_sub IS NULL',
      sub,
      id,
    );
    return meta.changes > 0;
  }

  async setGoogleSub(id: number, sub: string | null): Promise<void> {
    await execute(this.db, 'UPDATE user SET google_sub = ? WHERE id = ?', sub, id);
  }

  async googleSubOf(id: number): Promise<string | null> {
    const row = await queryFirst(this.db, 'SELECT google_sub FROM user WHERE id = ?', id);
    return text(row?.google_sub);
  }

  async createdAtByUser(): Promise<Map<number, string>> {
    const rows = await queryAll(this.db, 'SELECT id, created_at FROM user');
    return new Map(rows.map((row) => [Number(row.id), String(row.created_at)]));
  }

  async isWelcomed(id: number): Promise<boolean> {
    const row = await queryFirst(this.db, 'SELECT onboarded_at FROM user WHERE id = ?', id);
    return row?.onboarded_at !== null;
  }

  async rename(id: number, name: string): Promise<void> {
    await execute(this.db, 'UPDATE user SET name = ? WHERE id = ?', name, id);
  }

  async completeWelcome(id: number, name: string, at: string): Promise<void> {
    await execute(this.db, 'UPDATE user SET name = ?, onboarded_at = ? WHERE id = ?', name, at, id);
  }
}
