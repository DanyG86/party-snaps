import { fail } from '@sveltejs/kit';
import { asc, eq, sql } from 'drizzle-orm';
import { db, schema } from '$lib/server/db';
import { requireManagedParty } from '$lib/server/guards';
import { deleteMedia, listMedia, removeFiles } from '$lib/server/gallery';
import { audit } from '$lib/server/audit';
import { isUuid } from '$lib/server/validation';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const { party } = await requireManagedParty(locals, params.id);
	const guestId = url.searchParams.get('gast');
	const before = url.searchParams.get('vor') ?? undefined;

	const guests = await db
		.select({
			id: schema.guests.id,
			name: schema.guests.name,
			blocked: schema.guests.blocked,
			createdAt: schema.guests.createdAt,
			uploads: sql<number>`(select count(*)::int from ${schema.media} m where m.guest_id = ${schema.guests.id})`
		})
		.from(schema.guests)
		.where(eq(schema.guests.partyId, party.id))
		.orderBy(asc(schema.guests.name));

	const gallery = await listMedia(party.id, { guestId: guestId && isUuid(guestId) ? guestId : undefined, before });
	return { party: { id: party.id, slug: party.slug, title: party.title }, guests, gallery, filterGuest: guestId };
};

export const actions: Actions = {
	deleteMedia: async (event) => {
		const { user, party } = await requireManagedParty(event.locals, event.params.id);
		const ids = (await event.request.formData()).getAll('id').map(String).filter(isUuid);
		const n = await deleteMedia(party.id, ids);
		await audit('media.deleted', { userId: user.id, details: { partyId: party.id, count: n } });
		return { ok: `${n} Datei(en) gelöscht.` };
	},

	toggleBlock: async (event) => {
		const { user, party } = await requireManagedParty(event.locals, event.params.id);
		const id = String((await event.request.formData()).get('guestId') ?? '');
		if (!isUuid(id)) return fail(400, { error: 'Ungültige Anfrage.' });
		const [g] = await db
			.update(schema.guests)
			.set({ blocked: sql`not ${schema.guests.blocked}` })
			.where(sql`${schema.guests.id} = ${id} and ${schema.guests.partyId} = ${party.id}`)
			.returning();
		await audit('guest.block_toggled', { userId: user.id, details: { partyId: party.id, guestId: id, blocked: g?.blocked } });
		return { ok: g?.blocked ? `${g.name} wurde gesperrt.` : `${g?.name} wurde entsperrt.` };
	},

	deleteGuestMedia: async (event) => {
		const { user, party } = await requireManagedParty(event.locals, event.params.id);
		const id = String((await event.request.formData()).get('guestId') ?? '');
		if (!isUuid(id)) return fail(400, { error: 'Ungültige Anfrage.' });
		const rows = await db.delete(schema.media).where(sql`${schema.media.guestId} = ${id} and ${schema.media.partyId} = ${party.id}`).returning();
		await removeFiles(rows);
		await audit('media.deleted_by_guest', { userId: user.id, details: { partyId: party.id, guestId: id, count: rows.length } });
		return { ok: `${rows.length} Datei(en) gelöscht.` };
	}
};
