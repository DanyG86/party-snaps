import type { Cookies } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { db, schema } from './db';
import { randomToken, sha256, sign, verifySigned } from './crypto';
import { isGuestAccessOpen } from './party';
import type { Guest, Party } from './db/schema';

const GUEST_TTL_S = 60 * 60 * 24 * 180; // 180 Tage
const TICKET_TTL_S = 30 * 60; // 30 Minuten zum Eintragen des Namens

export const guestCookieName = (partyId: string) => `ps_g_${partyId.replaceAll('-', '').slice(0, 16)}`;
const ticketCookieName = (partyId: string) => `ps_t_${partyId.replaceAll('-', '').slice(0, 16)}`;
const partyPath = (p: { slug: string }) => `/${p.slug}`;

export const GUEST_NAME_MAX = 40;

export function cleanGuestName(raw: unknown): string | null {
	if (typeof raw !== 'string') return null;
	// Steuerzeichen und unsichtbare Formatierungszeichen entfernen, Leerraum normalisieren.
	const name = raw
		.normalize('NFC')
		.replace(/[\p{Cc}\p{Cf}]/gu, '')
		.replace(/\s+/g, ' ')
		.trim();
	if (name.length < 2 || name.length > GUEST_NAME_MAX) return null;
	return name;
}

type TicketParty = Pick<Party, 'id' | 'slug' | 'guestGeneration' | 'guestTokenHash'>;

/**
 * Inhalt des Beitritts-Tickets. Enthält einen Teil des Schlüssel-Hashes, damit
 * "Neuen QR-Code erzeugen" auch bereits ausgestellte Tickets sofort ungültig macht.
 */
const ticketValue = (party: TicketParty) => `${party.id}:${party.guestGeneration}:${party.guestTokenHash.slice(0, 16)}`;

/** Nach gültigem QR-Scan: kurzlebiges, signiertes Ticket zum Beitreten setzen. */
export function issueJoinTicket(cookies: Cookies, party: TicketParty) {
	cookies.set(ticketCookieName(party.id), sign(ticketValue(party), TICKET_TTL_S), {
		path: partyPath(party),
		httpOnly: true,
		sameSite: 'lax',
		maxAge: TICKET_TTL_S
	});
}

export function hasJoinTicket(cookies: Cookies, party: TicketParty) {
	return verifySigned(cookies.get(ticketCookieName(party.id))) === ticketValue(party);
}

export async function createGuest(cookies: Cookies, party: Pick<Party, 'id' | 'slug' | 'guestGeneration'>, name: string) {
	const token = randomToken(32);
	const [guest] = await db
		.insert(schema.guests)
		.values({ partyId: party.id, name, tokenHash: sha256(token), generation: party.guestGeneration })
		.returning();
	cookies.set(guestCookieName(party.id), token, { path: partyPath(party), httpOnly: true, sameSite: 'lax', maxAge: GUEST_TTL_S });
	cookies.delete(ticketCookieName(party.id), { path: partyPath(party) });
	return guest;
}

/** Liefert den Gast zur Party, falls ein gültiges Cookie vorliegt. */
export async function loadGuest(cookies: Cookies, party: Party): Promise<Guest | null> {
	const token = cookies.get(guestCookieName(party.id));
	if (!token || token.length > 100) return null;
	const [guest] = await db
		.select()
		.from(schema.guests)
		.where(and(eq(schema.guests.tokenHash, sha256(token)), eq(schema.guests.partyId, party.id)))
		.limit(1);
	if (!guest || guest.blocked || guest.generation !== party.guestGeneration || !isGuestAccessOpen(party)) return null;
	if (Date.now() - guest.lastSeenAt.getTime() > 10 * 60_000) {
		// Nur informativ: nicht auf das Schreiben warten (spart Zeit bei jedem Medienabruf).
		void db.update(schema.guests).set({ lastSeenAt: new Date() }).where(eq(schema.guests.id, guest.id)).catch(console.error);
	}
	return guest;
}

export function forgetGuest(cookies: Cookies, party: Pick<Party, 'id' | 'slug'>) {
	cookies.delete(guestCookieName(party.id), { path: partyPath(party) });
}
