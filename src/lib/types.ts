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
	createdAt: string;
};
