<script lang="ts">
	import { enhance } from '$app/forms';
	import DesignPicker from '$lib/components/DesignPicker.svelte';
	import CopyField from '$lib/components/CopyField.svelte';
	import { formatBytes } from '$lib/format';
	import '@fontsource/playfair-display/400.css';
	import '@fontsource/great-vibes/400.css';
	import '@fontsource/fredoka/400.css';
	import '@fontsource/cinzel/400.css';
	import '@fontsource/pacifico/400.css';

	let { data, form } = $props();
	const isAdmin = $derived(data.me.role === 'admin');
	// svelte-ignore state_referenced_locally
	let designId = $state(data.party.designId);
	const accessDate = $derived(data.party.accessUntil ? data.party.accessUntil.slice(0, 10) : '');

	const msg = (section: string) => (form && 'section' in form && form.section === section ? form : null);
</script>

<svelte:head><title>{data.party.title} · party-snaps</title></svelte:head>

<a href="/admin" class="hint">← Alle Partys</a>
<div class="row head">
	<div>
		<h1>{data.party.title}</h1>
		<div class="hint">/{data.party.slug} · {data.stats.media} Medien · {formatBytes(data.stats.bytes)} · {data.stats.guests} Gäste</div>
	</div>
	<div class="row">
		<a class="btn" href="/admin/partys/{data.party.id}/galerie">Galerie verwalten</a>
		<a class="btn secondary" href="/{data.party.slug}" target="_blank" rel="noopener">Gästeansicht</a>
	</div>
</div>

