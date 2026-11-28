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
	const prev = $derived(index !== null && index > 0 ? items[index - 1] : null);
	const next = $derived(index !== null && index < items.length - 1 ? items[index + 1] : null);

	const src = (m: GalleryItem, variant: 'thumb' | 'display' | 'original') => `/${slug}/medien/${m.id}/${variant}`;

	let dialog: HTMLDivElement | undefined = $state();
	let stageWidth = $state(0);
	/** Verschiebung beim Wischen in px; animiert = mit CSS-Übergang. */
	let dx = $state(0);
	let animated = $state(false);
	/** IDs, deren Original fertig geladen ist (bis dahin liegt das Vorschaubild darunter). */
	let loaded = $state<Record<string, boolean>>({});

	$effect(() => {
		if (item) {
			dialog?.focus();
			document.body.style.overflow = 'hidden';
			return () => (document.body.style.overflow = '');
		}
	});

	// Nächstes Bild im Hintergrund vorladen, damit das Weiterwischen flüssig ist.
	$effect(() => {
		if (next?.kind === 'image') new Image().src = src(next, 'original');
	});

	function close() {
		index = null;
	}

	function go(d: number) {
		if (index === null) return;
		const n = index + d;
		if (n < 0 || n >= items.length) return;
		index = n;
	}

	/** Wechsel mit Schiebe-Animation (Wischen und Pfeiltasten). */
	function slide(d: number) {
		if (index === null || (d > 0 ? !next : !prev)) {
			animated = true;
			dx = 0;
			return;
		}
		const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (reduce || !stageWidth) return go(d);
		animated = true;
		dx = -d * stageWidth;
		setTimeout(() => {
			animated = false;
			go(d);
			dx = 0;
		}, 220);
	}

	function onkey(e: KeyboardEvent) {
		if (!item) return;
		if (e.key === 'Escape') close();
		if (e.key === 'ArrowRight') slide(1);
		if (e.key === 'ArrowLeft') slide(-1);
	}

	// --- Wischen am Handy: das Bild folgt dem Finger ---
	let startX = 0;
	let startY = 0;
	let startT = 0;
	let tracking: 'none' | 'pending' | 'x' | 'y' = 'none';

	function touchstart(e: TouchEvent) {
		// Zwei Finger = Zoomen, das bleibt dem Browser überlassen.
		if (e.touches.length !== 1 || (window.visualViewport && window.visualViewport.scale > 1.01)) {
			tracking = 'none';
			return;
		}
		startX = e.touches[0].clientX;
		startY = e.touches[0].clientY;
		startT = performance.now();
		tracking = 'pending';
		animated = false;
	}

	function touchmove(e: TouchEvent) {
		if (tracking === 'none' || e.touches.length !== 1) return;
		const mx = e.touches[0].clientX - startX;
		const my = e.touches[0].clientY - startY;
		if (tracking === 'pending' && Math.hypot(mx, my) > 8) tracking = Math.abs(mx) > Math.abs(my) ? 'x' : 'y';
		if (tracking === 'x') {
			// Kein preventDefault nötig: touch-action: pan-y überlässt horizontale Gesten uns.
			// Am Anfang/Ende der Galerie nur gebremst nachgeben.
			dx = (mx > 0 && !prev) || (mx < 0 && !next) ? mx / 3 : mx;
		}
	}

	function touchend(e: TouchEvent) {
		const was = tracking;
		tracking = 'none';
		if (was === 'y') {
			const my = e.changedTouches[0].clientY - startY;
			if (my > 120) close();
			return;
		}
		if (was !== 'x') return;
		const velocity = Math.abs(dx) / Math.max(1, performance.now() - startT);
		if (Math.abs(dx) > stageWidth * 0.2 || (velocity > 0.5 && Math.abs(dx) > 30)) slide(dx < 0 ? 1 : -1);
		else {
			animated = true;
			dx = 0;
		}
	}
</script>

<svelte:window onkeydown={onkey} />

