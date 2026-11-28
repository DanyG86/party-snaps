import { fail, redirect } from '@sveltejs/kit';
import { and, asc, count, eq, sql } from 'drizzle-orm';
import { db, schema } from '$lib/server/db';
import { requireAdmin, requireManagedParty } from '$lib/server/guards';
import { guestQr, guestUrl, newGuestToken, partyUrl } from '$lib/server/party';
import { createInvitation, setInviteFlash, takeInviteFlash } from '$lib/server/invite';
import { removePartyDir } from '$lib/server/media/storage';
import { audit } from '$lib/server/audit';
import { clientIp } from '$lib/server/auth/login';
import { isUuid, str } from '$lib/server/validation';
import { designs, isDesignId } from '$lib/designs';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, cookies }) => {
	const { user, party } = await requireManagedParty(locals, params.id);

	// Unabhängige Abfragen parallel.
	const [organizers, allUsers, [stats], [{ guests }], qrSvg] = await Promise.all([
		db
			.select({ id: schema.users.id, displayName: schema.users.displayName, username: schema.users.username })
			.from(schema.partyOrganizers)
			.innerJoin(schema.users, eq(schema.users.id, schema.partyOrganizers.userId))
			.where(eq(schema.partyOrganizers.partyId, party.id))
			.orderBy(asc(schema.users.displayName)),
		user.role === 'admin'
			? db
					.select({ id: schema.users.id, displayName: schema.users.displayName, username: schema.users.username })
					.from(schema.users)
					.where(eq(schema.users.disabled, false))
					.orderBy(asc(schema.users.displayName))
			: Promise.resolve([]),
		db
			.select({
				media: sql<number>`count(*)::int`,
				bytes: sql<number>`coalesce(sum(${schema.media.sizeBytes}), 0)::bigint`
			})
			.from(schema.media)
			.where(eq(schema.media.partyId, party.id)),
		db.select({ guests: count() }).from(schema.guests).where(eq(schema.guests.partyId, party.id)),
		guestQr(party, 'svg')
	]);

	return {
		party: {
			id: party.id,
			slug: party.slug,
			title: party.title,
			subtitle: party.subtitle,
			eventDate: party.eventDate,
			designId: party.designId,
			accessUntil: party.accessUntil ? party.accessUntil.toISOString() : null,
			uploadsOpen: party.uploadsOpen,
			maxImageMb: party.maxImageMb,
			maxVideoMb: party.maxVideoMb
		},
		qrSvg,
		guestUrl: guestUrl(party),
		partyUrl: partyUrl(party),
		designs,
		organizers,
		candidates: allUsers.filter((u) => !organizers.some((o) => o.id === u.id)),
		stats: { media: stats.media, bytes: Number(stats.bytes), guests },
		inviteUrl: takeInviteFlash(cookies)
	};
};

/** "YYYY-MM-DD" → Ende des Tages in Serverzeit (TZ=Europe/Berlin im Container). */
function endOfDay(dateStr: string): Date | null {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
	const d = new Date(`${dateStr}T23:59:59`);
	return Number.isNaN(d.getTime()) ? null : d;
}