{#if data.inviteUrl}
	<div class="card invite">
		<h2>Einladungslink</h2>
		<p class="hint">Nur jetzt sichtbar. Sende ihn dem neuen Organisator über einen sicheren Kanal. Gültig 7 Tage, einmal verwendbar.</p>
		<CopyField value={data.inviteUrl} />
	</div>
{/if}

<div class="layout">
	<section class="card">
		<h2>Gestaltung</h2>
		{#if msg('settings')?.error}<div class="alert error">{msg('settings')?.error}</div>{/if}
		{#if msg('settings')?.ok}<div class="alert ok">{msg('settings')?.ok}</div>{/if}
		<form method="POST" action="?/settings" use:enhance={() => async ({ update }) => update({ reset: false })}>
			<div class="field">
				<label for="title">Überschrift</label>
				<input id="title" name="title" type="text" required maxlength="120" value={data.party.title} />
			</div>
			<div class="field">
				<label for="subtitle">Untertitel <span class="hint">(optional)</span></label>
				<input id="subtitle" name="subtitle" type="text" maxlength="200" value={data.party.subtitle ?? ''} placeholder="z.B. Wir sagen Ja!" />
			</div>
			<div class="field">
				<label for="eventDate">Datum der Feier <span class="hint">(optional)</span></label>
				<input id="eventDate" name="eventDate" type="date" value={data.party.eventDate ?? ''} />
			</div>
			<div class="field">
				<span class="label">Design</span>
				<DesignPicker designs={data.designs} bind:value={designId} />
			</div>
			<button class="btn">Speichern</button>
		</form>
	</section>

	<aside class="side">
		<section class="card">
			<h2>QR-Code für Gäste</h2>
			<div class="qr">{@html data.qrSvg}</div>
			<div class="row">
				<a class="btn small" href="/admin/partys/{data.party.id}/qr?format=png" download>PNG</a>
				<a class="btn small secondary" href="/admin/partys/{data.party.id}/qr?format=svg" download>SVG</a>
			</div>
			<details>
				<summary class="hint">Link anzeigen</summary>
				<CopyField value={data.guestUrl} />
				<p class="hint">Wer diesen Link hat, kommt in die Galerie. Teile ihn nur als QR-Code.</p>
			</details>
		</section>

		<section class="card">
			<h2>Zugang</h2>
			{#if msg('access')?.error}<div class="alert error">{msg('access')?.error}</div>{/if}
			{#if msg('access')?.ok}<div class="alert ok">{msg('access')?.ok}</div>{/if}
			<form method="POST" action="?/access" use:enhance={() => async ({ update }) => update({ reset: false })}>
				<label class="check"><input type="checkbox" name="uploadsOpen" checked={data.party.uploadsOpen} /> Uploads erlaubt</label>
				<div class="field">
					<label for="accessUntil">Gastzugang bis einschließlich <span class="hint">(leer = unbegrenzt)</span></label>
					<input id="accessUntil" name="accessUntil" type="date" value={accessDate} />
				</div>
				<button class="btn small">Speichern</button>
			</form>
			<hr />
			<form method="POST" action="?/rotateKey" use:enhance={({ cancel }) => { if (!confirm('Neuen QR-Code erzeugen? Der alte Code funktioniert danach nicht mehr. Bereits eingetragene Gäste behalten Zugriff.')) cancel(); }}>
				<button class="btn small secondary">Neuen QR-Code erzeugen</button>
			</form>
			<form method="POST" action="?/endGuestSessions" use:enhance={({ cancel }) => { if (!confirm('Alle Gäste abmelden? Sie brauchen danach den aktuellen QR-Code.')) cancel(); }} style="margin-top:8px">
				<button class="btn small secondary">Alle Gäste abmelden</button>
			</form>
		</section>

		{#if isAdmin}
			<section class="card">
				<h2>Upload-Limits</h2>
				{#if msg('limits')?.error}<div class="alert error">{msg('limits')?.error}</div>{/if}
				{#if msg('limits')?.ok}<div class="alert ok">{msg('limits')?.ok}</div>{/if}
				<form method="POST" action="?/limits" use:enhance={() => async ({ update }) => update({ reset: false })}>
					<div class="row">
						<div class="field" style="flex:1"><label for="maxImageMb">Bilder (MB)</label><input id="maxImageMb" name="maxImageMb" type="number" min="1" max="500" value={data.party.maxImageMb} /></div>
						<div class="field" style="flex:1"><label for="maxVideoMb">Videos (MB)</label><input id="maxVideoMb" name="maxVideoMb" type="number" min="1" max="4096" value={data.party.maxVideoMb} /></div>
					</div>
					<button class="btn small">Speichern</button>
				</form>
			</section>

			<section class="card">
				<h2>Organisation</h2>
				{#if msg('org')?.error}<div class="alert error">{msg('org')?.error}</div>{/if}
				{#if msg('org')?.ok}<div class="alert ok">{msg('org')?.ok}</div>{/if}
				<ul class="orgs">
					{#each data.organizers as o (o.id)}
						<li>
							<span>{o.displayName} <span class="hint">@{o.username}</span></span>
							<form method="POST" action="?/removeOrganizer" use:enhance>
								<input type="hidden" name="userId" value={o.id} />
								<button class="btn small secondary" aria-label="{o.displayName} entfernen">Entfernen</button>
							</form>
						</li>
					{:else}
						<li class="hint">Noch kein Organisator zugewiesen.</li>
					{/each}
				</ul>
				{#if data.candidates.length}
					<form method="POST" action="?/addOrganizer" use:enhance class="row">
						<select name="userId" aria-label="Benutzer" style="flex:1">
							{#each data.candidates as c (c.id)}<option value={c.id}>{c.displayName} (@{c.username})</option>{/each}
						</select>
						<button class="btn small">Hinzufügen</button>
					</form>
				{/if}
				<form method="POST" action="?/inviteOrganizer" use:enhance class="row" style="margin-top:10px">
					<input name="note" type="text" placeholder="Notiz, z.B. Name" aria-label="Notiz zur Einladung" style="flex:1" maxlength="200" />
					<button class="btn small secondary">Einladen</button>
				</form>
			</section>

			<section class="card danger-zone">
				<h2>Party löschen</h2>
				<p class="hint">Löscht die Party, alle Gäste, Likes und alle Dateien im Ordner <code>{data.party.slug}</code> unwiderruflich.</p>
				{#if msg('danger')?.error}<div class="alert error">{msg('danger')?.error}</div>{/if}
				<form method="POST" action="?/deleteParty" use:enhance class="row">
					<input name="confirm" type="text" placeholder={data.party.slug} aria-label="Pfad zur Bestätigung" style="flex:1" autocomplete="off" />
					<button class="btn small danger">Endgültig löschen</button>
				</form>
			</section>
		{/if}
	</aside>
</div>

<style>
	.head {
		justify-content: space-between;
		margin: 8px 0 20px;
	}
	.head h1 {
		margin: 0;
	}
	.layout {
		display: grid;
		grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
		gap: 20px;
		align-items: start;
	}
	.side {
		display: grid;
		gap: 20px;
	}
	h2 {
		font-size: 1.1rem;
	}
	.label {
		display: block;
		font-weight: 600;
		font-size: 0.92rem;
		margin-bottom: 6px;
	}
	.qr {
		background: #fff;
		border-radius: 10px;
		padding: 8px;
		max-width: 260px;
		margin: 0 auto 12px;
	}
	.qr :global(svg) {
		width: 100%;
		height: auto;
		display: block;
	}
	.check {
		display: flex;
		gap: 8px;
		align-items: center;
		font-weight: 500;
		margin-bottom: 10px;
	}
	.check input {
		width: 18px;
		height: 18px;
	}
	hr {
		border: 0;
		border-top: 1px solid var(--border);
		margin: 16px 0;
	}
	details {
		margin-top: 12px;
	}
	.orgs {
		list-style: none;
		padding: 0;
		margin: 0 0 12px;
	}
	.orgs li {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		padding: 6px 0;
		border-bottom: 1px solid var(--border);
	}
	.invite {
		margin-bottom: 20px;
		border-color: var(--primary);
	}
	.danger-zone {
		border-color: color-mix(in srgb, var(--danger) 40%, transparent);
	}
	@media (max-width: 900px) {
		.layout {
			grid-template-columns: 1fr;
		}
	}
</style>
