import { error, json } from '@sveltejs/kit';
import { authenticationOptions } from '$lib/server/auth/webauthn';
import { clientIp } from '$lib/server/auth/login';
import { limits } from '$lib/server/ratelimit';

export async function POST(event) {
	if (!limits.login.hit(`pk:${clientIp(event)}`)) error(429, 'Zu viele Versuche.');
	return json(await authenticationOptions(event.cookies));
}
