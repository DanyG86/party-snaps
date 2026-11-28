<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import AuthShell from '$lib/components/AuthShell.svelte';
	import { passkeyErrorMessage, passkeyLogin } from '$lib/passkey-client';

	let { data, form } = $props();
	let pkError = $state('');
	let busy = $state(false);

	async function withPasskey() {
		pkError = '';
		try {
			await goto(await passkeyLogin(), { invalidateAll: true });
		} catch (e) {
			pkError = passkeyErrorMessage(e);
		}
	}
</script>

<AuthShell title="Zweiter Faktor">
	{#if data.hasPasskey}
		<button class="btn block" type="button" onclick={withPasskey}>🔑 Mit Passkey bestätigen</button>
		{#if pkError}<div class="alert error" role="alert" style="margin-top:12px">{pkError}</div>{/if}
	{/if}
	{#if data.hasTotp}
		{#if data.hasPasskey}<p class="hint" style="text-align:center">oder Code aus der Authenticator-App</p>{/if}
		{#if form?.error}<div class="alert error" role="alert">{form.error}</div>{/if}
		<form method="POST" use:enhance={() => { busy = true; return async ({ update }) => { await update(); busy = false; }; }}>
			<input type="hidden" name="next" value={data.next} />
			<div class="field">
				<label for="code">6-stelliger Code</label>
				<input id="code" name="code" type="text" inputmode="numeric" pattern="[0-9 ]*" autocomplete="one-time-code" required maxlength="7" />
			</div>
			<button class="btn block secondary" disabled={busy}>Bestätigen</button>
		</form>
	{/if}
	<form method="POST" action="/logout" style="margin-top:16px"><button class="btn small secondary">Abbrechen</button></form>
</AuthShell>
