import { spawn } from 'node:child_process';
import { rename, rm } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { decodeHeic } from './heic';
import type { Sniffed } from './sniff';

sharp.cache(false);
sharp.concurrency(1);

const DISPLAY_MAX = 2560;
const THUMB_MAX = 640;

export type Processed = {
	originalFile: string;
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
 */
export async function processUpload(tmpFile: string, dir: string, baseName: string, type: Sniffed): Promise<Processed> {
	return type.kind === 'image' ? processImage(tmpFile, dir, baseName, type) : processVideo(tmpFile, dir, baseName, type);
}

const SHARP_OPTS = { failOn: 'error', limitInputPixels: 100_000_000 } as const;

/**
 * Liefert eine Fabrik für sharp-Pipelines des Eingabebilds, bereits richtig
 * gedreht. HEIC wird über libheif dekodiert (Drehung steckt dort im Container).
 */
async function openImage(tmpFile: string, type: Sniffed): Promise<() => sharp.Sharp> {
	if (type.mime === 'image/heic') {
		try {
			const img = await decodeHeic(tmpFile);
			return () => sharp(img.data, { raw: { width: img.width, height: img.height, channels: 4 }, limitInputPixels: 100_000_000 });
		} catch (err) {
			// z.B. AVIF in einem HEIF-Container: das kann sharp selbst.
			console.warn('[media] libheif fehlgeschlagen, versuche sharp', err);
		}
	}
	const animated = type.mime === 'image/gif';
	await sharp(tmpFile, { ...SHARP_OPTS, animated }).metadata();
	return () => sharp(tmpFile, { ...SHARP_OPTS, animated }).rotate();
}

async function processImage(tmpFile: string, dir: string, base: string, type: Sniffed): Promise<Processed> {
	const input = await openImage(tmpFile, type);

	// Original ohne Metadaten neu schreiben (sharp übernimmt EXIF/GPS nur auf Wunsch).
	// HEIC/WebP/AVIF werden zu JPEG, damit jeder Browser das Original anzeigen kann.
	const ext = type.ext === 'gif' ? 'gif' : type.ext === 'png' ? 'png' : 'jpg';
	const originalFile = `${base}.${ext}`;
	const originalPath = path.join(dir, originalFile);
	const pipeline = input();
	const orig =
		ext === 'png'
			? await pipeline.png().toFile(originalPath)
			: ext === 'gif'
				? await pipeline.gif().toFile(originalPath)
				: await pipeline.flatten({ background: '#ffffff' }).jpeg({ quality: 92, mozjpeg: true }).toFile(originalPath);

	const animated = ext === 'gif';
	const displayFile = `${base}.display.webp`;
	await sharp(originalPath, { animated })
		.resize({ width: DISPLAY_MAX, height: DISPLAY_MAX, fit: 'inside', withoutEnlargement: true })
		.webp({ quality: 82 })
		.toFile(path.join(dir, displayFile));

	const thumbFile = `${base}.thumb.webp`;
	await sharp(originalPath)
		.resize({ width: THUMB_MAX, height: THUMB_MAX, fit: 'inside', withoutEnlargement: true })
		.webp({ quality: 72 })
		.toFile(path.join(dir, thumbFile));

	await rm(tmpFile, { force: true });
	return {
		originalFile,
		displayFile,
		displayMime: 'image/webp',
		thumbFile,
		width: orig.width ?? null,
		height: animated && orig.pageHeight ? orig.pageHeight : (orig.height ?? null),
		durationSec: null
	};
}

type VideoStream = { codec_type?: string; width?: number; height?: number; tags?: { rotate?: string }; side_data_list?: { rotation?: number }[] };

/** Breite/Höhe wie angezeigt (Hochkant-Videos vom Handy sind gedreht gespeichert). */
function displaySize(v: VideoStream): [number | null, number | null] {
	const rot = Number(v.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? v.tags?.rotate ?? 0);
	const w = v.width ?? null;
	const h = v.height ?? null;
	return Math.abs(rot) % 180 === 90 ? [h, w] : [w, h];
}

async function processVideo(tmpFile: string, dir: string, base: string, type: Sniffed): Promise<Processed> {
	const probe = JSON.parse(
		await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', tmpFile], 30_000)
	) as { format?: { duration?: string }; streams?: VideoStream[] };
	const v = probe.streams?.find((s) => s.codec_type === 'video');
	if (!v) throw new Error('Keine Videospur gefunden');
	const [width, height] = displaySize(v);

	// MOV (iPhone) wird ohne Neukodierung in MP4 umverpackt: gleicher Inhalt,
	// aber von deutlich mehr Browsern abspielbar.
	const ext = type.ext === 'webm' ? 'webm' : 'mp4';
	let originalFile = `${base}.${ext}`;
	let outPath = path.join(dir, originalFile);
	try {
		// Remux ohne Neukodierung, entfernt Metadaten wie Aufnahmeort.
		const movflags = type.ext === 'webm' ? [] : ['-movflags', '+faststart'];
		await run(
			'ffmpeg',
			['-v', 'error', '-y', '-i', tmpFile, '-map', '0:v:0', '-map', '0:a?', '-c', 'copy', '-map_metadata', '-1', '-map_chapters', '-1', ...movflags, outPath],
			5 * 60_000
		);
		await rm(tmpFile, { force: true });
	} catch (err) {
		console.warn('[media] Remux fehlgeschlagen, speichere Original', err);
		await rm(outPath, { force: true });
		originalFile = `${base}.${type.ext}`;
		outPath = path.join(dir, originalFile);
		await rename(tmpFile, outPath);
	}

	const thumbFile = `${base}.thumb.webp`;
	try {
		const jpg = path.join(dir, `${base}.thumb.jpg`);
		// Drehung (Hochkant-Videos) wendet ffmpeg beim Dekodieren automatisch an.
		const frame = (seek: string[]) =>
			run('ffmpeg', ['-v', 'error', '-y', ...seek, '-i', outPath, '-frames:v', '1', '-vf', `scale='min(${THUMB_MAX},iw)':-2,format=yuvj420p`, jpg], 60_000);
		const duration = Number(probe.format?.duration);
		await frame(Number.isFinite(duration) && duration > 1.5 ? ['-ss', '0.5'] : []).catch(() => frame([]));
		await sharp(jpg).resize({ width: THUMB_MAX, height: THUMB_MAX, fit: 'inside', withoutEnlargement: true }).webp({ quality: 72 }).toFile(path.join(dir, thumbFile));
		await rm(jpg, { force: true });
	} catch (err) {
		console.warn('[media] Vorschaubild fehlgeschlagen', err);
		return { originalFile, displayFile: null, displayMime: null, thumbFile: null, width, height, durationSec: null };
	}

	const duration = Number(probe.format?.duration);
	return {
		originalFile,
		displayFile: null,
		displayMime: null,
		thumbFile,
		width,
		height,
		durationSec: Number.isFinite(duration) ? Math.round(duration) : null
	};
}
