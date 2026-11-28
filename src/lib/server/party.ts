import { and, eq } from 'drizzle-orm';
import { randomInt } from 'node:crypto';
import QRCode from 'qrcode';
import { db, schema } from './db';
import { decrypt, encrypt, randomToken, sha256 } from './crypto';
import { config } from './env';
import type { Party, User } from './db/schema';

/** Gültige Party-Pfade: Kleinbuchstaben, Ziffern, Bindestrich, 3–40 Zeichen. */
export const SLUG_RE = /^[a-z0-9][a-z0-9-]{2,39}$/;

/** Pfade, die von der App selbst belegt sind. */
const RESERVED = new Set([
	'admin', 'api', 'login', 'logout', 'setup', 'einladung', 'healthz', 'favicon', 'robots', '_app', 'static', 'media', 'medien', 'assets'
]);

export function slugProblem(slug: string): string | null {
	if (!SLUG_RE.test(slug)) return 'Der Pfad darf nur Kleinbuchstaben, Ziffern und Bindestriche enthalten (3–40 Zeichen).';
	if (RESERVED.has(slug) || slug.startsWith('admin')) return 'Dieser Pfad ist reserviert.';
	return null;
}

/** Generischer Pfad, der nichts über die Feier verrät, z.B. "party-k7m2x9". */
export function randomSlug() {
	const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
	let s = '';
	for (let i = 0; i < 6; i++) s += alphabet[randomInt(alphabet.length)];
	return `party-${s}`;
}

/** Neuer Gast-Zugangsschlüssel (256 Bit). Gespeichert als Hash + verschlüsselt. */
export function newGuestToken() {
	const token = randomToken(32);
	return { guestTokenHash: sha256(token), guestTokenEnc: encrypt(token) };
}

/** Link im QR-Code: Party-Pfad plus geheimer Schlüssel. */
export function guestUrl(party: Pick<Party, 'slug' | 'guestTokenEnc'>) {
	return `${config.origin}/${party.slug}?k=${decrypt(party.guestTokenEnc)}`;
}

export function partyUrl(party: Pick<Party, 'slug'>) {
	return `${config.origin}/${party.slug}`;
}

export async function guestQr(party: Pick<Party, 'slug' | 'guestTokenEnc'>, format: 'svg' | 'png' = 'svg') {
	const url = guestUrl(party);
	if (format === 'png') return QRCode.toBuffer(url, { type: 'png', width: 1200, margin: 2, errorCorrectionLevel: 'Q' });
	return QRCode.toString(url, { type: 'svg', margin: 2, errorCorrectionLevel: 'Q' });
}

export function isGuestAccessOpen(party: Pick<Party, 'accessUntil'>) {
	return !party.accessUntil || party.accessUntil.getTime() > Date.now();
}

export async function partyBySlug(slug: string) {
	if (!SLUG_RE.test(slug)) return null;
	const [p] = await db.select().from(schema.parties).where(eq(schema.parties.slug, slug)).limit(1);
	return p ?? null;
}

export async function partyById(id: string) {
	if (!/^[0-9a-f-]{36}$/.test(id)) return null;
	const [p] = await db.select().from(schema.parties).where(eq(schema.parties.id, id)).limit(1);
	return p ?? null;
}

/** Darf der Benutzer diese Party verwalten? Admins dürfen alles. */
export async function canManageParty(user: Pick<User, 'id' | 'role'>, partyId: string) {
	if (user.role === 'admin') return true;
	const rows = await db
		.select({ partyId: schema.partyOrganizers.partyId })
		.from(schema.partyOrganizers)
		.where(and(eq(schema.partyOrganizers.partyId, partyId), eq(schema.partyOrganizers.userId, user.id)))
		.limit(1);
	return rows.length > 0;
}
