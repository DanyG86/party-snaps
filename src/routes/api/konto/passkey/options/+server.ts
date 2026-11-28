import { error, json } from '@sveltejs/kit';
import { registrationOptions } from '$lib/server/auth/webauthn';

export async function POST({ locals, cookies }) {
	if (!locals.user || !locals.authenticated) error(401, 'Nicht angemeldet');
	return json(await registrationOptions(cookies, locals.user));
}
