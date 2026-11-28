<script lang="ts">
	import { formatDate } from '$lib/format';
	let { data } = $props();
</script>

<svelte:head><title>Partys · party-snaps</title></svelte:head>

<div class="row head">
	<h1>{data.me.role === 'admin' ? 'Alle Partys' : 'Meine Partys'}</h1>
	{#if data.me.role === 'admin'}<a class="btn" href="/admin/partys/neu">+ Neue Party</a>{/if}
</div>

{#if data.parties.length === 0}
	<div class="card empty">
		{#if data.me.role === 'admin'}
			<p>Noch keine Partys angelegt.</p>
		{:else}
			<p>Dir ist noch keine Party zugewiesen. Ein Administrator kann dir Zugriff geben.</p>
		{/if}
	</div>
{:else}
	<div class="list">
		{#each data.parties as p (p.id)}
			<a class="card party" href="/admin/partys/{p.id}">
				<div class="orn" aria-hidden="true">{p.ornament}</div>
				<div class="info">
					<h2>{p.title}</h2>
					<div class="hint">
						{#if p.eventDate}{formatDate(p.eventDate)} · {/if}{p.designName} · /{p.slug}
					</div>
					{#if data.me.role === 'admin'}
						<div class="hint">Organisation: {p.organizers.length ? p.organizers.join(', ') : '— noch niemand —'}</div>
					{/if}
				</div>
				<div class="stats">
					<span class="badge">{p.mediaCount} Medien</span>
					<span class="badge">{p.guestCount} Gäste</span>
				</div>
			</a>
		{/each}
	</div>
{/if}

<style>
	.head {
		justify-content: space-between;
		margin-bottom: 20px;
	}
	.head h1 {
		margin: 0;
	}
	.list {
		display: grid;
		gap: 12px;
	}
	.party {
		display: flex;
		gap: 16px;
		align-items: center;
		text-decoration: none;
		color: inherit;
		transition: transform 0.1s;
	}
	.party:hover {
		transform: translateY(-1px);
	}
	.party h2 {
		font-size: 1.15rem;
		margin: 0 0 4px;
	}
	.orn {
		font-size: 1.8rem;
		width: 48px;
		height: 48px;
		display: grid;
		place-items: center;
		background: var(--bg2);
		border-radius: 12px;
		flex-shrink: 0;
	}
	.info {
		flex: 1;
		min-width: 0;
	}
	.stats {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
		justify-content: flex-end;
	}
	.empty {
		text-align: center;
		color: var(--muted);
	}
	@media (max-width: 560px) {
		.party {
			flex-wrap: wrap;
		}
		.stats {
			justify-content: flex-start;
			flex-basis: 100%;
		}
	}
</style>
