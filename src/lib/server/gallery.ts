import { and, desc, eq, getTableColumns, inArray, lt, sql } from 'drizzle-orm';
import type { GalleryItem } from '$lib/types';
import { db, schema } from './db';
import { removeKeys } from './media/storage';
import type { Media } from './db/schema';

const PAGE = 60;

/** Datenbankzeile → Galerie-Eintrag, wie ihn Gäste sehen. */
export function toGalleryItem(r: Media & { liked: boolean }, viewerGuestId?: string): GalleryItem {
	// originalType nur, wenn es eine eigene H.264-Version gibt (displayKey = originalKey heißt: Original läuft überall).
	const hasFallback = r.kind === 'video' && !!r.displayKey && r.displayKey !== r.originalKey;
	return {
		id: r.id,
		kind: r.kind,
		guestName: r.guestName,
		guestId: r.guestId,
		width: r.width,
		height: r.height,
		durationSec: r.durationSec,
		likeCount: r.likeCount,
		likedByMe: Boolean(r.liked),
		mine: !!viewerGuestId && r.guestId === viewerGuestId,
		hasThumb: !!r.thumbKey,
		originalType: hasFallback ? (r.originalType ?? 'video/x-unsupported') : null,
		createdAt: r.createdAt.toISOString()
	};
}

export async function listMedia(partyId: string, opts: { viewerGuestId?: string; guestId?: string; before?: string } = {}) {
	const m = schema.media;
	const conds = [eq(m.partyId, partyId)];
	if (opts.guestId) conds.push(eq(m.guestId, opts.guestId));
	if (opts.before) {
		const d = new Date(opts.before);
		if (!Number.isNaN(d.getTime())) conds.push(lt(m.createdAt, d));
	}
	const liked = opts.viewerGuestId
		? sql<boolean>`exists(select 1 from ${schema.likes} l where l.media_id = "media"."id" and l.guest_id = ${opts.viewerGuestId})`
		: sql<boolean>`false`;

	const rows = await db
		.select({ ...getTableColumns(m), liked })
		.from(m)
		.where(and(...conds))
		.orderBy(desc(m.createdAt))
		.limit(PAGE + 1);

	const items = rows.slice(0, PAGE).map((r) => toGalleryItem(r, opts.viewerGuestId));
	return { items, nextBefore: rows.length > PAGE ? items[items.length - 1].createdAt : null };
}

export async function deleteMedia(partyId: string, ids: string[]) {
	if (!ids.length) return 0;
	const rows = await db
		.delete(schema.media)
		.where(and(eq(schema.media.partyId, partyId), inArray(schema.media.id, ids)))
		.returning();
	await removeFiles(rows);
	return rows.length;
}

export async function removeFiles(rows: Pick<Media, 'originalKey' | 'displayKey' | 'thumbKey'>[]) {
	await removeKeys(rows.flatMap((r) => [r.originalKey, r.displayKey, r.thumbKey]));
}

/** Like umschalten, Zähler konsistent in einer Transaktion halten. */
export async function toggleLike(mediaId: string, guestId: string, partyId: string) {
	return db.transaction(async (tx) => {
		const [item] = await tx
			.select({ id: schema.media.id })
			.from(schema.media)
			.where(and(eq(schema.media.id, mediaId), eq(schema.media.partyId, partyId)))
			.for('update')
			.limit(1);
		if (!item) return null;
		const removed = await tx
			.delete(schema.likes)
			.where(and(eq(schema.likes.mediaId, mediaId), eq(schema.likes.guestId, guestId)))
			.returning();
		let liked: boolean;
		if (removed.length) {
			liked = false;
		} else {
			await tx.insert(schema.likes).values({ mediaId, guestId });
			liked = true;
		}
		const [u] = await tx
			.update(schema.media)
			.set({ likeCount: sql`(select count(*)::int from ${schema.likes} where media_id = ${mediaId})` })
			.where(eq(schema.media.id, mediaId))
			.returning({ likeCount: schema.media.likeCount });
		return { liked, likeCount: u.likeCount };
	});
}
