<script lang="ts">
	import { designStyle, type Design } from '$lib/designs';
	let { designs, value = $bindable(), name = 'designId' }: { designs: Design[]; value: string; name?: string } = $props();

	const categories = $derived([...new Set(designs.map((d) => d.category))]);
	let filter = $state('Alle');
	const shown = $derived(filter === 'Alle' ? designs : designs.filter((d) => d.category === filter));
</script>

<div class="filters" role="group" aria-label="Kategorie">
	{#each ['Alle', ...categories] as c (c)}
		<button type="button" class="chip" class:on={filter === c} onclick={() => (filter = c)}>{c}</button>
	{/each}
</div>

<div class="grid" role="radiogroup" aria-label="Design">
	{#each shown as d (d.id)}
		<label class="swatch" class:selected={value === d.id} style={designStyle(d)}>
			<input class="sr-only" type="radio" {name} value={d.id} bind:group={value} />
			<span class="preview">
				<span class="orn" aria-hidden="true">{d.ornament}</span>
				<span class="title">Unsere Feier</span>
				<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>
			</span>
			<span class="name">{d.name}<small>{d.category}</small></span>
		</label>
	{/each}
</div>
{#if !shown.some((d) => d.id === value)}
	<input type="hidden" {name} {value} />
{/if}

<style>
	.filters {
		display: flex;
		gap: 6px;
		overflow-x: auto;
		padding-bottom: 8px;
		margin-bottom: 8px;
	}
	.chip {
		border: 1px solid var(--border);
		background: var(--surface);
		border-radius: 999px;
		padding: 6px 12px;
		white-space: nowrap;
		cursor: pointer;
		font-size: 0.88rem;
	}
	.chip.on {
		background: var(--primary);
		color: var(--on-primary);
		border-color: transparent;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
		gap: 12px;
	}
	.swatch {
		cursor: pointer;
		border-radius: 14px;
		border: 2px solid transparent;
		padding: 4px;
		font-weight: 600;
		margin: 0;
	}
	.swatch.selected {
		border-color: #4f46e5;
		box-shadow: 0 0 0 3px rgb(79 70 229 / 20%);
	}
	.swatch:focus-within {
		outline: 3px solid rgb(79 70 229 / 45%);
	}
	.preview {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 4px;
		aspect-ratio: 4 / 3;
		border-radius: 10px;
		background: linear-gradient(160deg, var(--bg), var(--bg2));
		color: var(--text);
	}
	.orn {
		font-size: 1.3rem;
		color: var(--primary);
	}
	.title {
		font-family: var(--font-heading);
		font-size: 1.05rem;
	}
	.dots {
		display: flex;
		gap: 4px;
	}
	.dots i {
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: var(--primary);
	}
	.dots i:nth-child(2) {
		background: var(--accent);
	}
	.dots i:nth-child(3) {
		background: var(--surface);
		border: 1px solid var(--muted);
	}
	.name {
		display: block;
		padding: 6px 4px 2px;
		font-size: 0.88rem;
		color: #1c1c22;
		font-family: system-ui, sans-serif;
	}
	.name small {
		display: block;
		color: #6b6b78;
		font-weight: 400;
	}
</style>
