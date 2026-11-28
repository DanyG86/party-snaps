import { error, json } from '@sveltejs/kit';
import { verifyRegistration } from '$lib/server/auth/webauthn';
import { clientIp } from '$lib/server/auth/login';
import { audit } from '$lib/server/audit';

export async function POST(event) {
	const { locals } = event;
	if (!locals.user || !locals.authenticated) error(401, 'Nicht angemeldet');
	const body = await event.request.json().catch(() => null);
	if (!body?.response) error(400, 'Ungültige Anfrage');
	const name = typeof body.name === 'string' ? body.name.trim() : '';
	const result = await verifyRegistration(event.cookies, locals.user, body.response, name);
	if (!result.ok) error(400, result.error);
	await audit('passkey.added', { userId: locals.user.id, ip: clientIp(event) });
	return json({ ok: true });
}
