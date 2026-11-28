import { error, type RequestEvent } from '@sveltejs/kit';
import { loadGuest } from './guest';
import { canManageParty, partyBySlug } from './party';
import type { Guest, Party } from './db/schema';

export type Viewer =
	| { kind: 'guest'; party: Party; guest: Guest }
	| { kind: 'organizer'; party: Party; guest: null };

/**
 * Ermittelt, wer eine Party-Ressource sehen darf: ein eingetragener Gast mit
 * gültigem Cookie oder ein angemeldeter Organisator/Admin dieser Party.
 * Alle anderen bekommen ein 404 – die Existenz der Party wird nicht verraten.
 */
export async function resolveViewer(event: Pick<RequestEvent, 'params' | 'cookies' | 'locals'>): Promise<Viewer> {
	const v = await tryResolveViewer(event);
	if (!v) error(404, 'Nicht gefunden');
	return v;
}

export async function tryResolveViewer(event: Pick<RequestEvent, 'params' | 'cookies' | 'locals'>): Promise<Viewer | null> {
	const slug = (event.params as { slug?: string }).slug ?? '';
	const party = await partyBySlug(slug);
	if (!party) return null;
	const guest = await loadGuest(event.cookies, party);
	if (guest) return { kind: 'guest', party, guest };
	const { user, authenticated } = event.locals;
	if (user && authenticated && (await canManageParty(user, party.id))) return { kind: 'organizer', party, guest: null };
	return null;
}

export async function requireGuest(event: Pick<RequestEvent, 'params' | 'cookies' | 'locals'>) {
	const v = await resolveViewer(event);
	if (v.kind !== 'guest') error(403, 'Nur für Gäste');
	return v;
}
