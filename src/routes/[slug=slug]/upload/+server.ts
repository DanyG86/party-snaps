import { error, json } from '@sveltejs/kit';
import { createWriteStream } from 'node:fs';
import { open, rm } from 'node:fs/promises';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { db, schema } from '$lib/server/db';
import { randomToken } from '$lib/server/crypto';
import { requireGuest } from '$lib/server/guest-context';
import { keyFor, partyDir, tmpDir } from '$lib/server/media/storage';
import { processUpload } from '$lib/server/media/process';
import { sniff } from '$lib/server/media/sniff';
import { enqueueVideo } from '$lib/server/media/transcode';
import { limits } from '$lib/server/ratelimit';
import { Semaphore } from '$lib/server/semaphore';

const processing = new Semaphore(2);

const MIME_BY_EXT: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', gif: 'image/gif', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' };
const mimeFor = (file: string, fallback: string) => MIME_BY_EXT[file.split('.').pop() ?? ''] ?? fallback;
const MB = 1024 * 1024;

/**
 * Upload einer einzelnen Datei als roher Request-Body (kein Multipart), damit
 * große Videos gestreamt statt im Speicher gepuffert werden.
 */
export async function POST(event) {
	const { guest, party } = await requireGuest(event);
	if (!party.uploadsOpen) error(403, 'Uploads sind für diese Feier geschlossen.');
	if (!limits.upload.hit(`up:${guest.id}`)) error(429, 'Upload-Limit erreicht. Bitte später weitermachen.');

	const maxBytes = Math.max(party.maxImageMb, party.maxVideoMb) * MB;
	const declared = Number(event.request.headers.get('content-length') ?? NaN);
	if (Number.isFinite(declared) && declared > maxBytes) error(413, `Die Datei ist zu groß (max. ${party.maxVideoMb} MB für Videos, ${party.maxImageMb} MB für Bilder).`);
	if (!event.request.body) error(400, 'Keine Datei empfangen.');

	const tmp = path.join(tmpDir(), `${randomToken(12)}.upload`);
	let size = 0;
	try {
		const counter = new Transform({
			transform(chunk: Buffer, _enc, cb) {
				size += chunk.length;
				if (size > maxBytes) cb(new Error('too_large'));
				else cb(null, chunk);
			}
		});
		await pipeline(Readable.fromWeb(event.request.body as never), counter, createWriteStream(tmp, { mode: 0o640 }));
	} catch (err) {
		await rm(tmp, { force: true });
		if (err instanceof Error && err.message === 'too_large') error(413, 'Die Datei ist zu groß.');
		error(400, 'Upload abgebrochen.');
	}

	if (size === 0) {
		await rm(tmp, { force: true });
		error(400, 'Leere Datei.');
	}

	// Typ anhand des Inhalts bestimmen – nicht anhand von Dateiname oder Header.
	const fh = await open(tmp, 'r');
	const head = Buffer.alloc(64);
	await fh.read(head, 0, 64, 0);
	await fh.close();
	const type = sniff(head);
	if (!type) {
		await rm(tmp, { force: true });
		error(415, 'Dieses Dateiformat wird nicht unterstützt. Erlaubt sind JPEG, PNG, WebP, GIF, HEIC sowie MP4, MOV und WebM.');
	}
	const limitMb = type.kind === 'image' ? party.maxImageMb : party.maxVideoMb;
	if (size > limitMb * MB) {
		await rm(tmp, { force: true });
		error(413, `${type.kind === 'image' ? 'Bilder' : 'Videos'} dürfen höchstens ${limitMb} MB groß sein.`);
	}

	const dir = await partyDir(party.slug);
	const base = `${new Date().toISOString().slice(0, 10)}_${randomToken(9)}`;
	let result;
	try {
		result = await processing.run(() => processUpload(tmp, dir, base, type));
	} catch (err) {
		console.warn('[upload] Verarbeitung fehlgeschlagen', err);
		await rm(tmp, { force: true });
		await Promise.all(['jpg', 'png', 'gif', 'mp4', 'display.webp', 'thumb.webp', 'thumb.jpg', type.ext].map((e) => rm(path.join(dir, `${base}.${e}`), { force: true })));
		error(422, 'Die Datei konnte nicht verarbeitet werden. Ist sie beschädigt?');
	}

	const [m] = await db
		.insert(schema.media)
		.values({
			partyId: party.id,
			guestId: guest.id,
			guestName: guest.name,
			kind: type.kind,
			mime: mimeFor(result.originalFile, type.mime),
			originalKey: keyFor(party.slug, result.originalFile),
			displayKey: result.displayFile ? keyFor(party.slug, result.displayFile) : null,
			displayMime: result.displayMime,
			thumbKey: result.thumbFile ? keyFor(party.slug, result.thumbFile) : null,
			sizeBytes: size,
			width: result.width,
			height: result.height,
			durationSec: result.durationSec
		})
		.returning();

	// Prüfen, ob das Video überall abspielbar ist, sonst H.264-Version erzeugen (im Hintergrund).
	if (m.kind === 'video') enqueueVideo(m.id);

	return json({
		id: m.id,
		kind: m.kind,
		guestName: m.guestName,
		guestId: m.guestId,
		width: m.width,
		height: m.height,
		durationSec: m.durationSec,
		likeCount: 0,
		likedByMe: false,
		mine: true,
		hasThumb: !!m.thumbKey,
		originalType: null,
		createdAt: m.createdAt.toISOString()
	});
}
