import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { DrizzleDb } from '../drizzle.module';
import * as schema from '../schema';

import { UsersRepository } from './users.repository';

describe('UsersRepository (Testcontainers)', () => {
  let container: StartedPostgreSqlContainer;
  let db: DrizzleDb;
  let repo: UsersRepository;

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgis/postgis:16-3.4').start();
    const client = postgres(container.getConnectionUri(), { max: 1 });
    db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder: './src/db/migrations' });
    repo = new UsersRepository(db);
  }, 180_000);

  afterAll(async () => {
    await container?.stop();
  });

  it('inserts a user and reads it back by email', async () => {
    const inserted = await repo.insert({
      email: 'rider@example.com',
      units: 'metric',
      locale: 'fr',
      defaultPreference: 'balanced',
    });

    expect(inserted.id).toBeTruthy();
    expect(inserted.email).toBe('rider@example.com');

    const found = await repo.findByEmail('rider@example.com');
    expect(found?.id).toBe(inserted.id);
    expect(found?.locale).toBe('fr');
  });

  it('rejects a duplicate email via the unique constraint', async () => {
    await repo.insert({
      email: 'unique@example.com',
      units: 'metric',
      locale: 'en',
      defaultPreference: 'quiet',
    });
    await expect(
      repo.insert({
        email: 'unique@example.com',
        units: 'metric',
        locale: 'en',
        defaultPreference: 'quiet',
      }),
    ).rejects.toThrow();
  });
});
