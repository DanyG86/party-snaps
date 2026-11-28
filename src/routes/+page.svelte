<svelte:head><title>party-snaps</title></svelte:head>

<main class="container landing">
	<div class="card">
		<div class="logo" aria-hidden="true">📸</div>
		<h1>party-snaps</h1>
		<p>Fotos und Videos einer Feier gemeinsam sammeln.</p>
		<p class="hint">Gäste gelangen ausschließlich über den QR-Code der Gastgeber zur Galerie.</p>
		<a class="btn secondary small" href="/login">Anmeldung für Organisatoren</a>
	</div>
</main>

<style>
	.landing {
		min-height: 100dvh;
		display: grid;
		place-items: center;
		max-width: 460px;
		text-align: center;
	}
	.logo {
		font-size: 3rem;
	}
</style>
