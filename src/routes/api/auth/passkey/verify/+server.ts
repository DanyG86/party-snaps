import { error, json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db, schema } from '$lib/server/db';
import { verifyAuthentication } from '$lib/server/auth/webauthn';
import { clientIp, finishLogin, safeNext } from '$lib/server/auth/login';
import { destroySession } from '$lib/server/auth/session';
import { audit } from '$lib/server/audit';

export async function POST(event) {
	const ip = clientIp(event);
	const body = await event.request.json().catch(() => null);
	if (!body || typeof body.id !== 'string') error(400, 'Ungültige Anfrage');

	const userId = await verifyAuthentication(event.cookies, body);
	if (!userId) {
		await audit('login.passkey_failed', { ip });
		error(400, 'Passkey konnte nicht verifiziert werden.');
	}
	const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
	if (!user || user.disabled) error(400, 'Passkey konnte nicht verifiziert werden.');

	// Ein evtl. halb angemeldeter Zustand (Passwort ok, 2FA offen) wird ersetzt.
	if (event.locals.session) await destroySession(event.cookies);
	await finishLogin(event, user, true);
	await audit('login.passkey', { userId: user.id, ip });
	return json({ redirect: safeNext(event.url.searchParams.get('next')) });
}