{#snippet media(m: GalleryItem, active: boolean)}
	{#if m.kind === 'video'}
		{#if active}
			<!-- svelte-ignore a11y_media_has_caption -->
			<video poster={m.hasThumb ? src(m, 'thumb') : undefined} controls playsinline preload="metadata">
				{#if m.originalType}
					<!-- Original (z.B. HEVC vom iPhone), falls der Browser es kann, sonst die H.264-Version -->
					<source src={src(m, 'original')} type={m.originalType} />
					<source src={src(m, 'display')} type="video/mp4" />
				{:else}
					<source src={src(m, 'original')} />
				{/if}
			</video>
		{:else if m.hasThumb}
			<img src={src(m, 'thumb')} alt="" />
		{/if}
	{:else}
		<!-- Vorschaubild sofort (aus dem Cache), Original in voller Auflösung darüber, sobald geladen -->
		{#if m.hasThumb && !loaded[m.id]}<img class="placeholder" src={src(m, 'thumb')} alt="" />{/if}
		{#if active || loaded[m.id]}
			<img
				class="full"
				class:ready={loaded[m.id]}
				src={src(m, 'original')}
				alt="Foto von {m.guestName}"
				onload={() => (loaded[m.id] = true)}
				onerror={() => (loaded[m.id] = true)}
			/>
		{/if}
		{#if active && !loaded[m.id]}<span class="spinner" aria-label="Lädt"></span>{/if}
	{/if}
{/snippet}

{#if item}
	<div class="lb" role="dialog" aria-modal="true" aria-label="Medium von {item.guestName}" tabindex="-1" bind:this={dialog}>
		<div class="top">
			<div class="who"><strong>{item.guestName}</strong><small>{formatDateTime(item.createdAt)} · {index! + 1} / {items.length}</small></div>
			<button class="icon" type="button" onclick={close} aria-label="Schließen">✕</button>
		</div>

		<!-- svelte-ignore a11y_no_static_element_interactions (Wischen ist Zusatz, Tasten/Buttons gehen auch) -->
		<div
			class="stage"
			bind:clientWidth={stageWidth}
			ontouchstart={touchstart}
			ontouchmove={touchmove}
			ontouchend={touchend}
			ontouchcancel={touchend}
		>
			<div class="track" class:animated style="transform: translate3d({dx}px, 0, 0)">
				{#if prev}<div class="slide" style="left: -100%" aria-hidden="true">{#key prev.id}{@render media(prev, false)}{/key}</div>{/if}
				<div class="slide">{#key item.id}{@render media(item, true)}{/key}</div>
				{#if next}<div class="slide" style="left: 100%" aria-hidden="true">{#key next.id}{@render media(next, false)}{/key}</div>{/if}
			</div>
			{#if prev}<button class="nav prev" type="button" onclick={() => slide(-1)} aria-label="Vorheriges">‹</button>{/if}
			{#if next}<button class="nav next" type="button" onclick={() => slide(1)} aria-label="Nächstes">›</button>{/if}
		</div>

		<div class="bottom">
			{#if canLike}
				<button class="like" class:on={item.likedByMe} type="button" onclick={() => onlike(item)} aria-pressed={item.likedByMe}>
					<span aria-hidden="true">{item.likedByMe ? '♥' : '♡'}</span> {item.likeCount}
				</button>
			{:else}
				<span class="like static">♥ {item.likeCount}</span>
			{/if}
			<a class="icon" href="{src(item, 'original')}?download" download aria-label="Herunterladen">⬇</a>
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
		background: #0b0b0b;
		color: #fff;
		display: flex;
		flex-direction: column;
		outline: none;
		/* dvh: auf dem Handy ohne die ein-/ausfahrende Adressleiste */
		height: 100vh;
		height: 100dvh;
	}
	.top,
	.bottom {
		flex: none;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: max(10px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) 10px max(16px, env(safe-area-inset-left));
	}
	.bottom {
		justify-content: center;
		padding-top: 10px;
		padding-bottom: max(14px, env(safe-area-inset-bottom));
	}
	.who {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.who strong {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.who small {
		opacity: 0.7;
	}
	.stage {
		position: relative;
		flex: 1;
		min-height: 0;
		overflow: hidden;
		/* horizontales Wischen übernehmen wir selbst, Zoomen bleibt beim Browser */
		touch-action: pan-y pinch-zoom;
	}
	.track {
		position: absolute;
		inset: 0;
		will-change: transform;
	}
	.track.animated {
		transition: transform 0.22s ease-out;
	}
	.slide {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		padding: 0 8px;
		box-sizing: border-box;
	}
	/* Bild und Video werden immer vollständig in den verfügbaren Platz eingepasst. */
	.slide img,
	.slide video {
		position: absolute;
		inset: 0 8px;
		width: calc(100% - 16px);
		height: 100%;
		object-fit: contain;
		user-select: none;
		-webkit-user-drag: none;
	}
	.slide video {
		background: #000;
	}
	.placeholder {
		filter: blur(6px);
		transform: scale(1.01);
	}
	.full {
		opacity: 0;
		transition: opacity 0.2s;
	}
	.full.ready {
		opacity: 1;
	}
	.spinner {
		position: absolute;
		left: 50%;
		top: 50%;
		width: 36px;
		height: 36px;
		margin: -18px 0 0 -18px;
		border: 3px solid rgb(255 255 255 / 30%);
		border-top-color: #fff;
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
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
	.nav:hover {
		background: rgb(255 255 255 / 26%);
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
		flex: none;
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
	@media (hover: none) and (max-width: 900px) {
		.nav {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.track.animated,
		.full {
			transition: none;
		}
	}
</style>
