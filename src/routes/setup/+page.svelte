<script lang="ts">
	import { enhance } from '$app/forms';
	import AuthShell from '$lib/components/AuthShell.svelte';
	let { data, form } = $props();
	let busy = $state(false);
</script>

<AuthShell title="Ersteinrichtung">
	<p class="hint">Lege den ersten Administrator an. Danach ist diese Seite gesperrt.</p>
	{#if !data.tokenConfigured}
		<div class="alert error">
			In der <code>.env</code> ist kein <code>SETUP_TOKEN</code> (mind. 16 Zeichen) gesetzt. Bitte eintragen und den Stack neu starten.
		</div>
	{/if}
	{#if form?.error}<div class="alert error" role="alert">{form.error}</div>{/if}
	<form method="POST" use:enhance={() => { busy = true; return async ({ update }) => { await update({ reset: false }); busy = false; }; }}>
		<div class="field">
			<label for="setupToken">Setup-Token aus der .env</label>
			<input id="setupToken" name="setupToken" type="password" required autocomplete="off" />
		</div>
		<div class="field">
			<label for="username">Benutzername</label>
			<input id="username" name="username" type="text" required autocomplete="username" value={form?.username ?? ''} />
		</div>
		<div class="field">
			<label for="displayName">Anzeigename</label>
			<input id="displayName" name="displayName" type="text" required value={form?.displayName ?? ''} />
		</div>
		<div class="field">
			<label for="password">Passwort <span class="hint">(mind. 12 Zeichen)</span></label>
			<input id="password" name="password" type="password" required minlength="12" autocomplete="new-password" />
		</div>
		<div class="field">
			<label for="password2">Passwort wiederholen</label>
			<input id="password2" name="password2" type="password" required minlength="12" autocomplete="new-password" />
		</div>
		<button class="btn block" disabled={busy || !data.tokenConfigured}>Admin anlegen</button>
	</form>
	<p class="hint">Im nächsten Schritt richtest du einen Passkey oder eine Authenticator-App ein.</p>
</AuthShell>
