<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { onMount, untrack } from 'svelte';
	import '@fontsource/playfair-display/400.css';
	import '@fontsource/great-vibes/400.css';
	import '@fontsource/fredoka/400.css';
	import '@fontsource/fredoka/600.css';
	import '@fontsource/cinzel/400.css';
	import '@fontsource/pacifico/400.css';
	import { designStyle } from '$lib/designs';
	import PartyHeader from '$lib/components/guest/PartyHeader.svelte';
	import Uploader from '$lib/components/guest/Uploader.svelte';
	import Lightbox from '$lib/components/guest/Lightbox.svelte';
	import { SOURCE_URL } from '$lib/source';
	import type { GalleryItem } from '$lib/types';

	let { data, form } = $props();
	const party = $derived(data.party);

	// Galerie lokal halten, damit Uploads/Likes sofort erscheinen.
	let items = $state<GalleryItem[]>([]);
	let nextBefore = $state<string | null>(null);
	let open = $state<number | null>(null);
	let editingName = $state(false);
	let loadingMore = $state(false);

	$effect(() => {
		if (data.mode === 'join') return;
		const fresh = data.gallery.items;
		const freshNext = data.gallery.nextBefore;
		// Neue Serverdaten übernehmen, bereits nachgeladene ältere Einträge behalten.
		untrack(() => {
			const ids = new Set(fresh.map((i) => i.id));
			const oldest = fresh.at(-1)?.createdAt;
			const older = oldest ? items.filter((i) => !ids.has(i.id) && i.createdAt < oldest) : [];
			items = [...fresh, ...older];
			if (!older.length) nextBefore = freshNext;
		});
	});

	onMount(() => {
		// Regelmäßig auf neue Uploads anderer Gäste prüfen (nur wenn Tab sichtbar).
		const t = setInterval(() => {
			if (document.visibilityState === 'visible' && open === null && data.mode !== 'join') invalidateAll();
		}, 30_000);
		return () => clearInterval(t);
	});

	function onuploaded(item: GalleryItem) {
		if (!items.some((i) => i.id === item.id)) items = [item, ...items];
	}

	async function like(item: GalleryItem) {
		if (data.mode !== 'guest') return;
		const target = items.find((i) => i.id === item.id);
		if (!target) return;
		// Optimistisch umschalten
		target.likedByMe = !target.likedByMe;
		target.likeCount += target.likedByMe ? 1 : -1;
		try {
			const res = await fetch(`/${party.slug}/like`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: item.id }) });
			if (!res.ok) throw new Error();
			const r = await res.json();
			target.likedByMe = r.liked;
			target.likeCount = r.likeCount;
		} catch {
			target.likedByMe = !target.likedByMe;
			target.likeCount += target.likedByMe ? 1 : -1;
		}
	}

	async function remove(item: GalleryItem) {
		if (!confirm('Diesen Upload wirklich löschen?')) return;
		const body = new FormData();
		body.set('id', item.id);
		const res = await fetch('?/deleteOwn', { method: 'POST', body, headers: { 'x-sveltekit-action': 'true', accept: 'application/json' } });
		if (res.ok) {
			const i = items.findIndex((x) => x.id === item.id);
			items = items.filter((x) => x.id !== item.id);
			if (open !== null) open = items.length ? Math.min(i, items.length - 1) : null;
		}
	}

	async function more() {
		if (!nextBefore) return;
		loadingMore = true;
		const q = new URLSearchParams({ vor: nextBefore });
		if (data.mode === 'guest' && data.filter === 'meine') q.set('ansicht', 'meine');
		const res = await fetch(`/${party.slug}/feed?${q}`);
		if (res.ok) {
			const r = await res.json();
			const known = new Set(items.map((i) => i.id));
			items = [...items, ...r.items.filter((x: GalleryItem) => !known.has(x.id))];
			nextBefore = r.nextBefore;
		}
		loadingMore = false;
	}

	const fmtDur = (s: number | null) => (s === null ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
</script>

<svelte:head>
	<title>{party.title}</title>
	<meta name="theme-color" content={party.design.colors.bg} />
</svelte:head>

<div class="party pattern-{party.design.pattern ?? 'none'}" style={designStyle(party.design)}>
	<PartyHeader title={party.title} subtitle={party.subtitle} eventDate={party.eventDate} design={party.design} />

	{#if data.mode === 'join'}
		<main class="join">
			<div class="card">
				<h2>Schön, dass du da bist!</h2>
				<p>Wie heißt du? Dein Name erscheint bei deinen Fotos und Videos, damit die Gastgeber wissen, von wem sie sind.</p>
				{#if form?.error}<div class="alert error" role="alert">{form.error}</div>{/if}
				<form method="POST" action="?/join" use:enhance>
					<label for="name" class="sr-only">Dein Name</label>
					<!-- svelte-ignore a11y_autofocus -->
					<input id="name" name="name" type="text" required minlength="2" maxlength={data.nameMax} autocomplete="name" placeholder="z.B. Tante Anna" autofocus />
					<button class="btn block">Zur Galerie</button>
				</form>
				<p class="hint">Keine Anmeldung nötig. Dein Name wird nur für diese Feier gespeichert.</p>
			</div>
		</main>
	{:else}
		<main class="wrap">
			<div class="bar">
				{#if data.mode === 'guest'}
					<nav class="tabs" aria-label="Ansicht">
						<a href="?" class:on={data.filter === 'alle'} data-sveltekit-noscroll>Alle</a>
						<a href="?ansicht=meine" class:on={data.filter === 'meine'} data-sveltekit-noscroll>Meine</a>
					</nav>
					{#if editingName}
						<form method="POST" action="?/rename" class="rename" use:enhance={() => async ({ update, result }) => { await update({ reset: false }); if (result.type === 'success') editingName = false; }}>
							<input name="name" type="text" value={data.me?.name} minlength="2" maxlength={data.nameMax} required aria-label="Neuer Name" />
							<button class="btn small">OK</button>
						</form>
					{:else}
						<button type="button" class="me" onclick={() => (editingName = true)}>👤 {data.me?.name} <span aria-hidden="true">✎</span><span class="sr-only">Namen ändern</span></button>
					{/if}
				{:else}
					<div class="preview-note">Vorschau als Organisator · Gäste sehen diese Ansicht nach dem Scan</div>
				{/if}
			</div>
			{#if form?.error && data.mode === 'guest'}<div class="alert error">{form.error}</div>{/if}

			{#if items.length === 0}
				<div class="empty">
					<div aria-hidden="true">📷</div>
					<p>{data.mode === 'guest' && data.filter === 'meine' ? 'Du hast noch nichts geteilt.' : 'Noch keine Fotos. Sei der oder die Erste!'}</p>
				</div>
			{:else}
				<ul class="grid">
					{#each items as m, i (m.id)}
						<li>
							<button type="button" class="tile" onclick={() => (open = i)} aria-label="{m.kind === 'video' ? 'Video' : 'Foto'} von {m.guestName} öffnen">
								{#if m.hasThumb}
									<img src="/{party.slug}/medien/{m.id}/thumb" alt="" loading="lazy" decoding="async" />
								{:else}
									<span class="ph">🎬</span>
								{/if}
								{#if m.kind === 'video'}<span class="vid">▶ {fmtDur(m.durationSec)}</span>{/if}
								<span class="cap"><span class="n">{m.guestName}</span>{#if m.likeCount}<span>♥ {m.likeCount}</span>{/if}</span>
							</button>
						</li>
					{/each}
				</ul>
				{#if nextBefore}
					<div class="more"><button class="btn secondary" type="button" onclick={more} disabled={loadingMore}>{loadingMore ? 'Lädt …' : 'Mehr anzeigen'}</button></div>
				{/if}
			{/if}
			<footer class="source"><a href={SOURCE_URL} rel="noopener" target="_blank">party-snaps · Quellcode</a></footer>
		</main>

		{#if data.mode === 'guest' && party.uploadsOpen}
			<Uploader slug={party.slug} maxImageMb={party.maxImageMb} maxVideoMb={party.maxVideoMb} {onuploaded} />
		{:else if data.mode === 'guest'}
			<div class="closed">Uploads sind geschlossen. Danke fürs Mitfeiern!</div>
		{/if}

		<Lightbox {items} bind:index={open} slug={party.slug} canLike={data.mode === 'guest'} onlike={like} ondelete={remove} />
	{/if}
</div>

<style>
	.source {
		margin: 32px 0 96px;
		font-size: 0.75rem;
		text-align: center;
		opacity: 0.6;
	}
	.source a {
		color: inherit;
	}
	.party {
		min-height: 100dvh;
		background: linear-gradient(180deg, var(--bg) 0%, var(--bg2) 100%);
		background-attachment: fixed;
		color: var(--text);
		font-family: var(--font-body);
		padding-bottom: 110px;
	}
	.pattern-dots {
		background-image: radial-gradient(color-mix(in srgb, var(--primary) 14%, transparent) 1.5px, transparent 1.5px), linear-gradient(180deg, var(--bg), var(--bg2));
		background-size: 22px 22px, 100% 100%;
	}
	.pattern-confetti {
		background-image:
			radial-gradient(circle at 10% 20%, color-mix(in srgb, var(--primary) 30%, transparent) 3px, transparent 4px),
			radial-gradient(circle at 70% 60%, color-mix(in srgb, var(--accent) 45%, transparent) 3px, transparent 4px),
			radial-gradient(circle at 40% 85%, color-mix(in srgb, var(--primary) 22%, transparent) 2px, transparent 3px),
			linear-gradient(180deg, var(--bg), var(--bg2));
		background-size: 90px 90px, 130px 130px, 70px 70px, 100% 100%;
	}
	.pattern-stars {
		background-image:
			radial-gradient(circle at 20% 30%, color-mix(in srgb, var(--primary) 55%, transparent) 1px, transparent 1.5px),
			radial-gradient(circle at 75% 70%, color-mix(in srgb, var(--text) 30%, transparent) 1px, transparent 1.5px),
			linear-gradient(180deg, var(--bg), var(--bg2));
		background-size: 60px 60px, 110px 110px, 100% 100%;
	}
	.pattern-hearts {
		background-image: radial-gradient(color-mix(in srgb, var(--primary) 12%, transparent) 2px, transparent 2.5px), linear-gradient(180deg, var(--bg), var(--bg2));
		background-size: 34px 34px, 100% 100%;
	}
	.pattern-waves {
		background-image: repeating-linear-gradient(135deg, color-mix(in srgb, var(--accent) 10%, transparent) 0 12px, transparent 12px 36px), linear-gradient(180deg, var(--bg), var(--bg2));
	}
	.card {
		background: var(--surface);
		border-radius: 18px;
		padding: 24px;
		box-shadow: 0 10px 40px rgb(0 0 0 / 10%);
	}
	.join {
		width: min(460px, 100% - 32px);
		margin: 8px auto 0;
		text-align: center;
	}
	.join h2 {
		font-family: var(--font-heading);
		font-weight: 400;
		font-size: 1.7rem;
	}
	.join input {
		font-size: 1.15rem;
		text-align: center;
		margin-bottom: 12px;
		min-height: 52px;
		background: var(--bg);
	}
	.wrap {
		width: min(1200px, 100% - 24px);
		margin-inline: auto;
	}
	.bar {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 10px;
		margin-bottom: 14px;
		flex-wrap: wrap;
	}
	.tabs {
		display: flex;
		background: color-mix(in srgb, var(--surface) 80%, transparent);
		border-radius: 999px;
		padding: 4px;
	}
	.tabs a {
		padding: 8px 16px;
		border-radius: 999px;
		color: var(--text);
		text-decoration: none;
		font-weight: 700;
	}
	.tabs a.on {
		background: var(--primary);
		color: var(--on-primary);
	}
	.me {
		background: color-mix(in srgb, var(--surface) 80%, transparent);
		color: var(--text);
		border: 0;
		border-radius: 999px;
		padding: 10px 16px;
		font-weight: 700;
		cursor: pointer;
		max-width: 60vw;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.rename {
		display: flex;
		gap: 6px;
	}
	.rename input {
		min-height: 38px;
		padding: 6px 12px;
		width: 180px;
	}
	.preview-note {
		background: color-mix(in srgb, var(--surface) 85%, transparent);
		padding: 8px 14px;
		border-radius: 999px;
		font-size: 0.9rem;
	}
	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
		gap: 10px;
	}
	.tile {
		position: relative;
		display: block;
		width: 100%;
		aspect-ratio: 1;
		border: 0;
		padding: 0;
		border-radius: 14px;
		overflow: hidden;
		cursor: pointer;
		background: color-mix(in srgb, var(--surface) 70%, transparent);
	}
	.tile img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: transform 0.3s;
	}
	.tile:hover img {
		transform: scale(1.03);
	}
	.ph {
		display: grid;
		place-items: center;
		height: 100%;
		font-size: 2.2rem;
	}
	.vid {
		position: absolute;
		top: 8px;
		right: 8px;
		background: rgb(0 0 0 / 60%);
		color: #fff;
		font-size: 0.78rem;
		font-weight: 700;
		padding: 3px 9px;
		border-radius: 999px;
	}
	.cap {
		position: absolute;
		inset: auto 0 0 0;
		display: flex;
		justify-content: space-between;
		gap: 8px;
		padding: 22px 10px 8px;
		background: linear-gradient(transparent, rgb(0 0 0 / 65%));
		color: #fff;
		font-size: 0.82rem;
		font-weight: 700;
		text-align: left;
	}
	.cap .n {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.empty {
		text-align: center;
		padding: 60px 16px;
		color: var(--muted);
	}
	.empty div {
		font-size: 3rem;
	}
	.more {
		text-align: center;
		margin-top: 20px;
	}
	.closed {
		position: fixed;
		bottom: max(16px, env(safe-area-inset-bottom));
		left: 50%;
		transform: translateX(-50%);
		background: var(--surface);
		padding: 10px 18px;
		border-radius: 999px;
		box-shadow: 0 6px 20px rgb(0 0 0 / 12%);
		font-weight: 700;
		white-space: nowrap;
	}
	@media (max-width: 640px) {
		.grid {
			grid-template-columns: repeat(3, 1fr);
			gap: 4px;
		}
		.tile {
			border-radius: 6px;
		}
		.cap {
			display: none;
		}
	}
</style>
