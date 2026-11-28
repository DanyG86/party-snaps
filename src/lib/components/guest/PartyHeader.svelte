<script lang="ts">
	import { formatDate } from '$lib/format';
	import type { Design } from '$lib/designs';
	let { title, subtitle, eventDate, design }: { title: string; subtitle: string | null; eventDate: string | null; design: Design } = $props();
</script>

<header class="party-header">
	<div class="orn" aria-hidden="true">{design.ornament}</div>
	<h1>{title}</h1>
	{#if subtitle}<p class="sub">{subtitle}</p>{/if}
	{#if eventDate}<p class="date">{formatDate(eventDate)}</p>{/if}
</header>

<style>
	.party-header {
		text-align: center;
		padding: 36px 16px 20px;
	}
	.orn {
		font-size: 2rem;
		color: var(--primary);
		line-height: 1;
		margin-bottom: 8px;
	}
	h1 {
		font-family: var(--font-heading);
		font-weight: 400;
		font-size: clamp(2rem, 7vw, 3.4rem);
		margin: 0;
		color: var(--text);
		overflow-wrap: anywhere;
	}
	.sub {
		margin: 6px 0 0;
		font-size: 1.1rem;
		color: var(--muted);
	}
	.date {
		display: inline-block;
		margin: 12px 0 0;
		padding: 4px 14px;
		border-radius: 999px;
		background: color-mix(in srgb, var(--primary) 14%, transparent);
		color: var(--primary);
		font-weight: 700;
		font-size: 0.9rem;
	}
</style>
