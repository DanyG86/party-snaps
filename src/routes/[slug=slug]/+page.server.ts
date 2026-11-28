import { error, fail, redirect } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { timingSafeEqual } from 'node:crypto';
import { db, schema } from '$lib/server/db';
import { sha256 } from '$lib/server/crypto';
import { cleanGuestName, createGuest, forgetGuest, hasJoinTicket, issueJoinTicket, loadGuest, GUEST_NAME_MAX } from '$lib/server/guest';
import { canManageParty, isGuestAccessOpen, partyBySlug } from '$lib/server/party';
import { requireGuest, resolveViewer } from '$lib/server/guest-context';
import { deleteMedia, listMedia } from '$lib/server/gallery';
import { clientIp } from '$lib/server/auth/login';
import { limits } from '$lib/server/ratelimit';
import { getDesign } from '$lib/designs';
import type { Party } from '$lib/server/db/schema';
import type { Actions, PageServerLoad } from './$types';

function keyMatches(party: Party, key: string) {
	if (key.length < 20 || key.length > 100) return false;
	const a = Buffer.from(sha256(key));
	const b = Buffer.from(party.guestTokenHash);
	return a.length === b.length && timingSafeEqual(a, b);
}

function publicParty(party: Party) {
	const design = getDesign(party.designId);
	return {
		slug: party.slug,
		title: party.title,
		subtitle: party.subtitle,
		eventDate: party.eventDate,
		uploadsOpen: party.uploadsOpen,
		maxImageMb: party.maxImageMb,
		maxVideoMb: party.maxVideoMb,
		design
	};
}

export const load: PageServerLoad = async (event) => {
	const { params, url, cookies, locals } = event;
	const party = await partyBySlug(params.slug);

	// 1) Aufruf über den QR-Code: Schlüssel prüfen, gegen Cookie tauschen, Schlüssel aus der URL entfernen.
	const key = url.searchParams.get('k');
	if (key !== null) {
		if (!limits.guestJoin.hit(`join:${clientIp(event)}`)) error(429, 'Zu viele Versuche. Bitte später erneut scannen.');
		if (!party || !keyMatches(party, key)) error(404, 'Dieser QR-Code ist ungültig oder wurde ersetzt.');
		if (!isGuestAccessOpen(party)) error(410, 'Der Zugang zu dieser Galerie ist beendet.');
		if (!(await loadGuest(cookies, party))) issueJoinTicket(cookies, party);
		redirect(303, `/${party.slug}`);
	}

	if (!party) error(404, 'Nicht gefunden');

	// 2) Eingetragener Gast
	const guest = await loadGuest(cookies, party);
	if (guest) {
		const filter = url.searchParams.get('ansicht') === 'meine' ? 'meine' : 'alle';
		const gallery = await listMedia(party.id, { viewerGuestId: guest.id, guestId: filter === 'meine' ? guest.id : undefined });
		return { mode: 'guest' as const, party: publicParty(party), me: { name: guest.name }, gallery, filter, nameMax: GUEST_NAME_MAX };
	}

	// 3) Gerade gescannt, Name fehlt noch
	if (hasJoinTicket(cookies, party) && isGuestAccessOpen(party)) {
		return { mode: 'join' as const, party: publicParty(party), nameMax: GUEST_NAME_MAX };
	}

	// 4) Organisator-Vorschau
	if (locals.user && locals.authenticated && (await canManageParty(locals.user, party.id))) {
		const gallery = await listMedia(party.id);
		return { mode: 'preview' as const, party: publicParty(party), me: null, gallery, filter: 'alle', nameMax: GUEST_NAME_MAX };
	}

	error(404, 'Nicht gefunden');
};

export const actions: Actions = {
	join: async (event) => {
		const party = await partyBySlug(event.params.slug);
		if (!party || !hasJoinTicket(event.cookies, party) || !isGuestAccessOpen(party)) error(404, 'Nicht gefunden');
		if (!limits.guestJoin.hit(`name:${clientIp(event)}`)) return fail(429, { error: 'Zu viele Versuche.' });
		const name = cleanGuestName((await event.request.formData()).get('name'));
		if (!name) return fail(400, { error: `Bitte gib einen Namen mit 2 bis ${GUEST_NAME_MAX} Zeichen ein.` });
		await createGuest(event.cookies, party, name);
		redirect(303, `/${party.slug}`);
	},

	rename: async (event) => {
		const { guest } = await requireGuest(event);
		const name = cleanGuestName((await event.request.formData()).get('name'));
		if (!name) return fail(400, { error: `Bitte gib einen Namen mit 2 bis ${GUEST_NAME_MAX} Zeichen ein.` });
		await db.update(schema.guests).set({ name }).where(eq(schema.guests.id, guest.id));
		// Bereits hochgeladene Medien zeigen ebenfalls den neuen Namen.
		await db.update(schema.media).set({ guestName: name }).where(eq(schema.media.guestId, guest.id));
		return { ok: 'Name geändert.' };
	},

	deleteOwn: async (event) => {
		const { guest, party } = await requireGuest(event);
		const id = String((await event.request.formData()).get('id') ?? '');
		const [own] = await db
			.select({ id: schema.media.id })
			.from(schema.media)
			.where(and(eq(schema.media.id, id), eq(schema.media.guestId, guest.id), eq(schema.media.partyId, party.id)))
			.limit(1);
		if (!own) return fail(404, { error: 'Nicht gefunden.' });
		await deleteMedia(party.id, [own.id]);
		return { ok: 'Gelöscht.' };
	},

	leave: async (event) => {
		const v = await resolveViewer(event);
		forgetGuest(event.cookies, v.party);
		redirect(303, '/');
	}
};
