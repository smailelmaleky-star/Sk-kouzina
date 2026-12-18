import { and, desc, eq, isNull, gte, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { subscriberQuotes, subscribers, users } from './schema.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_RE.test(value.trim());
}

export async function getOrCreateUser(uid: string, email: string) {
  try {
    const result = await db
      .insert(users)
      .values({ uid, email })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export interface VerifiedSubscriberPublic {
  id: string;
  name: string;
  signatureColor: string;
  logoUrl: string | null;
}

/**
 * Vérification sécurisée d'un code abonné sans jamais exposer les autres codes.
 */
export async function verifySubscriberCodeDb(
  rawCode: string
): Promise<VerifiedSubscriberPublic | null> {
  const code = rawCode.trim();
  if (!code) return null;

  try {
    const todayYmd = new Date().toISOString().slice(0, 10);
    const rows = await db
      .select({
        id: subscribers.id,
        name: subscribers.name,
        signatureColor: subscribers.signatureColor,
        logoUrl: subscribers.logoUrl,
      })
      .from(subscribers)
      .where(
        and(
          sql`lower(trim(${subscribers.accessCode})) = lower(trim(${code}))`,
          eq(subscribers.suspended, false),
          or(isNull(subscribers.expiresAt), gte(subscribers.expiresAt, todayYmd))
        )
      )
      .limit(1);

    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      signatureColor: row.signatureColor || '#D4AF37',
      logoUrl: row.logoUrl ?? null,
    };
  } catch (error) {
    console.error('Database subscriber verification failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

/**
 * Recherche un abonné par code (TRIM + insensible à la casse) quel que soit son statut
 * pour renvoyer un message précis : inexistant / suspendu / expiré / actif.
 */
export async function findSubscriberByCodeAnyStatusDb(rawCode: string) {
  const code = rawCode.trim();
  if (!code) return null;
  try {
    const rows = await db
      .select({
        id: subscribers.id,
        name: subscribers.name,
        accessCode: subscribers.accessCode,
        signatureColor: subscribers.signatureColor,
        logoUrl: subscribers.logoUrl,
        suspended: subscribers.suspended,
        expiresAt: subscribers.expiresAt,
      })
      .from(subscribers)
      .where(sql`lower(trim(${subscribers.accessCode})) = lower(trim(${code}))`)
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database subscriber code lookup failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getSubscriberByIdDb(id: string) {
  if (!isValidUuid(id)) return null;
  try {
    const rows = await db
      .select({
        id: subscribers.id,
        name: subscribers.name,
        accessCode: subscribers.accessCode,
        signatureColor: subscribers.signatureColor,
        logoUrl: subscribers.logoUrl,
        suspended: subscribers.suspended,
        expiresAt: subscribers.expiresAt,
      })
      .from(subscribers)
      .where(eq(subscribers.id, id))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database get subscriber by id failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listSubscribersDb() {
  try {
    return await db
      .select({
        id: subscribers.id,
        name: subscribers.name,
        accessCode: subscribers.accessCode,
        signatureColor: subscribers.signatureColor,
        logoUrl: subscribers.logoUrl,
        suspended: subscribers.suspended,
        expiresAt: subscribers.expiresAt,
        createdAt: subscribers.createdAt,
      })
      .from(subscribers)
      .orderBy(desc(subscribers.createdAt));
  } catch (error) {
    console.error('Database list subscribers failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function createSubscriberDb(input: {
  name: string;
  accessCode: string;
  signatureColor?: string;
  logoUrl?: string | null;
  expiresAt?: string | null;
}) {
  try {
    const rows = await db
      .insert(subscribers)
      .values({
        name: input.name.trim(),
        accessCode: input.accessCode.trim(),
        signatureColor: input.signatureColor || '#D4AF37',
        logoUrl: input.logoUrl ?? null,
        suspended: false,
        expiresAt: input.expiresAt || null,
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Database create subscriber failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function updateSubscriberDb(
  id: string,
  patch: Partial<{
    name: string;
    accessCode: string;
    signatureColor: string;
    logoUrl: string | null;
    suspended: boolean;
    expiresAt: string | null;
  }>
) {
  if (!isValidUuid(id)) return null;
  try {
    const rows = await db
      .update(subscribers)
      .set(patch)
      .where(eq(subscribers.id, id))
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database update subscriber failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function deleteSubscriberDb(id: string): Promise<boolean> {
  if (!isValidUuid(id)) return false;
  try {
    const rows = await db
      .delete(subscribers)
      .where(eq(subscribers.id, id))
      .returning({ id: subscribers.id });
    return rows.length > 0;
  } catch (error) {
    console.error('Database delete subscriber failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function replaceAllSubscribersDb(
  entries: Array<{
    name: string;
    accessCode: string;
    signatureColor: string;
    suspended: boolean;
    expiresAt: string | null;
    logoUrl?: string | null;
  }>
) {
  try {
    await db.transaction(async (tx) => {
      await tx.delete(subscribers);
      if (entries.length > 0) {
        await tx.insert(subscribers).values(
          entries.map((e) => ({
            name: e.name.trim(),
            accessCode: e.accessCode.trim(),
            signatureColor: e.signatureColor || '#D4AF37',
            suspended: e.suspended,
            expiresAt: e.expiresAt || null,
            logoUrl: e.logoUrl ?? null,
          }))
        );
      }
    });
    return await listSubscribersDb();
  } catch (error) {
    console.error('Database replace subscribers failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function upsertSubscriberByCodeDb(input: {
  name: string;
  accessCode: string;
  signatureColor: string;
  suspended: boolean;
  expiresAt: string | null;
  logoUrl?: string | null;
}) {
  try {
    const existing = await findSubscriberByCodeAnyStatusDb(input.accessCode);
    if (existing) {
      const updated = await db
        .update(subscribers)
        .set({
          name: input.name.trim(),
          accessCode: input.accessCode.trim(),
          signatureColor: input.signatureColor || '#D4AF37',
          suspended: input.suspended,
          expiresAt: input.expiresAt || null,
          ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl } : {}),
        })
        .where(eq(subscribers.id, existing.id))
        .returning();
      return updated[0] ?? null;
    }
    const inserted = await db
      .insert(subscribers)
      .values({
        name: input.name.trim(),
        accessCode: input.accessCode.trim(),
        signatureColor: input.signatureColor || '#D4AF37',
        suspended: input.suspended,
        expiresAt: input.expiresAt || null,
        logoUrl: input.logoUrl ?? null,
      })
      .returning();
    return inserted[0] ?? null;
  } catch (error) {
    console.error('Database upsert subscriber failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listQuotesForSubscriberDb(subscriberId: string) {
  if (!isValidUuid(subscriberId)) return [];
  try {
    return await db
      .select({
        id: subscriberQuotes.id,
        subscriberId: subscriberQuotes.subscriberId,
        quoteRef: subscriberQuotes.quoteRef,
        clientName: subscriberQuotes.clientName,
        payload: subscriberQuotes.payload,
        totalClient: subscriberQuotes.totalClient,
        updatedAt: subscriberQuotes.updatedAt,
      })
      .from(subscriberQuotes)
      .where(eq(subscriberQuotes.subscriberId, subscriberId))
      .orderBy(desc(subscriberQuotes.updatedAt));
  } catch (error) {
    console.error('Database list quotes failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function upsertQuoteForSubscriberDb(input: {
  id?: string;
  subscriberId: string;
  quoteRef: string;
  clientName: string;
  payload: unknown;
  totalClient: number;
}) {
  if (!isValidUuid(input.subscriberId)) return null;
  try {
    const safeTotal = Number.isFinite(input.totalClient) ? String(input.totalClient) : '0';

    if (input.id && isValidUuid(input.id)) {
      const updated = await db
        .update(subscriberQuotes)
        .set({
          quoteRef: input.quoteRef,
          clientName: input.clientName,
          payload: input.payload,
          totalClient: safeTotal,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(subscriberQuotes.id, input.id),
            eq(subscriberQuotes.subscriberId, input.subscriberId)
          )
        )
        .returning();
      if (updated[0]) return updated[0];
    }

    const existingByRef = await db
      .select({ id: subscriberQuotes.id })
      .from(subscriberQuotes)
      .where(
        and(
          eq(subscriberQuotes.subscriberId, input.subscriberId),
          eq(subscriberQuotes.quoteRef, input.quoteRef)
        )
      )
      .limit(1);
    if (existingByRef[0]) {
      const updated = await db
        .update(subscriberQuotes)
        .set({
          clientName: input.clientName,
          payload: input.payload,
          totalClient: safeTotal,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(subscriberQuotes.id, existingByRef[0].id),
            eq(subscriberQuotes.subscriberId, input.subscriberId)
          )
        )
        .returning();
      if (updated[0]) return updated[0];
    }

    const inserted = await db
      .insert(subscriberQuotes)
      .values({
        subscriberId: input.subscriberId,
        quoteRef: input.quoteRef,
        clientName: input.clientName,
        payload: input.payload,
        totalClient: safeTotal,
        updatedAt: new Date(),
      })
      .returning();
    return inserted[0] ?? null;
  } catch (error) {
    console.error('Database upsert quote failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function deleteQuoteForSubscriberDb(
  subscriberId: string,
  quoteId: string
): Promise<boolean> {
  if (!isValidUuid(subscriberId) || !isValidUuid(quoteId)) return false;
  try {
    const rows = await db
      .delete(subscriberQuotes)
      .where(
        and(
          eq(subscriberQuotes.id, quoteId),
          eq(subscriberQuotes.subscriberId, subscriberId)
        )
      )
      .returning({ id: subscriberQuotes.id });
    return rows.length > 0;
  } catch (error) {
    console.error('Database delete quote failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
