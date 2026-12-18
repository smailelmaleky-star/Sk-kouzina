import { relations } from 'drizzle-orm';
import {
  boolean,
  date,
  index,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

// Utilisateurs authentifiés (Firebase Auth — propriétaire / opérateur)
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// جدول المشتركين (الأكواد، الصلاحية، والهوية)
export const subscribers = pgTable('subscribers', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  accessCode: text('access_code').notNull().unique(),
  signatureColor: text('signature_color').default('#D4AF37'),
  logoUrl: text('logo_url'),
  suspended: boolean('suspended').notNull().default(false),
  expiresAt: date('expires_at'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// جدول المشاريع وعروض الأسعار المعزولة لكل مشترك
export const subscriberQuotes = pgTable(
  'subscriber_quotes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    subscriberId: uuid('subscriber_id')
      .notNull()
      .references(() => subscribers.id, { onDelete: 'cascade' }),
    quoteRef: text('quote_ref').notNull(),
    clientName: text('client_name').notNull(),
    payload: jsonb('payload').notNull(),
    totalClient: numeric('total_client').notNull().default('0'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_quotes_subscriber').on(table.subscriberId)]
);

export const subscribersRelations = relations(subscribers, ({ many }) => ({
  quotes: many(subscriberQuotes),
}));

export const subscriberQuotesRelations = relations(subscriberQuotes, ({ one }) => ({
  subscriber: one(subscribers, {
    fields: [subscriberQuotes.subscriberId],
    references: [subscribers.id],
  }),
}));

export type DbUser = typeof users.$inferSelect;
export type DbSubscriber = typeof subscribers.$inferSelect;
export type DbSubscriberQuote = typeof subscriberQuotes.$inferSelect;
