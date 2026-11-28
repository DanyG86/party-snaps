import { and, eq, gt, isNull } from 'drizzle-orm';
import { db, schema } from './db';
import { randomToken, sha256 } from './crypto';
import { config } from './env';

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export async function createInvitation(opts: { role: 'admin' | 'organizer'; partyId?: string | null; note?: string; createdBy: string }) {
	const token = randomToken(32);
	await db.insert(schema.invitations).values({
		tokenHash: sha256(token),
		role: opts.role,
		partyId: opts.partyId ?? null,
		note: opts.note || null,
		createdBy: opts.createdBy,
		expiresAt: new Date(Date.now() + INVITE_TTL_MS)
	});
	return `${config.origin}/einladung/${token}`;
}

export async function findOpenInvitation(token: string) {
	if (!token || token.length > 100) return null;
	const [inv] = await db
		.select()
		.from(schema.invitations)
		.where(and(eq(schema.invitations.tokenHash, sha256(token)), isNull(schema.invitations.usedAt), gt(schema.invitations.expiresAt, new Date())))
		.limit(1);
	return inv ?? null;
}

/**
 * Einladungslinks werden nach dem Erzeugen einmalig angezeigt. Statt sie über die
 * URL weiterzureichen (Browser-Verlauf, Logs), nutzen wir ein kurzlebiges httpOnly-Cookie.
 */
const FLASH = 'ps_flash_invite';
export function setInviteFlash(cookies: import('@sveltejs/kit').Cookies, url: string) {
	cookies.set(FLASH, url, { path: '/admin', httpOnly: true, sameSite: 'strict', maxAge: 300 });
}
export function takeInviteFlash(cookies: import('@sveltejs/kit').Cookies) {
	const v = cookies.get(FLASH);
	if (v) cookies.delete(FLASH, { path: '/admin' });
	return v ?? null;
}
