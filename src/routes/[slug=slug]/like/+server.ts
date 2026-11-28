import { error, json } from '@sveltejs/kit';
import { requireGuest } from '$lib/server/guest-context';
import { toggleLike } from '$lib/server/gallery';
import { limits } from '$lib/server/ratelimit';
import { isUuid } from '$lib/server/validation';

export async function POST(event) {
	const { guest, party } = await requireGuest(event);
	if (!limits.like.hit(`like:${guest.id}`)) error(429, 'Langsam! Zu viele Likes in kurzer Zeit.');
	const body = await event.request.json().catch(() => null);
	const id = typeof body?.id === 'string' ? body.id : '';
	if (!isUuid(id)) error(400, 'Ungültige Anfrage');
	const result = await toggleLike(id, guest.id, party.id);
	if (!result) error(404, 'Nicht gefunden');
	return json(result);
}
