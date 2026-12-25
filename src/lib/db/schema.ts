import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  pgEnum,
  unique,
  index,
  primaryKey,
} from "drizzle-orm/pg-core";

// --- Enums ---

export const roleEnum = pgEnum("role", ["mentor", "mentee"]);

export const sessionStatusEnum = pgEnum("session_status", [
  "requested",
  "confirmed",
  "completed",
  "cancelled",
  // A request the mentor didn't answer in time (#230, ADR-0025)
  "expired",
]);

export const goalStatusEnum = pgEnum("goal_status", [
  "active",
  "completed",
  "paused",
]);

// Why a person was reported (#231, RFC-0018 §1)
export const reportReasonEnum = pgEnum("report_reason", [
  "harassment",
  "inappropriate",
  "spam",
  "impersonation",
  "unsafe",
  "other",
]);

export const reportStatusEnum = pgEnum("report_status", ["open", "actioned", "dismissed"]);

// --- Core: Users & Profiles ---

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const profiles = pgTable("profiles", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  role: roleEnum("role").notNull(),
  slug: text("slug").notNull().unique(),
  headline: text("headline"),
  bio: text("bio"),
  expertise: text("expertise").array(),
  links: text("links").array(),
  experienceYears: integer("experience_years"),
  available: boolean("available").notNull().default(false),
  // A mentor's own meeting room (Zoom, Teams, Jitsi…). Private: only shown to
  // the mentee of a confirmed session, never on the public profile (ADR-0026).
  videoUrl: text("video_url"),
  // Set by the operator while a report is looked into (RFC-0018 §3): a hidden
  // mentor can't be found or booked, and a hidden mentee can't book.
  hiddenAt: timestamp("hidden_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// --- Core: Sessions ---

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  mentorId: text("mentor_id")
    .notNull()
    .references(() => users.id),
  menteeId: text("mentee_id")
    .notNull()
    .references(() => users.id),
  status: sessionStatusEnum("status").notNull().default("requested"),
  startsAt: timestamp("starts_at").notNull(),
  endsAt: timestamp("ends_at").notNull(),
  cancelReason: text("cancel_reason"),
  // Meet link, set by the video host's calendar event (RFC-0012 §5)
  videoUrl: text("video_url"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// --- Core: Session outcomes ---

// Each participant's answer to "Did this session happen?" (#230, ADR-0025).
// One answer per person per session. Never shown per mentor; only counted.
export const sessionOutcomes = pgTable("session_outcomes", {
  id: text("id").primaryKey(),
  sessionId: text("session_id")
    .notNull()
    .references(() => sessions.id, { onDelete: "cascade" }),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  held: boolean("held").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [unique("session_outcomes_session_user_unique").on(t.sessionId, t.userId)]);

// --- Safety: reports and blocks (#231, RFC-0018, ADR-0027) ---

// Read only by the operator, never shown in the app. Kept 12 months after
// it's resolved, even if either person deletes their account (RFC-0018 §5).
export const reports = pgTable(
  "reports",
  {
    id: text("id").primaryKey(),
    reporterId: text("reporter_id").references(() => users.id, { onDelete: "set null" }),
    reportedId: text("reported_id").references(() => users.id, { onDelete: "set null" }),
    sessionId: text("session_id").references(() => sessions.id, { onDelete: "set null" }),
    reason: reportReasonEnum("reason").notNull(),
    details: text("details"),
    status: reportStatusEnum("status").notNull().default("open"),
    resolutionNote: text("resolution_note"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at"),
  },
  (t) => [
    // The per-reporter rate limit counts the last 24 hours
    index("reports_reporter_created_idx").on(t.reporterId, t.createdAt),
  ]
);

// A silent, two-way block: neither can book or see the other (RFC-0018 §2).
export const blocks = pgTable(
  "blocks",
  {
    blockerId: text("blocker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    blockedId: text("blocked_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.blockerId, t.blockedId] }),
    // Blocks apply both ways, so lookups also come from the blocked side
    index("blocks_blocked_idx").on(t.blockedId),
  ]
);

// --- Core: Availability ---

export const availability = pgTable("availability", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  dayOfWeek: integer("day_of_week").notNull(), // 0=Sunday, 6=Saturday
  startTime: text("start_time").notNull(), // "HH:mm"
  endTime: text("end_time").notNull(), // "HH:mm"
  timezone: text("timezone").notNull().default("UTC"),
  sessionDuration: integer("session_duration").notNull().default(30), // minutes
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// --- Module: Notes ---

export const notes = pgTable("notes", {
  id: text("id").primaryKey(),
  sessionId: text("session_id")
    .notNull()
    .references(() => sessions.id, { onDelete: "cascade" }),
  content: text("content").notNull().default(""),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// --- Core: Session Feedback ---

export const sessionFeedback = pgTable("session_feedback", {
  id: text("id").primaryKey(),
  sessionId: text("session_id")
    .notNull()
    .references(() => sessions.id, { onDelete: "cascade" }),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  rating: integer("rating").notNull(), // 1-5
  comment: text("comment"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  // One rating per person per session — closes the double-submit race (ADR-0020)
  unique("session_feedback_session_user_unique").on(t.sessionId, t.userId),
]);

// --- Module: Goals ---

export const goals = pgTable("goals", {
  id: text("id").primaryKey(),
  menteeId: text("mentee_id")
    .notNull()
    .references(() => users.id),
  mentorId: text("mentor_id").references(() => users.id), // mentor who helped with this goal
  title: text("title").notNull(),
  description: text("description"),
  status: goalStatusEnum("status").notNull().default("active"),
  targetDate: timestamp("target_date"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// --- Join: Session ↔ Goals ---

export const sessionGoals = pgTable("session_goals", {
  sessionId: text("session_id")
    .notNull()
    .references(() => sessions.id, { onDelete: "cascade" }),
  goalId: text("goal_id")
    .notNull()
    .references(() => goals.id, { onDelete: "cascade" }),
}, (t) => [{ pk: { columns: [t.sessionId, t.goalId] } }]);

// --- Module: Calendar (RFC-0012) ---

// Phase 0: a private, per-user subscription feed. Only the token's SHA-256
// hash is stored; the URL is shown to the user once.
export const calendarFeeds = pgTable("calendar_feeds", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Phase 1: a connected Google Calendar (ADR-0014) — decoupled from login.
export const calendarProviderEnum = pgEnum("calendar_provider", ["google"]);

export const calendarConnections = pgTable("calendar_connections", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .unique() // v1: one connection per user
    .references(() => users.id, { onDelete: "cascade" }),
  provider: calendarProviderEnum("provider").notNull(),
  providerAccountId: text("provider_account_id").notNull(), // id_token `sub`
  email: text("email"),
  // AES-256-GCM envelopes (src/lib/calendar/token-crypto.ts), never plaintext.
  accessTokenEnc: text("access_token_enc").notNull(),
  refreshTokenEnc: text("refresh_token_enc").notNull(),
  accessTokenExpiresAt: timestamp("access_token_expires_at").notNull(),
  scope: text("scope").notNull(),
  writeTargetCalendarId: text("write_target_calendar_id").notNull().default("primary"), // no picker in v1
  status: text("status").notNull().default("active"), // active | error
  lastError: text("last_error"), // error class only — never tokens or bodies
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// One row per (session, connection) Google event we created.
export const calendarEventLinks = pgTable(
  "calendar_event_links",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    connectionId: text("connection_id")
      .notNull()
      .references(() => calendarConnections.id, { onDelete: "cascade" }),
    externalEventId: text("external_event_id").notNull(),
    etag: text("etag"),
    lastSyncedAt: timestamp("last_synced_at").notNull().defaultNow(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [unique("calendar_event_links_session_connection_unique").on(t.sessionId, t.connectionId)]
);

// Durable "reconcile this (session, connection)" queue — no operation stored;
// the drain derives it from the session's current state (RFC-0012 §5).
export const calendarOutbox = pgTable(
  "calendar_outbox",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    connectionId: text("connection_id")
      .notNull()
      .references(() => calendarConnections.id, { onDelete: "cascade" }),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at").notNull().defaultNow(),
    // Held by the drain working this row; re-queuing never touches it (ADR-0022)
    lockedUntil: timestamp("locked_until"),
    lastError: text("last_error"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    unique("calendar_outbox_session_connection_unique").on(t.sessionId, t.connectionId),
    index("calendar_outbox_next_attempt_at_idx").on(t.nextAttemptAt),
  ]
);

// --- Core: Notifications ---

export const notifications = pgTable("notifications", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  message: text("message").notNull(),
  resourceId: text("resource_id"), // session ID or other entity
  priority: text("priority").notNull().default("info"), // "action" | "info"
  read: boolean("read").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// --- Better Auth tables (managed by better-auth, defined here for Drizzle awareness) ---

export const authSessions = pgTable("auth_sessions", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const accounts = pgTable("accounts", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const verifications = pgTable("verifications", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const passkeys = pgTable("passkey", {
  id: text("id").primaryKey(),
  name: text("name"),
  publicKey: text("public_key").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  credentialID: text("credential_id").notNull(),
  counter: integer("counter").notNull(),
  deviceType: text("device_type").notNull(),
  backedUp: boolean("backed_up").notNull(),
  transports: text("transports"),
  aaguid: text("aaguid"),
  createdAt: timestamp("created_at").defaultNow(),
});
