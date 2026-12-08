import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

// Tabel Better Auth (core + organization plugin).
// Nama kolom mengikuti default Better Auth; jangan ganti tanpa menyesuaikan
// konfigurasi di src/lib/auth.ts.

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    activeOrganizationId: text("active_organization_id"),
  },
  (t) => [index("session_user_id_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Tenant. Satu organisasi = satu workspace pelanggan SaaS. */
export const organization = pgTable("organization", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  logo: text("logo"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  metadata: text("metadata"),
});

export const member = pgTable(
  "member",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("member"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    index("member_org_idx").on(t.organizationId),
    index("member_user_idx").on(t.userId),
  ],
);

export const invitation = pgTable("invitation", {
  id: text("id").primaryKey(),
  organizationId: text("organization_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  role: text("role"),
  status: text("status").notNull().default("pending"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  inviterId: text("inviter_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

// Tabel aplikasi

export const EVENT_STATUSES = ["draft", "published"] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const event = pgTable(
  "event",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    location: text("location").notNull(),
    quota: integer("quota").notNull(),
    posterKey: text("poster_key"),
    status: text("status").$type<EventStatus>().notNull().default("draft"),
    /** Jam antrean dibuka. Sebelum ini tombol "Masuk antrean" terkunci. */
    opensAt: timestamp("opens_at", { withTimezone: true }).notNull().defaultNow(),
    /** false = tanpa antrean: siapa pun yang menekan tombol langsung memegang kursi selama masih ada. */
    queueEnabled: boolean("queue_enabled").notNull().default(true),
    /** Berapa orang dilepas dari antrean per menit. */
    releaseRate: integer("release_rate").notNull().default(50),
    queuePaused: boolean("queue_paused").notNull().default(false),
    /** Nomor antrean terakhir yang dibagikan (naik terus, dipakai untuk urutan FIFO). */
    queueCounter: integer("queue_counter").notNull().default(0),
    /** Titik waktu pelepasan terakhir (token bucket kecepatan antrean). */
    releasedUntil: timestamp("released_until", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    unique("event_org_slug_unique").on(t.orgId, t.slug),
    index("event_org_idx").on(t.orgId),
    check("event_quota_positive", sql`${t.quota} > 0`),
    check("event_release_rate_positive", sql`${t.releaseRate} > 0`),
  ],
);

export const registration = pgTable(
  "registration",
  {
    id: text("id").primaryKey(),
    eventId: text("event_id")
      .notNull()
      .references(() => event.id, { onDelete: "cascade" }),
    /** Akun pemilik tiket. Null hanya untuk data lama sebelum antrean (tanpa akun). */
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    email: text("email").notNull(),
    phone: text("phone"),
    code: text("code").notNull().unique(),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    unique("registration_event_email_unique").on(t.eventId, t.email),
    unique("registration_event_user_unique").on(t.eventId, t.userId),
    index("registration_event_idx").on(t.eventId),
    index("registration_user_idx").on(t.userId),
  ],
);

export const QUEUE_STATUSES = ["waiting", "holding", "done", "expired", "left"] as const;
export type QueueStatus = (typeof QUEUE_STATUSES)[number];

/**
 * Satu nomor antrean. Status:
 * waiting → holding (dapat giliran, kursi ditahan) → done (tiket terbit)
 *                                                  → expired (waktu tahan habis)
 *                                                  → left (lepas kursi)
 * waiting → left (keluar dari antrean)
 * Satu akun hanya boleh punya satu nomor aktif (waiting/holding) per event.
 */
export const queueEntry = pgTable(
  "queue_entry",
  {
    id: text("id").primaryKey(),
    eventId: text("event_id")
      .notNull()
      .references(() => event.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    status: text("status").$type<QueueStatus>().notNull().default("waiting"),
    releasedAt: timestamp("released_at", { withTimezone: true }),
    holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    unique("queue_event_position_unique").on(t.eventId, t.position),
    uniqueIndex("queue_one_active_per_user")
      .on(t.eventId, t.userId)
      .where(sql`${t.status} in ('waiting', 'holding')`),
    index("queue_event_status_idx").on(t.eventId, t.status, t.position),
  ],
);

export type Event = typeof event.$inferSelect;
export type Registration = typeof registration.$inferSelect;
export type QueueEntry = typeof queueEntry.$inferSelect;
