import type { Cookies } from '@sveltejs/kit';
import { and, eq, gt, lt } from 'drizzle-orm';
import { db, schema } from '../db';
import { randomToken, sha256 } from '../crypto';
import type { User } from '../db/schema';

export const SESSION_COOKIE = 'ps_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 Stunden
const PENDING_TTL_MS = 10 * 60 * 1000; // 10 Minuten für den 2. Faktor

export type SessionInfo = { idHash: string; mfaVerified: boolean; expiresAt: Date };

export async function createSession(
	cookies: Cookies,
	user: Pick<User, 'id'>,
	opts: { mfaVerified: boolean; userAgent?: string | null; ip?: string }
) {
	const token = randomToken(32);
	const ttl = opts.mfaVerified ? SESSION_TTL_MS : PENDING_TTL_MS;
	const expiresAt = new Date(Date.now() + ttl);
	await db.insert(schema.sessions).values({
		idHash: sha256(token),
		userId: user.id,
		mfaVerified: opts.mfaVerified,
		expiresAt,
		userAgent: opts.userAgent?.slice(0, 300) ?? null,
		ip: opts.ip
	});
	cookies.set(SESSION_COOKIE, token, { path: '/', httpOnly: true, sameSite: 'lax', expires: expiresAt });
}

/** Nach erfolgreichem 2. Faktor: Session-ID rotieren (Schutz vor Session Fixation). */
export async function upgradeSession(cookies: Cookies, current: SessionInfo, userId: string, meta: { userAgent?: string | null; ip?: string }) {
	await db.delete(schema.sessions).where(eq(schema.sessions.idHash, current.idHash));
	await createSession(cookies, { id: userId }, { mfaVerified: true, ...meta });
}

export async function loadSession(cookies: Cookies): Promise<{ user: User; session: SessionInfo } | null> {
	const token = cookies.get(SESSION_COOKIE);
	if (!token || token.length > 100) return null;
	const rows = await db
		.select({ user: schema.users, session: schema.sessions })
		.from(schema.sessions)
		.innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
		.where(and(eq(schema.sessions.idHash, sha256(token)), gt(schema.sessions.expiresAt, new Date())))
		.limit(1);
	const row = rows[0];
	if (!row || row.user.disabled) {
		cookies.delete(SESSION_COOKIE, { path: '/' });
		return null;
	}
	return {
		user: row.user,
		session: { idHash: row.session.idHash, mfaVerified: row.session.mfaVerified, expiresAt: row.session.expiresAt }
	};
}

export async function destroySession(cookies: Cookies) {
	const token = cookies.get(SESSION_COOKIE);
	if (token) await db.delete(schema.sessions).where(eq(schema.sessions.idHash, sha256(token)));
	cookies.delete(SESSION_COOKIE, { path: '/' });
}

export async function destroyAllSessions(userId: string, exceptIdHash?: string) {
	const rows = await db.select({ idHash: schema.sessions.idHash }).from(schema.sessions).where(eq(schema.sessions.userId, userId));
	for (const r of rows) {
		if (r.idHash !== exceptIdHash) await db.delete(schema.sessions).where(eq(schema.sessions.idHash, r.idHash));
	}
}

export async function purgeExpiredSessions() {
	await db.delete(schema.sessions).where(lt(schema.sessions.expiresAt, new Date()));
}
