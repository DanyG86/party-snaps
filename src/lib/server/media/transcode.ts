import { rename, rm } from 'node:fs/promises';
import { and, eq, isNull } from 'drizzle-orm';
import { db, schema } from '$lib/server/db';
import { run } from './process';
import { resolveKey } from './storage';

/*
 * Abspielbare Zweitversion für Videos.
 *
 * iPhones filmen in HEVC (oft HDR). Safari und Chrome auf neueren Geräten
 * spielen das ab, Firefox und viele ältere Android-Geräte nicht. Für alle
 * Videos, die nicht schon H.264 (8 Bit, SDR) sind, wird daher im Hintergrund
 * eine H.264-Version (max. 1080p) erzeugt. Der Player nimmt das Original, wenn
 * der Browser es kann, sonst diese Version.
 *
 * Ist das Original bereits überall abspielbar, wird displayKey = originalKey
 * gesetzt. displayKey = null heißt also "noch nicht geprüft".
 */

const MAX_SIDE = 1920;
const TIMEOUT_MS = 60 * 60_000;

type Stream = { codec_type?: string; codec_name?: string; profile?: string; level?: number; pix_fmt?: string; color_transfer?: string };

/** MIME-Typ mit Codec-Angabe, damit der Browser vorab weiß, ob er das Original kann. */
function typeWithCodec(v: Stream, file: string): string | null {
	const level = v.level && v.level > 0 ? v.level : 153;
	if (v.codec_name === 'hevc') return /main 10/i.test(v.profile ?? '') ? `video/mp4; codecs="hvc1.2.4.L${level}.B0"` : `video/mp4; codecs="hvc1.1.6.L${level}.B0"`;
	if (v.codec_name === 'vp9') return 'video/webm; codecs="vp9"';
	if (v.codec_name === 'vp8') return 'video/webm; codecs="vp8"';
	if (v.codec_name === 'av1') return file.endsWith('.webm') ? 'video/webm; codecs="av01.0.08M.08"' : 'video/mp4; codecs="av01.0.08M.08"';
	// 10-Bit-H.264 o.ä.: als nicht vorab prüfbar markieren, der Player nimmt dann die H.264-Version.
	return 'video/x-unsupported';
}

const queue: string[] = [];
const queued = new Set<string>();
let running = false;

/** Video zur Prüfung/Umwandlung einreihen (läuft nacheinander, nie parallel). */
export function enqueueVideo(mediaId: string) {
	if (queued.has(mediaId)) return;
	queued.add(mediaId);
	queue.push(mediaId);
	void pump();
}

/** Beim Start: alle noch nicht geprüften Videos einreihen (z.B. nach Update oder Neustart). */
export async function resumePendingVideos() {
	const rows = await db
		.select({ id: schema.media.id })
		.from(schema.media)
		.where(and(eq(schema.media.kind, 'video'), isNull(schema.media.displayKey)));
	for (const r of rows) enqueueVideo(r.id);
	if (rows.length) console.log(`[video] ${rows.length} Video(s) zur Umwandlung eingereiht`);
}

async function pump() {
	if (running) return;
	running = true;
	try {
		while (queue.length) {
			const id = queue.shift()!;
			try {
				await handle(id);
			} catch (err) {
				console.warn(`[video] Umwandlung von ${id} fehlgeschlagen`, err);
			} finally {
				queued.delete(id);
			}
		}
	} finally {
		running = false;
	}
}

async function handle(id: string) {
	const [m] = await db.select().from(schema.media).where(eq(schema.media.id, id)).limit(1);
	if (!m || m.kind !== 'video' || m.displayKey) return;

	const input = resolveKey(m.originalKey);
	const probe = JSON.parse(await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_streams', input], 30_000)) as { streams?: Stream[] };
	const v = probe.streams?.find((s) => s.codec_type === 'video');
	if (!v) return;

	const hdr = v.color_transfer === 'smpte2084' || v.color_transfer === 'arib-std-b67';
	const compatible = v.codec_name === 'h264' && (v.pix_fmt === 'yuv420p' || v.pix_fmt === 'yuvj420p') && !hdr;
	if (compatible && m.originalKey.endsWith('.mp4')) {
		await setDisplay(id, m.originalKey, null);
		return;
	}

	const displayKey = m.originalKey.replace(/\.[a-z0-9]+$/i, '.h264.mp4');
	const out = resolveKey(displayKey);
	const part = `${out}.part`;
	const started = Date.now();
	try {
		await transcode(input, part, hdr).catch((err) => {
			// Tone-Mapping braucht zscale; schlägt es fehl, ohne HDR-Umrechnung versuchen.
			if (!hdr) throw err;
			console.warn('[video] HDR-Umrechnung fehlgeschlagen, versuche ohne', err);
			return transcode(input, part, false);
		});
		await rename(part, out);
	} catch (err) {
		await rm(part, { force: true });
		throw err;
	}

	if (!(await setDisplay(id, displayKey, typeWithCodec(v, m.originalKey)))) await rm(out, { force: true }); // inzwischen gelöscht
	else console.log(`[video] ${id} umgewandelt in ${Math.round((Date.now() - started) / 1000)} s`);
}

async function setDisplay(id: string, key: string, originalType: string | null) {
	const rows = await db
		.update(schema.media)
		.set({ displayKey: key, displayMime: 'video/mp4', originalType })
		.where(and(eq(schema.media.id, id), isNull(schema.media.displayKey)))
		.returning({ id: schema.media.id });
	return rows.length > 0;
}

function transcode(input: string, output: string, hdr: boolean) {
	// Längere Seite auf max. 1920 px; Drehung von Hochkant-Videos wendet ffmpeg selbst an.
	const scale = `scale='if(gte(iw,ih),min(${MAX_SIDE},iw),-2)':'if(gte(iw,ih),-2,min(${MAX_SIDE},ih))'`;
	const toneMap = 'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv';
	const vf = [hdr ? toneMap : null, scale, 'format=yuv420p'].filter(Boolean).join(',');
	return run(
		'nice',
		[
			'-n', '10',
			'ffmpeg', '-v', 'error', '-y', '-i', input,
			'-map', '0:v:0', '-map', '0:a:0?',
			'-vf', vf,
			'-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-profile:v', 'high',
			'-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
			'-c:a', 'aac', '-b:a', '160k', '-ac', '2',
			'-map_metadata', '-1', '-map_chapters', '-1',
			'-movflags', '+faststart', '-f', 'mp4',
			output
		],
		TIMEOUT_MS
	);
}
