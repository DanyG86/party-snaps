import { spawn } from 'node:child_process';
import { readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { decodeHeic, MAX_PIXELS } from './heic';
import type { Sniffed } from './sniff';

sharp.cache(false);
sharp.concurrency(1);

const DISPLAY_MAX = 2560;
const THUMB_MAX = 640;

type Processed = {
	originalFile: string;
	/** MIME-Typ der gespeicherten Originaldatei (z.B. HEIC → image/jpeg). */
	originalMime: string;
	displayFile: string | null;
	displayMime: string | null;
	thumbFile: string | null;
	width: number | null;
	height: number | null;
	durationSec: number | null;
};

export function run(cmd: string, args: string[], timeoutMs: number): Promise<string> {
	return new Promise((resolve, reject) => {
		const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
		let out = '';
		let err = '';
		p.stdout.on('data', (d) => (out += d));
		p.stderr.on('data', (d) => (err = (err + d).slice(-2000)));
		const t = setTimeout(() => p.kill('SIGKILL'), timeoutMs);
		p.on('error', (e) => {
			clearTimeout(t);
			reject(e);
		});
		p.on('close', (code) => {
			clearTimeout(t);
			if (code === 0) resolve(out);
			else reject(new Error(`${cmd} beendet mit Code ${code}: ${err}`));
		});
	});
}

/**
 * Verarbeitet eine hochgeladene Datei:
 *  - Bilder: Original wird ohne Metadaten (EXIF/GPS) neu geschrieben, dazu
 *    eine WebP-Anzeigeversion und ein Vorschaubild.
 *  - Videos: Metadaten (inkl. GPS) per Remux entfernt, Vorschaubild per ffmpeg.
 * Bei einem Fehler werden alle bereits geschriebenen Dateien wieder entfernt.
 */
export async function processUpload(tmpFile: string, dir: string, base: string, type: Sniffed): Promise<Processed> {
	try {
		return await (type.kind === 'image' ? processImage(tmpFile, dir, base, type) : processVideo(tmpFile, dir, base, type));
	} catch (err) {
		const leftovers = (await readdir(dir)).filter((f) => f.startsWith(`${base}.`));
		await Promise.all([tmpFile, ...leftovers.map((f) => path.join(dir, f))].map((f) => rm(f, { force: true })));
		throw err;
	}
}

type Pipeline = ReturnType<typeof sharp>;
const SHARP_OPTS = { failOn: 'error', limitInputPixels: MAX_PIXELS } as const;

/** Verkleinerte WebP-Version (Anzeige oder Vorschaubild). */
function webp(input: Pipeline, max: number, quality: number, dest: string) {
	return input.resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true }).webp({ quality }).toFile(dest);
}

/**
 * Eingabebild als sharp-Pipeline, bereits richtig gedreht. HEIC wird über
 * libheif dekodiert (die Drehung steckt dort im Container).
 */
async function openImage(tmpFile: string, type: Sniffed, animated: boolean): Promise<Pipeline> {
	if (type.mime === 'image/heic') {
		const img = await decodeHeic(tmpFile);
		return sharp(img.data, { raw: { width: img.width, height: img.height, channels: 4 }, limitInputPixels: MAX_PIXELS });
	}
	return sharp(tmpFile, { ...SHARP_OPTS, animated }).rotate();
}

const IMAGE_MIME = { png: 'image/png', gif: 'image/gif', jpg: 'image/jpeg' } as const;

async function processImage(tmpFile: string, dir: string, base: string, type: Sniffed): Promise<Processed> {
	// PNG und GIF bleiben, alles andere (JPEG, HEIC, WebP, AVIF) wird JPEG,
	// damit jeder Browser das Original anzeigen kann. Metadaten (EXIF/GPS)
	// übernimmt sharp nur auf ausdrücklichen Wunsch, sie fallen also weg.
	const ext = type.ext === 'gif' || type.ext === 'png' ? type.ext : 'jpg';
	const animated = ext === 'gif';
	const input = await openImage(tmpFile, type, animated);

	const originalFile = `${base}.${ext}`;
	const displayFile = `${base}.display.webp`;
	const thumbFile = `${base}.thumb.webp`;
	const original = input.clone();
	const [orig] = await Promise.all([
		(ext === 'png' ? original.png() : ext === 'gif' ? original.gif() : original.flatten({ background: '#ffffff' }).jpeg({ quality: 92, mozjpeg: true })).toFile(
			path.join(dir, originalFile)
		),
		webp(input.clone(), DISPLAY_MAX, 82, path.join(dir, displayFile)),
		// Vorschaubild bei GIFs nur aus dem ersten Bild.
		webp(animated ? sharp(tmpFile, SHARP_OPTS) : input.clone(), THUMB_MAX, 72, path.join(dir, thumbFile))
	]);

	await rm(tmpFile, { force: true });
	return {
		originalFile,
		originalMime: IMAGE_MIME[ext],
		displayFile,
		displayMime: 'image/webp',
		thumbFile,
		width: orig.width ?? null,
		height: animated && orig.pageHeight ? orig.pageHeight : (orig.height ?? null),
		durationSec: null
	};
}

