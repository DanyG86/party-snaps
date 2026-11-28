import { error } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { Readable } from 'node:stream';
import { db, schema } from '$lib/server/db';
import { resolveViewer } from '$lib/server/guest-context';
import { fileInfo, openRead } from '$lib/server/media/storage';
import { isUuid } from '$lib/server/validation';

/**
 * Liefert Medien nur an berechtigte Betrachter aus. Varianten:
 *  thumb    – Vorschaubild (WebP)
 *  display  – Anzeigeversion (Bilder) bzw. Video selbst
 *  original – Original ohne Metadaten
 */
export async function GET(event) {
	const { params, request, url } = event;
	if (!isUuid(params.id) || !['thumb', 'display', 'original'].includes(params.variant)) error(404, 'Nicht gefunden');
	const viewer = await resolveViewer(event);

	const [m] = await db
		.select()
		.from(schema.media)
		.where(and(eq(schema.media.id, params.id), eq(schema.media.partyId, viewer.party.id)))
		.limit(1);
	if (!m) error(404, 'Nicht gefunden');

	let key: string | null;
	let mime: string;
	if (params.variant === 'thumb') {
		key = m.thumbKey;
		mime = 'image/webp';
	} else if (params.variant === 'display' && m.displayKey) {
		key = m.displayKey;
		mime = m.displayMime ?? 'image/webp';
	} else {
		key = m.originalKey;
		// Ältere Uploads: HEIC wurde als JPEG gespeichert, MOV spielen Browser als MP4 zuverlässiger ab.
		mime = m.mime === 'image/heic' ? 'image/jpeg' : m.mime === 'video/quicktime' ? 'video/mp4' : m.mime;
	}
	if (!key) error(404, 'Nicht gefunden');

	let info;
	try {
		info = await fileInfo(key);
	} catch {
		error(404, 'Datei fehlt');
	}

	const headers = new Headers({
		'Content-Type': mime,
		'Cache-Control': 'private, max-age=86400, immutable',
		'Accept-Ranges': 'bytes',
		'X-Content-Type-Options': 'nosniff',
		'Content-Security-Policy': "default-src 'none'; sandbox",
		'Cross-Origin-Resource-Policy': 'same-origin'
	});
	if (url.searchParams.has('download')) {
		const ext = key.split('.').pop();
		headers.set('Content-Disposition', `attachment; filename="party-snap-${m.id.slice(0, 8)}.${ext}"`);
	}

	// Range-Requests (wichtig für Video-Streaming, v.a. Safari/iOS)
	const range = request.headers.get('range');
	const match = range?.match(/^bytes=(\d*)-(\d*)$/);
	if (match && (match[1] || match[2])) {
		let start = match[1] ? Number(match[1]) : info.size - Number(match[2]);
		let end = match[1] && match[2] ? Number(match[2]) : info.size - 1;
		start = Math.max(0, start);
		end = Math.min(end, info.size - 1);
		if (start > end || start >= info.size) {
			return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${info.size}` } });
		}
		headers.set('Content-Range', `bytes ${start}-${end}/${info.size}`);
		headers.set('Content-Length', String(end - start + 1));
		return new Response(Readable.toWeb(openRead(info.full, { start, end })) as ReadableStream, { status: 206, headers });
	}

	headers.set('Content-Length', String(info.size));
	return new Response(Readable.toWeb(openRead(info.full)) as ReadableStream, { headers });
}
