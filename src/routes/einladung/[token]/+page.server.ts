import { error, fail, redirect } from '@sveltejs/kit';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { db, schema } from '$lib/server/db';
import { findOpenInvitation } from '$lib/server/invite';
import { hashPassword, passwordProblem } from '$lib/server/auth/password';
import { clientIp, finishLogin } from '$lib/server/auth/login';
import { limits } from '$lib/server/ratelimit';
import { audit } from '$lib/server/audit';
import { USERNAME_RE, str } from '$lib/server/validation';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	if (!limits.invite.hit(`inv:${clientIp(event)}`)) error(429, 'Zu viele Versuche.');
	const inv = await findOpenInvitation(event.params.token);
	if (!inv) error(404, 'Diese Einladung ist ungültig, abgelaufen oder wurde bereits verwendet.');
	return { role: inv.role, note: inv.note };
};

export const actions: Actions = {
	default: async (event) => {
		const ip = clientIp(event);
		if (!limits.invite.hit(`inv:${ip}`)) return fail(429, { username: '', displayName: '', error: 'Zu viele Versuche.' });
		const inv = await findOpenInvitation(event.params.token);
		if (!inv) error(404, 'Diese Einladung ist ungültig, abgelaufen oder wurde bereits verwendet.');

		const form = await event.request.formData();
		const username = str(form, 'username', 40);
		const displayName = str(form, 'displayName', 60);
		const password = String(form.get('password') ?? '');
		const password2 = String(form.get('password2') ?? '');
		const values = { username, displayName };

		if (!USERNAME_RE.test(username)) return fail(400, { ...values, error: 'Benutzername: 3–32 Zeichen, Buchstaben, Ziffern, Punkt, Bindestrich, Unterstrich.' });
		if (displayName.length < 2) return fail(400, { ...values, error: 'Bitte einen Anzeigenamen angeben.' });
		const pw = passwordProblem(password, username);
		if (pw) return fail(400, { ...values, error: pw });
		if (password !== password2) return fail(400, { ...values, error: 'Die Passwörter stimmen nicht überein.' });

		const [taken] = await db.select({ id: schema.users.id }).from(schema.users).where(sql`lower(${schema.users.username}) = ${username.toLowerCase()}`).limit(1);
		if (taken) return fail(400, { ...values, error: 'Dieser Benutzername ist bereits vergeben.' });

		const passwordHash = await hashPassword(password);
		const user = await db.transaction(async (tx) => {
			// Einladung atomar als benutzt markieren (verhindert doppelte Einlösung).
			const [claimed] = await tx
				.update(schema.invitations)
				.set({ usedAt: new Date() })
				.where(and(eq(schema.invitations.id, inv.id), isNull(schema.invitations.usedAt), gt(schema.invitations.expiresAt, new Date())))
				.returning();
			if (!claimed) return null;
			const [u] = await tx.insert(schema.users).values({ username, displayName, role: claimed.role, passwordHash }).returning();
			await tx.update(schema.invitations).set({ usedBy: u.id }).where(eq(schema.invitations.id, inv.id));
			if (claimed.partyId) await tx.insert(schema.partyOrganizers).values({ partyId: claimed.partyId, userId: u.id }).onConflictDoNothing();
			return u;
		});
		if (!user) error(404, 'Diese Einladung wurde bereits verwendet.');

		await audit('invite.accepted', { userId: user.id, ip, details: { invitation: inv.id } });
		await finishLogin(event, user, true);
		redirect(303, '/admin/konto?mfa=required');
	}
};
