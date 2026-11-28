import { spawn } from 'node:child_process';
import { rename, rm } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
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

function run(cmd: string, args: string[], timeoutMs: number): Promise<string> {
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

async function processImage(tmpFile: string, dir: string, base: string, type: Sniffed): Promise<Processed> {
	const input = sharp(tmpFile, { failOn: 'error', limitInputPixels: 100_000_000, animated: type.mime === 'image/gif' });
	const meta = await input.metadata();

	const originalFile = `${base}.${type.ext === 'gif' ? 'gif' : type.ext === 'png' ? 'png' : 'jpg'}`;
	const pipeline = sharp(tmpFile, { failOn: 'error', limitInputPixels: 100_000_000, animated: type.mime === 'image/gif' }).rotate();
	// sharp entfernt Metadaten standardmäßig; .rotate() übernimmt die EXIF-Ausrichtung vorher.
	if (type.ext === 'png') await pipeline.png().toFile(path.join(dir, originalFile));
	else if (type.ext === 'gif') await pipeline.gif().toFile(path.join(dir, originalFile));
	else await pipeline.jpeg({ quality: 92, mozjpeg: true }).toFile(path.join(dir, originalFile));

	const displayFile = `${base}.display.webp`;
	const info = await sharp(path.join(dir, originalFile), { animated: type.mime === 'image/gif' })
		.resize({ width: DISPLAY_MAX, height: DISPLAY_MAX, fit: 'inside', withoutEnlargement: true })
		.webp({ quality: 82 })
		.toFile(path.join(dir, displayFile));

	const thumbFile = `${base}.thumb.webp`;
	await sharp(path.join(dir, originalFile))
		.resize({ width: THUMB_MAX, height: THUMB_MAX, fit: 'inside', withoutEnlargement: true })
		.webp({ quality: 75 })
		.toFile(path.join(dir, thumbFile));

	await rm(tmpFile, { force: true });
	const rotated = (meta.orientation ?? 1) >= 5;
	return {
		originalFile,
		displayFile,
		displayMime: 'image/webp',
		thumbFile,
		width: info.width ?? (rotated ? meta.height : meta.width) ?? null,
		height: info.height ?? (rotated ? meta.width : meta.height) ?? null,
		durationSec: null
	};
}

async function processVideo(tmpFile: string, dir: string, base: string, type: Sniffed): Promise<Processed> {
	const probe = JSON.parse(
		await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', tmpFile], 30_000)
	) as { format?: { duration?: string }; streams?: { codec_type?: string; width?: number; height?: number }[] };
	const v = probe.streams?.find((s) => s.codec_type === 'video');
	if (!v) throw new Error('Keine Videospur gefunden');

	const originalFile = `${base}.${type.ext}`;
	const outPath = path.join(dir, originalFile);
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
		await rename(tmpFile, outPath);
	}

	const thumbFile = `${base}.thumb.webp`;
	try {
		const jpg = path.join(dir, `${base}.thumb.jpg`);
		await run('ffmpeg', ['-v', 'error', '-y', '-ss', '0.5', '-i', outPath, '-frames:v', '1', '-vf', `scale='min(${THUMB_MAX},iw)':-2`, jpg], 60_000);
		await sharp(jpg).webp({ quality: 75 }).toFile(path.join(dir, thumbFile));
		await rm(jpg, { force: true });
	} catch (err) {
		console.warn('[media] Vorschaubild fehlgeschlagen', err);
		return { originalFile, displayFile: null, displayMime: null, thumbFile: null, width: v.width ?? null, height: v.height ?? null, durationSec: null };
	}

	const duration = Number(probe.format?.duration);
	return {
		originalFile,
		displayFile: null,
		displayMime: null,
		thumbFile,
		width: v.width ?? null,
		height: v.height ?? null,
		durationSec: Number.isFinite(duration) ? Math.round(duration) : null
	};
}
