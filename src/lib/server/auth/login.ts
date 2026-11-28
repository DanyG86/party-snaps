import type { RequestEvent } from '@sveltejs/kit';
import { eq, sql } from 'drizzle-orm';
import { db, schema } from '../db';
import type { User } from '../db/schema';
import { audit } from '../audit';
import { createSession } from './session';
import { burnPasswordTime, verifyPassword } from './password';

const MAX_FAILED = 8;
const LOCK_MS = 15 * 60_000;

export function clientIp(event: Pick<RequestEvent, 'getClientAddress'>) {
	try {
		return event.getClientAddress();
	} catch {
		return 'unknown';
	}
}

/** Prüft Benutzername + Passwort inkl. Konto-Sperre nach Fehlversuchen. */
export async function checkCredentials(username: string, password: string, ip: string): Promise<User | null> {
	const [user] = await db
		.select()
		.from(schema.users)
		.where(sql`lower(${schema.users.username}) = ${username.toLowerCase()}`)
		.limit(1);
	if (!user || user.disabled || (user.lockedUntil && user.lockedUntil.getTime() > Date.now())) {
		// Gleiche Antwortzeit wie bei falschem Passwort, damit nichts über das Konto verraten wird.
		await burnPasswordTime(password);
		return null;
	}
	if (!(await verifyPassword(user.passwordHash, password))) {
		const failed = user.failedLogins + 1;
		const lock = failed >= MAX_FAILED;
		await db
			.update(schema.users)
			.set({ failedLogins: lock ? 0 : failed, lockedUntil: lock ? new Date(Date.now() + LOCK_MS) : null })
			.where(eq(schema.users.id, user.id));
		await audit(lock ? 'login.locked' : 'login.failed', { userId: user.id, ip });
		return null;
	}
	return user;
}

export async function finishLogin(event: RequestEvent, user: User, mfaVerified: boolean) {
	const ip = clientIp(event);
	if (mfaVerified) {
		await db.update(schema.users).set({ failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() }).where(eq(schema.users.id, user.id));
	}
	await createSession(event.cookies, user, { mfaVerified, userAgent: event.request.headers.get('user-agent'), ip });
	if (mfaVerified) await audit('login.success', { userId: user.id, ip });
}

/** Nur relative, interne Weiterleitungsziele erlauben (Open-Redirect-Schutz). */
export function safeNext(next: string | null | undefined) {
	if (!next || !next.startsWith('/admin') || next.startsWith('//') || next.includes('\\')) return '/admin';
	return next;
}