export const actions: Actions = {
	settings: async (event) => {
		const { user, party } = await requireManagedParty(event.locals, event.params.id);
		const form = await event.request.formData();
		const title = str(form, 'title', 120);
		const subtitle = str(form, 'subtitle', 200) || null;
		const eventDate = str(form, 'eventDate', 10) || null;
		const designId = str(form, 'designId', 60);
		if (title.length < 2) return fail(400, { section: 'settings', error: 'Bitte eine Überschrift angeben.' });
		if (eventDate && !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) return fail(400, { section: 'settings', error: 'Ungültiges Datum.' });
		if (!isDesignId(designId)) return fail(400, { section: 'settings', error: 'Unbekanntes Design.' });
		await db.update(schema.parties).set({ title, subtitle, eventDate, designId, updatedAt: new Date() }).where(eq(schema.parties.id, party.id));
		await audit('party.updated', { userId: user.id, ip: clientIp(event), details: { partyId: party.id } });
		return { section: 'settings', ok: 'Gespeichert.' };
	},

	access: async (event) => {
		const { user, party } = await requireManagedParty(event.locals, event.params.id);
		const form = await event.request.formData();
		const until = str(form, 'accessUntil', 10);
		const accessUntil = until ? endOfDay(until) : null;
		if (until && !accessUntil) return fail(400, { section: 'access', error: 'Ungültiges Datum.' });
		const uploadsOpen = form.get('uploadsOpen') === 'on';
		await db.update(schema.parties).set({ accessUntil, uploadsOpen, updatedAt: new Date() }).where(eq(schema.parties.id, party.id));
		await audit('party.access', { userId: user.id, ip: clientIp(event), details: { partyId: party.id, accessUntil, uploadsOpen } });
		return { section: 'access', ok: 'Zugang gespeichert.' };
	},

	rotateKey: async (event) => {
		const { user, party } = await requireManagedParty(event.locals, event.params.id);
		await db.update(schema.parties).set({ ...newGuestToken(), updatedAt: new Date() }).where(eq(schema.parties.id, party.id));
		await audit('party.key_rotated', { userId: user.id, ip: clientIp(event), details: { partyId: party.id } });
		return { section: 'access', ok: 'Neuer QR-Code erzeugt. Der alte Code funktioniert nicht mehr.' };
	},

	endGuestSessions: async (event) => {
		const { user, party } = await requireManagedParty(event.locals, event.params.id);
		await db
			.update(schema.parties)
			.set({ guestGeneration: sql`${schema.parties.guestGeneration} + 1`, updatedAt: new Date() })
			.where(eq(schema.parties.id, party.id));
		await audit('party.guests_logged_out', { userId: user.id, ip: clientIp(event), details: { partyId: party.id } });
		return { section: 'access', ok: 'Alle Gäste wurden abgemeldet. Sie müssen den QR-Code erneut scannen.' };
	},

	limits: async (event) => {
		const admin = requireAdmin(event.locals);
		const { party } = await requireManagedParty(event.locals, event.params.id);
		const form = await event.request.formData();
		const maxImageMb = Number(form.get('maxImageMb'));
		const maxVideoMb = Number(form.get('maxVideoMb'));
		const ok = (n: number, max: number) => Number.isInteger(n) && n >= 1 && n <= max;
		if (!ok(maxImageMb, 500) || !ok(maxVideoMb, 4096)) return fail(400, { section: 'limits', error: 'Ungültige Limits.' });
		await db.update(schema.parties).set({ maxImageMb, maxVideoMb, updatedAt: new Date() }).where(eq(schema.parties.id, party.id));
		await audit('party.limits', { userId: admin.id, ip: clientIp(event), details: { partyId: party.id, maxImageMb, maxVideoMb } });
		return { section: 'limits', ok: 'Limits gespeichert.' };
	},

	addOrganizer: async (event) => {
		const admin = requireAdmin(event.locals);
		const { party } = await requireManagedParty(event.locals, event.params.id);
		const userId = str(await event.request.formData(), 'userId', 40);
		if (!isUuid(userId)) return fail(400, { section: 'org', error: 'Bitte einen Benutzer wählen.' });
		await db.insert(schema.partyOrganizers).values({ partyId: party.id, userId }).onConflictDoNothing();
		await audit('party.organizer_added', { userId: admin.id, details: { partyId: party.id, organizer: userId } });
		return { section: 'org', ok: 'Organisator hinzugefügt.' };
	},

	removeOrganizer: async (event) => {
		const admin = requireAdmin(event.locals);
		const { party } = await requireManagedParty(event.locals, event.params.id);
		const userId = str(await event.request.formData(), 'userId', 40);
		if (!isUuid(userId)) return fail(400, { section: 'org', error: 'Ungültige Anfrage.' });
		await db.delete(schema.partyOrganizers).where(and(eq(schema.partyOrganizers.partyId, party.id), eq(schema.partyOrganizers.userId, userId)));
		await audit('party.organizer_removed', { userId: admin.id, details: { partyId: party.id, organizer: userId } });
		return { section: 'org', ok: 'Organisator entfernt.' };
	},

	inviteOrganizer: async (event) => {
		const admin = requireAdmin(event.locals);
		const { party } = await requireManagedParty(event.locals, event.params.id);
		const note = str(await event.request.formData(), 'note', 200);
		const url = await createInvitation({ role: 'organizer', partyId: party.id, note, createdBy: admin.id });
		setInviteFlash(event.cookies, url);
		await audit('invite.created', { userId: admin.id, details: { partyId: party.id } });
		return { section: 'org', ok: 'Einladung erstellt.' };
	},

	deleteParty: async (event) => {
		const admin = requireAdmin(event.locals);
		const { party } = await requireManagedParty(event.locals, event.params.id);
		const confirm = str(await event.request.formData(), 'confirm', 40);
		if (confirm !== party.slug) return fail(400, { section: 'danger', error: 'Zur Bestätigung bitte den Pfad exakt eingeben.' });
		await db.delete(schema.parties).where(eq(schema.parties.id, party.id));
		await removePartyDir(party.slug);
		await audit('party.deleted', { userId: admin.id, ip: clientIp(event), details: { partyId: party.id, slug: party.slug } });
		redirect(303, '/admin');
	}
};
