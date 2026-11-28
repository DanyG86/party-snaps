import { fail, redirect } from '@sveltejs/kit';
import { clientIp, safeNext } from '$lib/server/auth/login';
import { passkeyCount } from '$lib/server/auth/mfa';
import { upgradeSession } from '$lib/server/auth/session';
import { verifyUserTotp } from '$lib/server/auth/totp';
import { limits } from '$lib/server/ratelimit';
import { audit } from '$lib/server/audit';
import { db, schema } from '$lib/server/db';
import { eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.user) redirect(303, '/login');
	if (locals.authenticated) redirect(303, safeNext(url.searchParams.get('next')));
	return {
		next: safeNext(url.searchParams.get('next')),
		hasTotp: locals.user.totpEnabled,
		hasPasskey: (await passkeyCount(locals.user.id)) > 0
	};
};

export const actions: Actions = {
	default: async (event) => {
		const { locals } = event;
		if (!locals.user || !locals.session) redirect(303, '/login');
		const ip = clientIp(event);
		if (!limits.mfa.hit(`mfa:${locals.user.id}`)) return fail(429, { error: 'Zu viele Versuche. Bitte später erneut anmelden.' });

		const form = await event.request.formData();
		const code = String(form.get('code') ?? '').slice(0, 12);
		if (!(await verifyUserTotp(locals.user, code))) {
			await audit('mfa.failed', { userId: locals.user.id, ip });
			return fail(400, { error: 'Der Code ist ungültig.' });
		}
		await upgradeSession(event.cookies, locals.session, locals.user.id, { userAgent: event.request.headers.get('user-agent'), ip });
		await db.update(schema.users).set({ failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() }).where(eq(schema.users.id, locals.user.id));
		await audit('login.success', { userId: locals.user.id, ip, details: { method: 'password+totp' } });
		redirect(303, safeNext(String(form.get('next') ?? '')));
	}
};
