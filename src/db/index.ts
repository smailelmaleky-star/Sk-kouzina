import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
  var _externalSchemaReady: Promise<void> | undefined;
}

export function isExternalDatabaseUrlMode(): boolean {
  return !process.env['SQL_HOST'] && Boolean(process.env['DATABASE_URL']?.trim());
}

function shouldUseSslForDatabaseUrl(rawUrl: string): boolean {
  const sslMode = (process.env['PGSSLMODE'] || '').trim().toLowerCase();
  if (sslMode === 'disable') return false;
  if (sslMode === 'require' || sslMode === 'verify-full' || sslMode === 'verify-ca') return true;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.searchParams.get('sslmode')?.toLowerCase() === 'disable') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return false;
    return true;
  } catch {
    return true;
  }
}

export const createPool = () => {
  if (!global._postgresPool) {
    const poolConfig: PoolConfig = isExternalDatabaseUrlMode()
      ? {
          connectionString: process.env['DATABASE_URL']!.trim(),
          ssl: shouldUseSslForDatabaseUrl(process.env['DATABASE_URL']!.trim())
            ? { rejectUnauthorized: false }
            : false,
          max: 10,
          connectionTimeoutMillis: 15000,
        }
      : {
          host: process.env['SQL_HOST'],
          user: process.env['SQL_USER'],
          password: process.env['SQL_PASSWORD'],
          database: process.env['SQL_DB_NAME'],
          max: 10,
          connectionTimeoutMillis: 15000,
        };

    global._postgresPool = new Pool(poolConfig);

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });

/**
 * Pour un déploiement externe (Render / PostgreSQL via DATABASE_URL) :
 * crée automatiquement les tables nécessaires si elles n'existent pas encore.
 * Non exécuté sur AI Studio Cloud SQL (SQL_HOST), où le schéma est géré par Drizzle Kit.
 */
export async function ensureExternalDatabaseSchema(): Promise<void> {
  if (!isExternalDatabaseUrlMode()) return;
  if (!global._externalSchemaReady) {
    global._externalSchemaReady = (async () => {
      const client = await pool.connect();
      try {
        await client.query(`
          CREATE EXTENSION IF NOT EXISTS pgcrypto;

          CREATE TABLE IF NOT EXISTS public.users (
            id serial PRIMARY KEY,
            uid text NOT NULL UNIQUE,
            email text NOT NULL,
            created_at timestamptz NOT NULL DEFAULT now()
          );

          CREATE TABLE IF NOT EXISTS public.subscribers (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            name text NOT NULL,
            access_code text UNIQUE NOT NULL,
            signature_color text DEFAULT '#D4AF37',
            logo_url text,
            suspended boolean NOT NULL DEFAULT false,
            expires_at date,
            created_at timestamptz NOT NULL DEFAULT now()
          );

          CREATE TABLE IF NOT EXISTS public.subscriber_quotes (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            subscriber_id uuid NOT NULL REFERENCES public.subscribers(id) ON DELETE cascade,
            quote_ref text NOT NULL,
            client_name text NOT NULL,
            payload jsonb NOT NULL,
            total_client numeric NOT NULL DEFAULT 0,
            updated_at timestamptz NOT NULL DEFAULT now()
          );

          CREATE INDEX IF NOT EXISTS idx_quotes_subscriber
            ON public.subscriber_quotes(subscriber_id);
        `);
        console.log('External PostgreSQL schema verified (subscribers, subscriber_quotes, users).');
      } finally {
        client.release();
      }
    })().catch((err) => {
      global._externalSchemaReady = undefined;
      throw err;
    });
  }
  return global._externalSchemaReady;
}
