import { json } from '@sveltejs/kit';
import { resolveViewer } from '$lib/server/guest-context';
import { listMedia } from '$lib/server/gallery';

/** Nachladen älterer Medien (Paginierung) für Gäste und Organisatoren. */
export async function GET(event) {
	const v = await resolveViewer(event);
	const before = event.url.searchParams.get('vor') ?? undefined;
	const mine = event.url.searchParams.get('ansicht') === 'meine' && v.guest;
	return json(await listMedia(v.party.id, { viewerGuestId: v.guest?.id, guestId: mine ? v.guest!.id : undefined, before }));
}
