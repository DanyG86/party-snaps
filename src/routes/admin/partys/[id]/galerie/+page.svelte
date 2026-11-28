<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatDateTime } from '$lib/format';
	let { data, form } = $props();
	let selected = $state<string[]>([]);
	const base = $derived(`/${data.party.slug}/medien`);
</script>

<svelte:head><title>Galerie · {data.party.title}</title></svelte:head>

<a href="/admin/partys/{data.party.id}" class="hint">← {data.party.title}</a>
<div class="row head">
	<h1>Galerie verwalten</h1>
	<a class="btn" href="/admin/partys/{data.party.id}/download" download>⬇ Alle als ZIP</a>
</div>

{#if form?.ok}<div class="alert ok">{form.ok}</div>{/if}
{#if form?.error}<div class="alert error">{form.error}</div>{/if}

<div class="layout">
	<aside class="card guests">
		<h2>Gäste ({data.guests.length})</h2>
		<a class="guest" class:on={!data.filterGuest} href="?">Alle anzeigen</a>
		{#each data.guests as g (g.id)}
			<div class="guest" class:on={data.filterGuest === g.id}>
				<a href="?gast={g.id}">{g.name} <span class="badge">{g.uploads}</span>{#if g.blocked} <span class="badge blocked">gesperrt</span>{/if}</a>
				<details>
					<summary aria-label="Aktionen für {g.name}">⋯</summary>
					<div class="menu">
						<form method="POST" action="?/toggleBlock" use:enhance>
							<input type="hidden" name="guestId" value={g.id} />
							<button class="btn small secondary">{g.blocked ? 'Entsperren' : 'Sperren'}</button>
						</form>
						<form method="POST" action="?/deleteGuestMedia" use:enhance={({ cancel }) => { if (!confirm(`Alle Uploads von ${g.name} löschen?`)) cancel(); }}>
							<input type="hidden" name="guestId" value={g.id} />
							<button class="btn small danger">Alle Uploads löschen</button>
						</form>
					</div>
				</details>
			</div>
		{:else}
			<p class="hint">Noch keine Gäste.</p>
		{/each}
	</aside>

	<section>
		<form method="POST" action="?/deleteMedia" use:enhance={({ cancel }) => { if (!confirm(`${selected.length} Datei(en) löschen?`)) cancel(); return async ({ update }) => { await update(); selected = []; }; }}>
			<div class="row toolbar">
				<span class="hint">{data.gallery.items.length} angezeigt · {selected.length} ausgewählt</span>
				<button class="btn small danger" disabled={!selected.length}>Ausgewählte löschen</button>
			</div>
			<div class="grid">
				{#each data.gallery.items as m (m.id)}
					<label class="tile" class:sel={selected.includes(m.id)}>
						<input type="checkbox" name="id" value={m.id} bind:group={selected} />
						{#if m.hasThumb}
							<img src="{base}/{m.id}/thumb" alt="Upload von {m.guestName}" loading="lazy" />
						{:else}
							<div class="ph">🎬</div>
						{/if}
						{#if m.kind === 'video'}<span class="vid">▶</span>{/if}
						<span class="meta">{m.guestName} · ♥ {m.likeCount}<br /><small>{formatDateTime(m.createdAt)}</small></span>
						<a class="open" href="{base}/{m.id}/original" target="_blank" rel="noopener" aria-label="Original öffnen">↗</a>
					</label>
				{:else}
					<p class="hint">Keine Medien.</p>
				{/each}
			</div>
		</form>
		{#if data.gallery.nextBefore}
			<a class="btn secondary" href="?{data.filterGuest ? `gast=${data.filterGuest}&` : ''}vor={encodeURIComponent(data.gallery.nextBefore)}">Ältere anzeigen</a>
		{/if}
	</section>
</div>

<style>
	.head {
		justify-content: space-between;
		margin: 8px 0 16px;
	}
	.head h1 {
		margin: 0;
	}
	.layout {
		display: grid;
		grid-template-columns: 260px 1fr;
		gap: 20px;
		align-items: start;
	}
	.guests h2 {
		font-size: 1rem;
	}
	.guest {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 6px 8px;
		border-radius: 8px;
		text-decoration: none;
		color: inherit;
		position: relative;
	}
	.guest a {
		text-decoration: none;
		color: inherit;
		flex: 1;
	}
	.guest.on {
		background: var(--bg2);
	}
	.blocked {
		background: color-mix(in srgb, var(--danger) 15%, transparent);
		color: var(--danger);
	}
	details summary {
		cursor: pointer;
		list-style: none;
		padding: 0 6px;
	}
	.menu {
		position: absolute;
		right: 0;
		top: 100%;
		z-index: 5;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 10px;
		padding: 8px;
		display: grid;
		gap: 6px;
		box-shadow: var(--shadow);
	}
	.toolbar {
		justify-content: space-between;
		margin-bottom: 12px;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
		gap: 10px;
		margin-bottom: 16px;
	}
	.tile {
		position: relative;
		border-radius: 12px;
		overflow: hidden;
		background: var(--bg2);
		aspect-ratio: 1;
		cursor: pointer;
		margin: 0;
		border: 3px solid transparent;
	}
	.tile.sel {
		border-color: var(--danger);
	}
	.tile input {
		position: absolute;
		top: 8px;
		left: 8px;
		width: 20px;
		height: 20px;
		z-index: 2;
	}
	.tile img,
	.ph {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: grid;
		place-items: center;
		font-size: 2rem;
	}
	.vid {
		position: absolute;
		top: 8px;
		right: 8px;
		background: rgb(0 0 0 / 55%);
		color: #fff;
		border-radius: 999px;
		padding: 2px 8px;
		font-size: 0.8rem;
	}
	.meta {
		position: absolute;
		inset: auto 0 0 0;
		background: linear-gradient(transparent, rgb(0 0 0 / 70%));
		color: #fff;
		font-size: 0.78rem;
		padding: 18px 8px 6px;
		font-weight: 600;
	}
	.open {
		position: absolute;
		right: 6px;
		bottom: 6px;
		color: #fff;
		text-decoration: none;
		font-weight: 800;
		padding: 2px 6px;
	}
	@media (max-width: 760px) {
		.layout {
			grid-template-columns: 1fr;
		}
		.grid {
			grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
		}
	}
</style>
