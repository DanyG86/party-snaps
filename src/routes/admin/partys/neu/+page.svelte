<script lang="ts">
	import { enhance } from '$app/forms';
	let { data, form } = $props();
	let invite = $state(false);
</script>

<svelte:head><title>Neue Party · party-snaps</title></svelte:head>

<a href="/admin" class="hint">← Zurück</a>
<h1>Neue Party anlegen</h1>

<form method="POST" use:enhance class="grid-2">
	<div class="card">
		{#if form?.error}<div class="alert error" role="alert">{form.error}</div>{/if}
		<h2>Grunddaten</h2>
		<div class="field">
			<label for="title">Titel <span class="hint">(kann der Organisator später ändern)</span></label>
			<input id="title" name="title" type="text" required maxlength="120" value={form?.title ?? ''} />
		</div>
		<div class="field">
			<label for="slug">Pfad in der Adresse</label>
			<input id="slug" name="slug" type="text" maxlength="40" value={form?.slug ?? data.suggestedSlug} />
			<div class="hint">Generisch halten, z.B. <code>{data.suggestedSlug}</code>. Der Pfad ist zugleich der Name des Medienordners und lässt sich später nicht ändern.</div>
		</div>
		<div class="row">
			<div class="field" style="flex:1">
				<label for="maxImageMb">Max. Bildgröße (MB)</label>
				<input id="maxImageMb" name="maxImageMb" type="number" min="1" max="500" value="50" />
			</div>
			<div class="field" style="flex:1">
				<label for="maxVideoMb">Max. Videogröße (MB)</label>
				<input id="maxVideoMb" name="maxVideoMb" type="number" min="1" max="4096" value="300" />
			</div>
		</div>
	</div>

	<div class="card">
		<h2>Organisation</h2>
		{#if data.organizers.length}
			<fieldset class="field">
				<legend class="hint">Bestehende Benutzer zuweisen</legend>
				{#each data.organizers as o (o.id)}
					<label class="check"><input type="checkbox" name="organizers" value={o.id} /> {o.displayName} <span class="hint">@{o.username}</span></label>
				{/each}
			</fieldset>
		{/if}
		<label class="check"><input type="checkbox" name="invite" bind:checked={invite} /> Neuen Organisator per Einladungslink einladen</label>
		{#if invite}
			<div class="field">
				<label for="inviteNote">Notiz zur Einladung <span class="hint">(z.B. Name)</span></label>
				<input id="inviteNote" name="inviteNote" type="text" maxlength="200" value={form?.inviteNote ?? ''} />
			</div>
			<p class="hint">Den Link bekommst du nach dem Anlegen angezeigt. Er ist 7 Tage gültig und nur einmal verwendbar.</p>
		{/if}
		<button class="btn block" style="margin-top:16px">Party anlegen</button>
	</div>
</form>

<style>
	fieldset {
		border: 0;
		padding: 0;
	}
	.check {
		display: flex;
		gap: 8px;
		align-items: center;
		font-weight: 500;
		padding: 6px 0;
	}
	.check input {
		width: 18px;
		height: 18px;
	}
	h2 {
		font-size: 1.1rem;
	}
</style>
