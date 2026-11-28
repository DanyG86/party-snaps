import { fail, redirect } from '@sveltejs/kit';
import { count, sql } from 'drizzle-orm';
import { timingSafeEqual } from 'node:crypto';
import { db, schema } from '$lib/server/db';
import { config } from '$lib/server/env';
import { hashPassword, passwordProblem } from '$lib/server/auth/password';
import { clientIp, finishLogin } from '$lib/server/auth/login';
import { limits } from '$lib/server/ratelimit';
import { audit } from '$lib/server/audit';
import { USERNAME_RE } from '$lib/server/validation';
import type { Actions, PageServerLoad } from './$types';

async function setupOpen() {
	const [{ n }] = await db.select({ n: count() }).from(schema.users);
	return n === 0;
}

function tokenMatches(input: string) {
	const expected = config.setupToken;
	if (expected.length < 16) return false;
	const a = Buffer.from(input);
	const b = Buffer.from(expected);
	return a.length === b.length && timingSafeEqual(a, b);
}

export const load: PageServerLoad = async () => {
	if (!(await setupOpen())) redirect(303, '/login');
	return { tokenConfigured: config.setupToken.length >= 16 };
};

export const actions: Actions = {
	default: async (event) => {
		const ip = clientIp(event);
		if (!limits.login.hit(`setup:${ip}`)) return fail(429, { username: '', displayName: '', error: 'Zu viele Versuche. Bitte später erneut versuchen.' });
		if (!(await setupOpen())) redirect(303, '/login');

		const form = await event.request.formData();
		const token = String(form.get('setupToken') ?? '');
		const username = String(form.get('username') ?? '').trim();
		const displayName = String(form.get('displayName') ?? '').trim();
		const password = String(form.get('password') ?? '');
		const password2 = String(form.get('password2') ?? '');
		const values = { username, displayName };

		if (!tokenMatches(token)) {
			await audit('setup.bad_token', { ip });
			return fail(403, { ...values, error: 'Setup-Token ist falsch oder in der .env nicht gesetzt.' });
		}
		if (!USERNAME_RE.test(username)) return fail(400, { ...values, error: 'Benutzername: 3–32 Zeichen, Buchstaben, Ziffern, Punkt, Bindestrich, Unterstrich.' });
		if (displayName.length < 2 || displayName.length > 60) return fail(400, { ...values, error: 'Bitte einen Anzeigenamen (2–60 Zeichen) angeben.' });
		const pwErr = passwordProblem(password, username);
		if (pwErr) return fail(400, { ...values, error: pwErr });
		if (password !== password2) return fail(400, { ...values, error: 'Die Passwörter stimmen nicht überein.' });

		// Race-sicher: nur einfügen, wenn noch kein Benutzer existiert (Transaktion + Lock).
		const user = await db.transaction(async (tx) => {
			await tx.execute(sql`lock table users in exclusive mode`);
			const [{ n }] = await tx.select({ n: count() }).from(schema.users);
			if (n > 0) return null;
			const [u] = await tx
				.insert(schema.users)
				.values({ username, displayName, role: 'admin', passwordHash: await hashPassword(password) })
				.returning();
			return u;
		});
		if (!user) redirect(303, '/login');

		await audit('setup.admin_created', { userId: user.id, ip });
		await finishLogin(event, user, true);
		redirect(303, '/admin/konto?mfa=required');
	}
};
