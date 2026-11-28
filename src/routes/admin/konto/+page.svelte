<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import { formatDateTime } from '$lib/format';
	import { browserSupportsWebAuthn, passkeyErrorMessage, passkeyRegister } from '$lib/passkey-client';

	let { data, form } = $props();
	let supported = $state(true);
	let pkName = $state('');
	let pkError = $state('');
	let pkOk = $state('');
	let busy = $state(false);

	onMount(() => (supported = browserSupportsWebAuthn()));

	const msg = (section: string) => (form && 'section' in form && form.section === section ? form : null);

	async function addPasskey() {
		pkError = '';
		pkOk = '';
		busy = true;
		try {
			await passkeyRegister(pkName || guessName());
			pkName = '';
			pkOk = 'Passkey hinzugefügt.';
			await invalidateAll();
		} catch (e) {
			pkError = passkeyErrorMessage(e);
		} finally {
			busy = false;
		}
	}

	function guessName() {
		const ua = navigator.userAgent;
		if (/iPhone|iPad/.test(ua)) return 'iPhone/iPad';
		if (/Android/.test(ua)) return 'Android';
		if (/Mac/.test(ua)) return 'Mac';
		if (/Windows/.test(ua)) return 'Windows';
		return 'Passkey';
	}
</script>

<svelte:head><title>Mein Konto · party-snaps</title></svelte:head>

<h1>Mein Konto</h1>
{#if data.mfaRequired && data.passkeys.length === 0 && !data.totpEnabled}
	<div class="alert error">Zum Schutz deines Kontos ist ein zweiter Faktor Pflicht. Empfohlen: <strong>Passkey</strong> (Face ID, Fingerabdruck, Windows Hello oder Sicherheitsschlüssel).</div>
{/if}

<div class="grid-2">
	<section class="card">
		<h2>🔑 Passkeys <span class="badge">empfohlen</span></h2>
		<p class="hint">Anmelden ohne Passwort, geschützt durch dein Gerät. Phishing-resistent.</p>
		{#if msg('passkeys')?.error}<div class="alert error">{msg('passkeys')?.error}</div>{/if}
		{#if msg('passkeys')?.ok}<div class="alert ok">{msg('passkeys')?.ok}</div>{/if}
		{#if pkError}<div class="alert error">{pkError}</div>{/if}
		{#if pkOk}<div class="alert ok">{pkOk}</div>{/if}
		<ul class="list">
			{#each data.passkeys as p (p.id)}
				<li>
					<div>
						<strong>{p.name}</strong>{#if p.backedUp} <span class="badge">synchronisiert</span>{/if}
						<div class="hint">Erstellt {formatDateTime(p.createdAt)}{#if p.lastUsedAt} · zuletzt {formatDateTime(p.lastUsedAt)}{/if}</div>
					</div>
					<form method="POST" action="?/deletePasskey" use:enhance={({ cancel }) => { if (!confirm(`Passkey „${p.name}“ entfernen?`)) cancel(); }}>
						<input type="hidden" name="id" value={p.id} />
						<button class="btn small secondary">Entfernen</button>
					</form>
				</li>
			{/each}
		</ul>
		{#if supported}
			<div class="row">
				<input type="text" bind:value={pkName} placeholder="Name, z.B. iPhone" maxlength="60" aria-label="Name des Passkeys" style="flex:1" />
				<button class="btn" type="button" onclick={addPasskey} disabled={busy}>Passkey hinzufügen</button>
			</div>
		{:else}
			<p class="hint">Dieser Browser unterstützt keine Passkeys.</p>
		{/if}
	</section>

	<section class="card">
		<h2>📱 Authenticator-App (TOTP)</h2>
		{#if msg('totp')?.error}<div class="alert error">{msg('totp')?.error}</div>{/if}
		{#if msg('totp')?.ok}<div class="alert ok">{msg('totp')?.ok}</div>{/if}
		{#if data.totpEnabled}
			<p>Aktiv.</p>
			<form method="POST" action="?/disableTotp" use:enhance={({ cancel }) => { if (!confirm('Authenticator-App entfernen?')) cancel(); }}>
				<button class="btn small secondary">Entfernen</button>
			</form>
		{:else if data.totpSetup}
			<ol class="hint">
				<li>QR-Code mit einer Authenticator-App scannen (z.B. Aegis, 2FAS, Google/Microsoft Authenticator).</li>
				<li>Den angezeigten 6-stelligen Code eingeben.</li>
			</ol>
			<div class="qr">{@html data.totpSetup.qrSvg}</div>
			<details><summary class="hint">Schlüssel manuell eingeben</summary><code class="secret">{data.totpSetup.secret}</code></details>
			<form method="POST" action="?/confirmTotp" use:enhance class="row" style="margin-top:12px">
				<input name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required placeholder="123456" aria-label="Code" style="flex:1" />
				<button class="btn">Aktivieren</button>
			</form>
		{:else}
			<p class="hint">Alternative oder zusätzlicher Faktor zum Passkey.</p>
			<form method="POST" action="?/startTotp" use:enhance><button class="btn secondary">Einrichten</button></form>
		{/if}
	</section>

	<section class="card">
		<h2>Passwort ändern</h2>
		{#if msg('password')?.error}<div class="alert error">{msg('password')?.error}</div>{/if}
		{#if msg('password')?.ok}<div class="alert ok">{msg('password')?.ok}</div>{/if}
		<form method="POST" action="?/password" use:enhance>
			<input type="text" name="username" autocomplete="username" value={data.me.username} hidden readonly />
			<div class="field"><label for="current">Aktuelles Passwort</label><input id="current" name="current" type="password" autocomplete="current-password" required /></div>
			<div class="field"><label for="next">Neues Passwort <span class="hint">(mind. 12 Zeichen)</span></label><input id="next" name="next" type="password" autocomplete="new-password" minlength="12" required /></div>
			<div class="field"><label for="next2">Wiederholen</label><input id="next2" name="next2" type="password" autocomplete="new-password" minlength="12" required /></div>
			<button class="btn secondary">Ändern</button>
		</form>
	</section>

	<section class="card">
		<h2>Sitzungen</h2>
		{#if msg('sessions')?.ok}<div class="alert ok">{msg('sessions')?.ok}</div>{/if}
		<p>Aktive Sitzungen: <strong>{data.sessions}</strong></p>
		<form method="POST" action="?/logoutOthers" use:enhance><button class="btn secondary small">Alle anderen abmelden</button></form>
	</section>
</div>

<style>
	h2 {
		font-size: 1.1rem;
	}
	.list {
		list-style: none;
		padding: 0;
		margin: 0 0 14px;
	}
	.list li {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 10px;
		padding: 8px 0;
		border-bottom: 1px solid var(--border);
	}
	.qr {
		background: #fff;
		padding: 8px;
		border-radius: 10px;
		max-width: 220px;
	}
	.qr :global(svg) {
		width: 100%;
		height: auto;
		display: block;
	}
	.secret {
		word-break: break-all;
		font-size: 0.9rem;
	}
</style>
