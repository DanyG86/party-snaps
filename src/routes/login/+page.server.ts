import { fail, redirect } from '@sveltejs/kit';
import { count } from 'drizzle-orm';
import { db, schema } from '$lib/server/db';
import { checkCredentials, clientIp, finishLogin, safeNext } from '$lib/server/auth/login';
import { userHasMfa } from '$lib/server/auth/mfa';
import { limits } from '$lib/server/ratelimit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (locals.authenticated) redirect(303, safeNext(url.searchParams.get('next')));
	const [{ n }] = await db.select({ n: count() }).from(schema.users);
	if (n === 0) redirect(303, '/setup');
	return { next: safeNext(url.searchParams.get('next')) };
};

export const actions: Actions = {
	default: async (event) => {
		const ip = clientIp(event);
		const form = await event.request.formData();
		const username = String(form.get('username') ?? '').trim().slice(0, 64);
		const password = String(form.get('password') ?? '').slice(0, 256);
		const next = safeNext(String(form.get('next') ?? ''));

		if (!limits.login.hit(`ip:${ip}`) || !limits.login.hit(`user:${username.toLowerCase()}`)) {
			return fail(429, { username, error: 'Zu viele Anmeldeversuche. Bitte in 15 Minuten erneut versuchen.' });
		}
		const user = await checkCredentials(username, password, ip);
		if (!user) return fail(400, { username, error: 'Benutzername oder Passwort ist falsch.' });

		const hasMfa = await userHasMfa(user.id, user);
		// Ohne eingerichteten zweiten Faktor: Session gilt, aber das Backend erzwingt die Einrichtung.
		await finishLogin(event, user, !hasMfa);
		redirect(303, hasMfa ? `/login/2fa?next=${encodeURIComponent(next)}` : '/admin/konto?mfa=required');
	}
};
