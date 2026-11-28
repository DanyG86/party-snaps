import { error, json } from '@sveltejs/kit';
import { verifyRegistration } from '$lib/server/auth/webauthn';
import { clientIp } from '$lib/server/auth/login';
import { audit } from '$lib/server/audit';
import { requireUser } from '$lib/server/guards';

export async function POST(event) {
	const { locals } = event;
	const user = requireUser(locals);
	const body = await event.request.json().catch(() => null);
	if (!body?.response) error(400, 'Ungültige Anfrage');
	const name = typeof body.name === 'string' ? body.name.trim() : '';
	const result = await verifyRegistration(event.cookies, user, body.response, name);
	if (!result.ok) error(400, result.error);
	await audit('passkey.added', { userId: user.id, ip: clientIp(event) });
	return json({ ok: true });
}
