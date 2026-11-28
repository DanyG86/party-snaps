import { sql } from 'drizzle-orm';
import {
	bigint,
	boolean,
	customType,
	date,
	index,
	integer,
	jsonb,
	pgEnum,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uniqueIndex,
	uuid
} from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Uint8Array; driverData: Buffer }>({
	dataType: () => 'bytea',
	toDriver: (v) => Buffer.from(v),
	fromDriver: (v) => new Uint8Array(v)
});

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const roleEnum = pgEnum('user_role', ['admin', 'organizer']);
export const mediaKindEnum = pgEnum('media_kind', ['image', 'video']);

/** Backend-Benutzer (Admins und Organisatoren). Gäste haben keine Accounts. */
export const users = pgTable(
	'users',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		username: text('username').notNull(),
		displayName: text('display_name').notNull(),
		email: text('email'),
		role: roleEnum('role').notNull().default('organizer'),
		passwordHash: text('password_hash').notNull(),
		/** AES-256-GCM-verschlüsseltes TOTP-Secret (siehe crypto.ts). */
		totpSecretEnc: text('totp_secret_enc'),
		totpEnabled: boolean('totp_enabled').notNull().default(false),
		/** Letzter verwendeter TOTP-Zeitschritt, verhindert Replay desselben Codes. */
		totpLastStep: bigint('totp_last_step', { mode: 'number' }),
		disabled: boolean('disabled').notNull().default(false),
		failedLogins: integer('failed_logins').notNull().default(0),
		lockedUntil: ts('locked_until'),
		createdAt: ts('created_at').notNull().defaultNow(),
		lastLoginAt: ts('last_login_at')
	},
	(t) => [uniqueIndex('users_username_lower_idx').on(sql`lower(${t.username})`)]
);

/** WebAuthn-Passkeys. */
export const passkeys = pgTable(
	'passkeys',
	{
		id: text('id').primaryKey(), // credential ID (base64url)
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		publicKey: bytea('public_key').notNull(),
		counter: bigint('counter', { mode: 'number' }).notNull().default(0),
		transports: text('transports').array(),
		deviceType: text('device_type'),
		backedUp: boolean('backed_up').notNull().default(false),
		name: text('name').notNull(),
		createdAt: ts('created_at').notNull().defaultNow(),
		lastUsedAt: ts('last_used_at')
	},
	(t) => [index('passkeys_user_idx').on(t.userId)]
);

/**
 * Backend-Sitzungen. Gespeichert wird nur der SHA-256-Hash des Cookie-Tokens.
 * mfaVerified=false bedeutet: Passwort korrekt, zweiter Faktor fehlt noch.
 */
export const sessions = pgTable(
	'sessions',
	{
		idHash: text('id_hash').primaryKey(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		mfaVerified: boolean('mfa_verified').notNull().default(false),
		createdAt: ts('created_at').notNull().defaultNow(),
		expiresAt: ts('expires_at').notNull(),
		userAgent: text('user_agent'),
		ip: text('ip')
	},
	(t) => [index('sessions_user_idx').on(t.userId), index('sessions_expires_idx').on(t.expiresAt)]
);

/** Einladungen für neue Admins/Organisatoren (Einmal-Link). */
export const invitations = pgTable('invitations', {
	id: uuid('id').primaryKey().defaultRandom(),
	tokenHash: text('token_hash').notNull().unique(),
	role: roleEnum('role').notNull().default('organizer'),
	note: text('note'),
	/** Optional: Party, auf die der neue Organisator direkt Zugriff erhält. */
	partyId: uuid('party_id').references(() => parties.id, { onDelete: 'set null' }),
	createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
	createdAt: ts('created_at').notNull().defaultNow(),
	expiresAt: ts('expires_at').notNull(),
	usedAt: ts('used_at'),
	usedBy: uuid('used_by').references(() => users.id, { onDelete: 'set null' })
});

export const parties = pgTable(
	'parties',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		/** Generischer, öffentlicher URL-Pfad (z.B. "party-k7m2x9"), auch Name des Medienordners. Unveränderlich. */
		slug: text('slug').notNull().unique(),
		title: text('title').notNull(),
		subtitle: text('subtitle'),
		eventDate: date('event_date', { mode: 'string' }),
		designId: text('design_id').notNull().default('neutral-hell'),
		/** SHA-256 des Gast-Zugangstokens (Lookup). */
		guestTokenHash: text('guest_token_hash').notNull().unique(),
		/** Verschlüsselter Klartext-Token, damit der QR-Code erneut angezeigt werden kann. */
		guestTokenEnc: text('guest_token_enc').notNull(),
		/** Wird erhöht, wenn alle Gast-Sitzungen beendet werden sollen. */
		guestGeneration: integer('guest_generation').notNull().default(1),
		accessUntil: ts('access_until'),
		uploadsOpen: boolean('uploads_open').notNull().default(true),
		maxImageMb: integer('max_image_mb').notNull().default(50),
		maxVideoMb: integer('max_video_mb').notNull().default(300),
		createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
		createdAt: ts('created_at').notNull().defaultNow(),
		updatedAt: ts('updated_at').notNull().defaultNow()
	},
	(t) => [index('parties_created_idx').on(t.createdAt)]
);

