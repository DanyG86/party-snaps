<script lang="ts">
	import { page } from '$app/state';
</script>

<svelte:head><title>Hinweis</title></svelte:head>

<main class="container center">
	<div class="card">
		<h1>{page.status === 404 ? 'Nicht gefunden' : 'Hoppla'}</h1>
		<p>{page.error?.message ?? 'Es ist ein Fehler aufgetreten.'}</p>
		{#if page.status === 404}
			<p class="hint">Zur Galerie einer Feier gelangst du nur über den QR-Code der Gastgeber.</p>
		{/if}
	</div>
</main>

<style>
	.center {
		min-height: 100dvh;
		display: grid;
		place-items: center;
		max-width: 520px;
	}
</style>
