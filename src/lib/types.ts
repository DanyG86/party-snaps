export type GalleryItem = {
	id: string;
	kind: 'image' | 'video';
	guestName: string;
	guestId: string | null;
	width: number | null;
	height: number | null;
	durationSec: number | null;
	likeCount: number;
	likedByMe: boolean;
	mine: boolean;
	hasThumb: boolean;
	/**
	 * Nur Videos mit zusätzlicher H.264-Version: Typ des Originals inkl. Codec.
	 * Der Player bietet dann Original und H.264-Version als Quellen an.
	 */
	originalType: string | null;
	createdAt: string;
};
