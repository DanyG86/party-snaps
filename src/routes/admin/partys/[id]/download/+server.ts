import archiver from 'archiver';
import { asc, eq } from 'drizzle-orm';
import { Readable } from 'node:stream';
import { db, schema } from '$lib/server/db';
import { requireManagedParty } from '$lib/server/guards';
import { resolveKey } from '$lib/server/media/storage';
import { audit } from '$lib/server/audit';

/** Streamt alle Originale als ZIP, sortiert in Ordner pro Gastname. */
export async function GET({ locals, params }) {
	const { user, party } = await requireManagedParty(locals, params.id);
	const items = await db.select().from(schema.media).where(eq(schema.media.partyId, party.id)).orderBy(asc(schema.media.createdAt));

	const zip = archiver('zip', { zlib: { level: 0 } }); // Medien sind bereits komprimiert
	const used = new Set<string>();
	for (const m of items) {
		const folder = safeName(m.guestName) || 'Unbekannt';
		const ext = m.originalKey.split('.').pop() ?? 'bin';
		const stamp = m.createdAt.toISOString().replace(/[:T]/g, '-').slice(0, 19);
		let name = `${folder}/${stamp}.${ext}`;
		for (let i = 2; used.has(name); i++) name = `${folder}/${stamp}-${i}.${ext}`;
		used.add(name);
		zip.file(resolveKey(m.originalKey), { name, date: m.createdAt });
	}
	zip.on('warning', (e) => console.warn('[zip]', e));
	zip.on('error', (e) => console.error('[zip]', e));
	void zip.finalize();
	await audit('party.download', { userId: user.id, details: { partyId: party.id, files: items.length } });

	return new Response(Readable.toWeb(zip) as ReadableStream, {
		headers: {
			'Content-Type': 'application/zip',
			'Content-Disposition': `attachment; filename="${party.slug}.zip"`,
			'Cache-Control': 'no-store'
		}
	});
}

function safeName(s: string) {
	return s.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/^\.+/, '').trim().slice(0, 40);
}
