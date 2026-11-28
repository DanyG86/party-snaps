<script lang="ts">
	import { formatDateTime } from '$lib/format';
	import type { GalleryItem } from '$lib/types';

	let {
		items,
		index = $bindable(),
		slug,
		canLike,
		onlike,
		ondelete
	}: {
		items: GalleryItem[];
		index: number | null;
		slug: string;
		canLike: boolean;
		onlike: (item: GalleryItem) => void;
		ondelete: (item: GalleryItem) => void;
	} = $props();

	const item = $derived(index === null ? null : items[index]);
	let dialog: HTMLDivElement | undefined = $state();
	let touchX = 0;

	$effect(() => {
		if (item) {
			dialog?.focus();
			document.body.style.overflow = 'hidden';
			return () => (document.body.style.overflow = '');
		}
	});

	function close() {
		index = null;
	}
	function go(d: number) {
		if (index === null) return;
		const n = index + d;
		if (n >= 0 && n < items.length) index = n;
	}
	function onkey(e: KeyboardEvent) {
		if (!item) return;
		if (e.key === 'Escape') close();
		if (e.key === 'ArrowRight') go(1);
		if (e.key === 'ArrowLeft') go(-1);
	}
</script>

<svelte:window onkeydown={onkey} />

{#if item}
	<div
		class="lb"
		role="dialog"
		aria-modal="true"
		aria-label="Medium von {item.guestName}"
		tabindex="-1"
		bind:this={dialog}
		ontouchstart={(e) => (touchX = e.touches[0].clientX)}
		ontouchend={(e) => {
			const dx = e.changedTouches[0].clientX - touchX;
			if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1);
		}}
	>
		<div class="top">
			<div class="who"><strong>{item.guestName}</strong><small>{formatDateTime(item.createdAt)}</small></div>
			<button class="icon" type="button" onclick={close} aria-label="Schließen">✕</button>
		</div>

		<div class="stage">
			{#if index! > 0}<button class="nav prev" type="button" onclick={() => go(-1)} aria-label="Vorheriges">‹</button>{/if}
			{#key item.id}
				{#if item.kind === 'video'}
					<!-- svelte-ignore a11y_media_has_caption -->
					<video src="/{slug}/medien/{item.id}/original" poster={item.hasThumb ? `/${slug}/medien/${item.id}/thumb` : undefined} controls playsinline preload="metadata"></video>
				{:else}
					<img src="/{slug}/medien/{item.id}/display" alt="Foto von {item.guestName}" />
				{/if}
			{/key}
			{#if index! < items.length - 1}<button class="nav next" type="button" onclick={() => go(1)} aria-label="Nächstes">›</button>{/if}
		</div>

		<div class="bottom">
			{#if canLike}
				<button class="like" class:on={item.likedByMe} type="button" onclick={() => onlike(item)} aria-pressed={item.likedByMe}>
					<span aria-hidden="true">{item.likedByMe ? '♥' : '♡'}</span> {item.likeCount}
				</button>
			{:else}
				<span class="like static">♥ {item.likeCount}</span>
			{/if}
			<a class="icon" href="/{slug}/medien/{item.id}/{item.kind === 'video' ? 'original' : 'display'}?download" download aria-label="Herunterladen">⬇</a>
			{#if item.mine}
				<button class="icon" type="button" onclick={() => ondelete(item)} aria-label="Meinen Upload löschen">🗑</button>
			{/if}
		</div>
	</div>
{/if}

<style>
	.lb {
		position: fixed;
		inset: 0;
		z-index: 50;
		background: rgb(0 0 0 / 92%);
		color: #fff;
		display: grid;
		grid-template-rows: auto 1fr auto;
		outline: none;
	}
	.top,
	.bottom {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: max(12px, env(safe-area-inset-top)) 16px 12px;
	}
	.bottom {
		justify-content: center;
		padding-bottom: max(16px, env(safe-area-inset-bottom));
	}
	.who {
		display: flex;
		flex-direction: column;
	}
	.who small {
		opacity: 0.7;
	}
	.stage {
		position: relative;
		display: grid;
		place-items: center;
		min-height: 0;
		padding: 0 8px;
	}
	.stage img,
	.stage video {
		max-width: 100%;
		max-height: 100%;
		object-fit: contain;
		border-radius: 6px;
	}
	.nav {
		position: absolute;
		top: 50%;
		transform: translateY(-50%);
		background: rgb(255 255 255 / 14%);
		border: 0;
		color: #fff;
		font-size: 2rem;
		width: 48px;
		height: 48px;
		border-radius: 50%;
		cursor: pointer;
		z-index: 2;
	}
	.prev {
		left: 12px;
	}
	.next {
		right: 12px;
	}
	.icon {
		background: rgb(255 255 255 / 14%);
		border: 0;
		color: #fff;
		width: 44px;
		height: 44px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		cursor: pointer;
		text-decoration: none;
		font-size: 1.1rem;
	}
	.like {
		background: rgb(255 255 255 / 14%);
		border: 0;
		color: #fff;
		padding: 10px 22px;
		border-radius: 999px;
		font-size: 1.1rem;
		font-weight: 800;
		cursor: pointer;
		min-height: 44px;
	}
	.like.on {
		background: #e63946;
	}
	@media (max-width: 640px) {
		.nav {
			display: none;
		}
	}
</style>
