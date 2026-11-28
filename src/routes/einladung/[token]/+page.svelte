<script lang="ts">
	import { enhance } from '$app/forms';
	import AuthShell from '$lib/components/AuthShell.svelte';
	let { data, form } = $props();
</script>

<AuthShell title="Willkommen!">
	<p>Du wurdest als <strong>{data.role === 'admin' ? 'Administrator' : 'Organisator'}</strong> eingeladen. Lege jetzt dein Konto an.</p>
	{#if form?.error}<div class="alert error" role="alert">{form.error}</div>{/if}
	<form method="POST" use:enhance={() => async ({ update }) => update({ reset: false })}>
		<div class="field"><label for="username">Benutzername</label><input id="username" name="username" type="text" required autocomplete="username" value={form?.username ?? ''} /></div>
		<div class="field"><label for="displayName">Anzeigename</label><input id="displayName" name="displayName" type="text" required value={form?.displayName ?? data.note ?? ''} /></div>
		<div class="field"><label for="password">Passwort <span class="hint">(mind. 12 Zeichen)</span></label><input id="password" name="password" type="password" required minlength="12" autocomplete="new-password" /></div>
		<div class="field"><label for="password2">Passwort wiederholen</label><input id="password2" name="password2" type="password" required minlength="12" autocomplete="new-password" /></div>
		<button class="btn block">Konto anlegen</button>
	</form>
	<p class="hint">Danach richtest du einen Passkey oder eine Authenticator-App ein.</p>
</AuthShell>
