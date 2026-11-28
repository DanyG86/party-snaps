import { fail } from '@sveltejs/kit';
import { and, asc, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { db, schema } from '$lib/server/db';
import { requireAdmin } from '$lib/server/guards';
import { createInvitation, setInviteFlash, takeInviteFlash } from '$lib/server/invite';
import { destroyAllSessions } from '$lib/server/auth/session';
import { audit } from '$lib/server/audit';
import { clientIp } from '$lib/server/auth/login';
import { isUuid, str } from '$lib/server/validation';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, cookies }) => {
	requireAdmin(locals);
	const u = schema.users;
	// Korrelierte Subqueries referenzieren die äußere Tabelle voll qualifiziert:
	// Drizzle rendert ${u.id} hier als nacktes "id", das in der Subquery auf die
	// innere Tabelle auflösen würde.
	const users = await db
		.select({
			id: u.id,
			username: u.username,
			displayName: u.displayName,
			role: u.role,
			disabled: u.disabled,
			totpEnabled: u.totpEnabled,
			lastLoginAt: u.lastLoginAt,
			passkeys: sql<number>`(select count(*)::int from ${schema.passkeys} p where p.user_id = "users"."id")`,
			parties: sql<number>`(select count(*)::int from ${schema.partyOrganizers} po where po.user_id = "users"."id")`
		})
		.from(u)
		.orderBy(asc(u.role), asc(u.displayName));

	const invitations = await db
		.select({
			id: schema.invitations.id,
			role: schema.invitations.role,
			note: schema.invitations.note,
			expiresAt: schema.invitations.expiresAt,
			partyTitle: schema.parties.title
		})
		.from(schema.invitations)
		.leftJoin(schema.parties, eq(schema.parties.id, schema.invitations.partyId))
		.where(and(isNull(schema.invitations.usedAt), gt(schema.invitations.expiresAt, new Date())))
		.orderBy(desc(schema.invitations.createdAt));

	const parties = await db.select({ id: schema.parties.id, title: schema.parties.title }).from(schema.parties).orderBy(desc(schema.parties.createdAt));

	return { users, invitations, parties, inviteUrl: takeInviteFlash(cookies) };
};

export const actions: Actions = {
	invite: async (event) => {
		const admin = requireAdmin(event.locals);
		const form = await event.request.formData();
		const role = form.get('role') === 'admin' ? 'admin' : 'organizer';
		const partyId = str(form, 'partyId', 40);
		const note = str(form, 'note', 200);
		const url = await createInvitation({ role, partyId: isUuid(partyId) ? partyId : null, note, createdBy: admin.id });
		setInviteFlash(event.cookies, url);
		await audit('invite.created', { userId: admin.id, ip: clientIp(event), details: { role } });
		return { ok: 'Einladung erstellt.' };
	},

	revokeInvite: async (event) => {
		const admin = requireAdmin(event.locals);
		const id = str(await event.request.formData(), 'id', 40);
		if (!isUuid(id)) return fail(400, { error: 'Ungültige Anfrage.' });
		await db.delete(schema.invitations).where(eq(schema.invitations.id, id));
		await audit('invite.revoked', { userId: admin.id, details: { id } });
		return { ok: 'Einladung widerrufen.' };
	},

	toggleDisabled: async (event) => {
		const admin = requireAdmin(event.locals);
		const id = str(await event.request.formData(), 'id', 40);
		if (!isUuid(id) || id === admin.id) return fail(400, { error: 'Du kannst dich nicht selbst sperren.' });
		const [u] = await db.update(schema.users).set({ disabled: sql`not ${schema.users.disabled}` }).where(eq(schema.users.id, id)).returning();
		if (u?.disabled) await destroyAllSessions(id);
		await audit('user.disabled_toggled', { userId: admin.id, details: { target: id, disabled: u?.disabled } });
		return { ok: u?.disabled ? `${u.displayName} wurde gesperrt.` : `${u?.displayName} wurde entsperrt.` };
	},

	resetMfa: async (event) => {
		const admin = requireAdmin(event.locals);
		const id = str(await event.request.formData(), 'id', 40);
		if (!isUuid(id) || id === admin.id) return fail(400, { error: 'Eigene Faktoren bitte unter „Mein Konto“ verwalten.' });
		await db.update(schema.users).set({ totpEnabled: false, totpSecretEnc: null, totpLastStep: null }).where(eq(schema.users.id, id));
		await db.delete(schema.passkeys).where(eq(schema.passkeys.userId, id));
		await destroyAllSessions(id);
		await audit('user.mfa_reset', { userId: admin.id, details: { target: id } });
		return { ok: 'Zweiter Faktor zurückgesetzt. Der Benutzer muss ihn bei der nächsten Anmeldung neu einrichten.' };
	},

	setRole: async (event) => {
		const admin = requireAdmin(event.locals);
		const form = await event.request.formData();
		const id = str(form, 'id', 40);
		const role = form.get('role') === 'admin' ? 'admin' : 'organizer';
		if (!isUuid(id) || id === admin.id) return fail(400, { error: 'Die eigene Rolle kann nicht geändert werden.' });
		await db.update(schema.users).set({ role }).where(eq(schema.users.id, id));
		await audit('user.role_changed', { userId: admin.id, details: { target: id, role } });
		return { ok: 'Rolle geändert.' };
	},

	deleteUser: async (event) => {
		const admin = requireAdmin(event.locals);
		const id = str(await event.request.formData(), 'id', 40);
		if (!isUuid(id) || id === admin.id) return fail(400, { error: 'Du kannst dich nicht selbst löschen.' });
		await db.delete(schema.users).where(eq(schema.users.id, id));
		await audit('user.deleted', { userId: admin.id, details: { target: id } });
		return { ok: 'Benutzer gelöscht. Seine Partys bleiben erhalten.' };
	}
};
