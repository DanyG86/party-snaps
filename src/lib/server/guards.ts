import { error } from '@sveltejs/kit';
import type { User } from './db/schema';
import { canManageParty, partyById } from './party';

export function requireUser(locals: App.Locals): User {
	if (!locals.user || !locals.authenticated) error(401, 'Nicht angemeldet');
	return locals.user;
}

export function requireAdmin(locals: App.Locals): User {
	const user = requireUser(locals);
	if (user.role !== 'admin') error(403, 'Nur für Administratoren');
	return user;
}

/** Lädt eine Party, die der Benutzer verwalten darf – sonst 404 (verrät keine Existenz). */
export async function requireManagedParty(locals: App.Locals, partyId: string) {
	const user = requireUser(locals);
	const party = await partyById(partyId);
	if (!party || !(await canManageParty(user, party.id))) error(404, 'Party nicht gefunden');
	return { user, party };
}