export type VideoStream = {
	codec_type?: string;
	codec_name?: string;
	profile?: string;
	level?: number;
	pix_fmt?: string;
	color_transfer?: string;
	width?: number;
	height?: number;
	tags?: { rotate?: string };
	side_data_list?: { rotation?: number }[];
};

/** Erste Videospur und Dauer laut ffprobe. */
export async function probeVideo(file: string): Promise<{ video: VideoStream | undefined; duration: number | null }> {
	const probe = JSON.parse(await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], 30_000)) as {
		format?: { duration?: string };
		streams?: VideoStream[];
	};
	const duration = Number(probe.format?.duration);
	return { video: probe.streams?.find((s) => s.codec_type === 'video'), duration: Number.isFinite(duration) ? duration : null };
}

/** Breite/Höhe wie angezeigt (Hochkant-Videos vom Handy sind gedreht gespeichert). */
function displaySize(v: VideoStream): [number | null, number | null] {
	const rot = Number(v.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? v.tags?.rotate ?? 0);
	const w = v.width ?? null;
	const h = v.height ?? null;
	return Math.abs(rot) % 180 === 90 ? [h, w] : [w, h];
}

async function processVideo(tmpFile: string, dir: string, base: string, type: Sniffed): Promise<Processed> {
	const { video, duration } = await probeVideo(tmpFile);
	if (!video) throw new Error('Keine Videospur gefunden');
	const [width, height] = displaySize(video);

	// Remux ohne Neukodierung: entfernt Metadaten wie den Aufnahmeort. MOV (iPhone)
	// wird dabei zu MP4, gleicher Inhalt, aber von mehr Browsern abspielbar.
	let ext = type.ext === 'webm' ? 'webm' : 'mp4';
	try {
		const movflags = ext === 'webm' ? [] : ['-movflags', '+faststart'];
		await run(
			'ffmpeg',
			['-v', 'error', '-y', '-i', tmpFile, '-map', '0:v:0', '-map', '0:a?', '-c', 'copy', '-map_metadata', '-1', '-map_chapters', '-1', ...movflags, path.join(dir, `${base}.${ext}`)],
			5 * 60_000
		);
		await rm(tmpFile, { force: true });
	} catch (err) {
		console.warn('[media] Remux fehlgeschlagen, speichere Original', err);
		await rm(path.join(dir, `${base}.${ext}`), { force: true });
		ext = type.ext;
		await rename(tmpFile, path.join(dir, `${base}.${ext}`));
	}
	const originalFile = `${base}.${ext}`;
	const originalMime = ext === 'mp4' ? 'video/mp4' : type.mime;
	const result = { originalFile, originalMime, displayFile: null, displayMime: null, width, height };

	const thumbFile = `${base}.thumb.webp`;
	const jpg = path.join(dir, `${base}.thumb.jpg`);
	try {
		// Drehung (Hochkant-Videos) wendet ffmpeg beim Dekodieren automatisch an.
		const frame = (seek: string[]) =>
			run('ffmpeg', ['-v', 'error', '-y', ...seek, '-i', path.join(dir, originalFile), '-frames:v', '1', '-vf', `scale='min(${THUMB_MAX},iw)':-2,format=yuvj420p`, jpg], 60_000);
		await frame(duration !== null && duration > 1.5 ? ['-ss', '0.5'] : []).catch(() => frame([]));
		await webp(sharp(jpg), THUMB_MAX, 72, path.join(dir, thumbFile));
	} catch (err) {
		console.warn('[media] Vorschaubild fehlgeschlagen', err);
		return { ...result, thumbFile: null, durationSec: null };
	} finally {
		await rm(jpg, { force: true });
	}
	return { ...result, thumbFile, durationSec: duration === null ? null : Math.round(duration) };
}
