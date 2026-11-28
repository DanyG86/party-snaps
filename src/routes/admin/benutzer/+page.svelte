<script lang="ts">
	import { enhance } from '$app/forms';
	import CopyField from '$lib/components/CopyField.svelte';
	import { formatDateTime } from '$lib/format';
	let { data, form } = $props();
</script>

<svelte:head><title>Benutzer · party-snaps</title></svelte:head>

<h1>Benutzer</h1>
{#if form?.ok}<div class="alert ok">{form.ok}</div>{/if}
{#if form?.error}<div class="alert error">{form.error}</div>{/if}

{#if data.inviteUrl}
	<div class="card invite">
		<h2>Neuer Einladungslink</h2>
		<p class="hint">Nur jetzt sichtbar. Gültig 7 Tage, einmal verwendbar.</p>
		<CopyField value={data.inviteUrl} />
	</div>
{/if}

<section class="card">
	<table class="responsive-table">
		<thead><tr><th>Name</th><th>Rolle</th><th>2. Faktor</th><th>Partys</th><th>Letzte Anmeldung</th><th></th></tr></thead>
		<tbody>
			{#each data.users as u (u.id)}
				<tr class:off={u.disabled}>
					<td data-label="Name"><strong>{u.displayName}</strong> <span class="hint">@{u.username}</span>{#if u.disabled} <span class="badge">gesperrt</span>{/if}</td>
					<td data-label="Rolle">
						{#if u.id === data.me.id}
							<span class="badge">{u.role === 'admin' ? 'Admin' : 'Organisator'}</span>
						{:else}
							<form method="POST" action="?/setRole" use:enhance>
								<input type="hidden" name="id" value={u.id} />
								<select name="role" onchange={(e) => e.currentTarget.form?.requestSubmit()} aria-label="Rolle von {u.displayName}">
									<option value="organizer" selected={u.role === 'organizer'}>Organisator</option>
									<option value="admin" selected={u.role === 'admin'}>Admin</option>
								</select>
							</form>
						{/if}
					</td>
					<td data-label="2. Faktor">
						{#if u.passkeys}<span class="badge">🔑 {u.passkeys}</span>{/if}
						{#if u.totpEnabled}<span class="badge">TOTP</span>{/if}
						{#if !u.passkeys && !u.totpEnabled}<span class="badge warn">fehlt</span>{/if}
					</td>
					<td data-label="Partys">{u.parties}</td>
					<td data-label="Letzte Anmeldung">{formatDateTime(u.lastLoginAt) || '—'}</td>
					<td data-label="">
						{#if u.id !== data.me.id}
							<details class="actions">
								<summary class="btn small secondary">Aktionen</summary>
								<div class="menu">
									<form method="POST" action="?/toggleDisabled" use:enhance><input type="hidden" name="id" value={u.id} /><button class="btn small secondary">{u.disabled ? 'Entsperren' : 'Sperren'}</button></form>
									<form method="POST" action="?/resetMfa" use:enhance={({ cancel }) => { if (!confirm('Alle Passkeys und TOTP dieses Benutzers entfernen?')) cancel(); }}><input type="hidden" name="id" value={u.id} /><button class="btn small secondary">2. Faktor zurücksetzen</button></form>
									<form method="POST" action="?/deleteUser" use:enhance={({ cancel }) => { if (!confirm(`${u.displayName} endgültig löschen?`)) cancel(); }}><input type="hidden" name="id" value={u.id} /><button class="btn small danger">Löschen</button></form>
								</div>
							</details>
						{/if}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</section>

<div class="grid-2" style="margin-top:20px">
	<section class="card">
		<h2>Einladen</h2>
		<form method="POST" action="?/invite" use:enhance>
			<div class="field">
				<label for="role">Rolle</label>
				<select id="role" name="role"><option value="organizer">Organisator</option><option value="admin">Admin</option></select>
			</div>
			<div class="field">
				<label for="partyId">Direkt Zugriff auf Party <span class="hint">(optional)</span></label>
				<select id="partyId" name="partyId">
					<option value="">— keine —</option>
					{#each data.parties as p (p.id)}<option value={p.id}>{p.title}</option>{/each}
				</select>
			</div>
			<div class="field">
				<label for="note">Notiz <span class="hint">(z.B. Name)</span></label>
				<input id="note" name="note" type="text" maxlength="200" />
			</div>
			<button class="btn">Einladungslink erzeugen</button>
		</form>
	</section>
	<section class="card">
		<h2>Offene Einladungen</h2>
		{#each data.invitations as i (i.id)}
			<div class="inv">
				<div>
					<strong>{i.note || 'Ohne Notiz'}</strong> <span class="badge">{i.role === 'admin' ? 'Admin' : 'Organisator'}</span>
					<div class="hint">{#if i.partyTitle}{i.partyTitle} · {/if}gültig bis {formatDateTime(i.expiresAt)}</div>
				</div>
				<form method="POST" action="?/revokeInvite" use:enhance><input type="hidden" name="id" value={i.id} /><button class="btn small secondary">Widerrufen</button></form>
			</div>
		{:else}
			<p class="hint">Keine offenen Einladungen.</p>
		{/each}
	</section>
</div>

<style>
	tr.off {
		opacity: 0.6;
	}
	.warn {
		background: color-mix(in srgb, var(--danger) 15%, transparent);
		color: var(--danger);
	}
	.actions {
		position: relative;
	}
	.actions summary {
		list-style: none;
	}
	.menu {
		position: absolute;
		right: 0;
		top: 110%;
		z-index: 5;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 10px;
		padding: 8px;
		display: grid;
		gap: 6px;
		box-shadow: var(--shadow);
		min-width: 200px;
	}
	.invite {
		margin-bottom: 20px;
		border-color: var(--primary);
	}
	.inv {
		display: flex;
		justify-content: space-between;
		gap: 10px;
		align-items: center;
		padding: 8px 0;
		border-bottom: 1px solid var(--border);
	}
	h2 {
		font-size: 1.1rem;
	}
</style>
