<script lang="ts">
	import type { Snippet } from 'svelte';
	let { title, children }: { title: string; children: Snippet } = $props();
</script>

<svelte:head><title>{title} · party-snaps</title></svelte:head>

<main class="shell">
	<div class="card">
		<div class="brand"><span aria-hidden="true">📸</span> party-snaps</div>
		<h1>{title}</h1>
		{@render children()}
	</div>
</main>

<style>
	.shell {
		min-height: 100dvh;
		display: grid;
		place-items: center;
		padding: 24px 16px;
	}
	.card {
		width: min(440px, 100%);
	}
	.brand {
		font-weight: 800;
		color: var(--primary);
		margin-bottom: 12px;
	}
	h1 {
		font-size: 1.5rem;
	}
</style>
