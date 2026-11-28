import { json } from '@sveltejs/kit';
import { registrationOptions } from '$lib/server/auth/webauthn';
import { requireUser } from '$lib/server/guards';

export async function POST({ locals, cookies }) {
	return json(await registrationOptions(cookies, requireUser(locals)));
}
