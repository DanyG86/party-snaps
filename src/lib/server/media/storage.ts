import { createReadStream } from 'node:fs';
import { mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { SLUG_RE } from '$lib/slug';
import { config } from '../env';

/**
 * Medien liegen im Dateisystem unter MEDIA_DIR/<party-slug>/<datei>.
 * Pfade in der Datenbank sind immer relativ ("<party-slug>/<datei>").
 */

export function mediaRoot() {
	return path.resolve(config.mediaDir);
}

export async function partyDir(slug: string) {
	if (!SLUG_RE.test(slug)) throw new Error('Ungültiger Party-Pfad');
	const dir = path.join(mediaRoot(), slug);
	await mkdir(dir, { recursive: true, mode: 0o750 });
	return dir;
}

export function tmpDir() {
	return path.join(mediaRoot(), '.tmp');
}

/** Löst einen relativen Schlüssel sicher auf (kein Path Traversal möglich). */
export function resolveKey(key: string) {
	const root = mediaRoot();
	const full = path.resolve(root, key);
	if (!full.startsWith(root + path.sep)) throw new Error('Ungültiger Medienpfad');
	return full;
}

export function keyFor(slug: string, file: string) {
	return `${slug}/${file}`;
}

export async function removeKeys(keys: (string | null | undefined)[]) {
	await Promise.all(keys.filter((k): k is string => !!k).map((k) => rm(resolveKey(k), { force: true })));
}

export async function removePartyDir(slug: string) {
	if (!SLUG_RE.test(slug)) return;
	await rm(path.join(mediaRoot(), slug), { recursive: true, force: true });
}

export async function fileInfo(key: string) {
	const full = resolveKey(key);
	return { full, size: (await stat(full)).size };
}

export function openRead(full: string, range?: { start: number; end: number }) {
	return createReadStream(full, range);
}