export const partyOrganizers = pgTable(
	'party_organizers',
	{
		partyId: uuid('party_id')
			.notNull()
			.references(() => parties.id, { onDelete: 'cascade' }),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		addedAt: ts('added_at').notNull().defaultNow()
	},
	(t) => [primaryKey({ columns: [t.partyId, t.userId] }), index('po_user_idx').on(t.userId)]
);

/** Gäste: anonym, nur ein Name und ein Cookie-Token (gehasht). */
export const guests = pgTable(
	'guests',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		partyId: uuid('party_id')
			.notNull()
			.references(() => parties.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		tokenHash: text('token_hash').notNull().unique(),
		generation: integer('generation').notNull(),
		blocked: boolean('blocked').notNull().default(false),
		createdAt: ts('created_at').notNull().defaultNow(),
		lastSeenAt: ts('last_seen_at').notNull().defaultNow()
	},
	(t) => [index('guests_party_idx').on(t.partyId)]
);

export const media = pgTable(
	'media',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		partyId: uuid('party_id')
			.notNull()
			.references(() => parties.id, { onDelete: 'cascade' }),
		guestId: uuid('guest_id').references(() => guests.id, { onDelete: 'set null' }),
		/** Name zum Upload-Zeitpunkt (bleibt erhalten, auch wenn der Gast gelöscht wird). */
		guestName: text('guest_name').notNull(),
		kind: mediaKindEnum('kind').notNull(),
		mime: text('mime').notNull(),
		/** Relativer Pfad im Medien-Volume (Original, Metadaten entfernt). */
		originalKey: text('original_key').notNull(),
		displayKey: text('display_key'),
		displayMime: text('display_mime'),
		/**
		 * Videos: MIME-Typ inkl. Codec des Originals (z.B. video/mp4; codecs="hvc1…"),
		 * gesetzt, wenn es zusätzlich eine H.264-Version (displayKey) gibt.
		 */
		originalType: text('original_type'),
		thumbKey: text('thumb_key'),
		sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
		width: integer('width'),
		height: integer('height'),
		durationSec: integer('duration_sec'),
		likeCount: integer('like_count').notNull().default(0),
		createdAt: ts('created_at').notNull().defaultNow()
	},
	(t) => [
		index('media_party_created_idx').on(t.partyId, t.createdAt),
		index('media_guest_idx').on(t.guestId)
	]
);

export const likes = pgTable(
	'likes',
	{
		mediaId: uuid('media_id')
			.notNull()
			.references(() => media.id, { onDelete: 'cascade' }),
		guestId: uuid('guest_id')
			.notNull()
			.references(() => guests.id, { onDelete: 'cascade' }),
		createdAt: ts('created_at').notNull().defaultNow()
	},
	(t) => [primaryKey({ columns: [t.mediaId, t.guestId] })]
);

/** Sicherheitsrelevante Ereignisse im Backend. */
export const auditLog = pgTable(
	'audit_log',
	{
		id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
		userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
		action: text('action').notNull(),
		details: jsonb('details'),
		ip: text('ip'),
		createdAt: ts('created_at').notNull().defaultNow()
	},
	(t) => [index('audit_created_idx').on(t.createdAt)]
);

export type User = typeof users.$inferSelect;
export type Party = typeof parties.$inferSelect;
export type Guest = typeof guests.$inferSelect;
export type Media = typeof media.$inferSelect;
