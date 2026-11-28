<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import AuthShell from '$lib/components/AuthShell.svelte';
	import { browserSupportsWebAuthn, passkeyErrorMessage, passkeyLogin } from '$lib/passkey-client';

	let { data, form } = $props();
	let supported = $state(false);
	let pkError = $state('');
	let busy = $state(false);

	onMount(() => (supported = browserSupportsWebAuthn()));

	async function withPasskey() {
		pkError = '';
		busy = true;
		try {
			await goto(await passkeyLogin(), { invalidateAll: true });
		} catch (e) {
			pkError = passkeyErrorMessage(e);
		} finally {
			busy = false;
		}
	}
</script>

<AuthShell title="Anmelden">
	{#if supported}
		<button class="btn block" type="button" onclick={withPasskey} disabled={busy}>🔑 Mit Passkey anmelden</button>
		{#if pkError}<div class="alert error" role="alert" style="margin-top:12px">{pkError}</div>{/if}
		<div class="divider"><span>oder</span></div>
	{/if}
	{#if form?.error}<div class="alert error" role="alert">{form.error}</div>{/if}
	<form method="POST" use:enhance={() => { busy = true; return async ({ update }) => { await update({ reset: false }); busy = false; }; }}>
		<input type="hidden" name="next" value={data.next} />
		<div class="field">
			<label for="username">Benutzername</label>
			<input id="username" name="username" type="text" required autocomplete="username webauthn" value={form?.username ?? ''} />
		</div>
		<div class="field">
			<label for="password">Passwort</label>
			<input id="password" name="password" type="password" required autocomplete="current-password" />
		</div>
		<button class="btn block secondary" disabled={busy}>Weiter</button>
	</form>
</AuthShell>

<style>
	.divider {
		display: flex;
		align-items: center;
		gap: 10px;
		margin: 18px 0;
		color: var(--muted);
		font-size: 0.85rem;
	}
	.divider::before,
	.divider::after {
		content: '';
		flex: 1;
		height: 1px;
		background: var(--border);
	}
</style>
