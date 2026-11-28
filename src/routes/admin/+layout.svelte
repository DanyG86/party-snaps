<script lang="ts">
	import { SOURCE_URL } from '$lib/source';
	import { page } from '$app/state';
	let { data, children } = $props();

	const links = $derived([
		{ href: '/admin', label: 'Partys', show: true },
		{ href: '/admin/benutzer', label: 'Benutzer', show: data.me.role === 'admin' },
		{ href: '/admin/konto', label: 'Mein Konto', show: true }
	]);
	const active = (href: string) => (href === '/admin' ? page.url.pathname === '/admin' || page.url.pathname.startsWith('/admin/partys') : page.url.pathname.startsWith(href));
</script>

<header class="topbar">
	<div class="container bar">
		<a class="brand" href="/admin"><span aria-hidden="true">📸</span> party-snaps</a>
		<nav aria-label="Hauptnavigation">
			{#each links.filter((l) => l.show) as l (l.href)}
				<a href={l.href} class:active={active(l.href)} aria-current={active(l.href) ? 'page' : undefined}>{l.label}</a>
			{/each}
		</nav>
		<div class="me">
			<span class="who">{data.me.displayName} <span class="badge">{data.me.role === 'admin' ? 'Admin' : 'Organisator'}</span></span>
			<form method="POST" action="/logout"><button class="btn small secondary">Abmelden</button></form>
		</div>
	</div>
</header>

{#if data.needsMfaSetup}
	<div class="container"><div class="alert error" style="margin-top:16px">Bitte richte zuerst einen Passkey oder eine Authenticator-App ein. Erst danach ist das Backend nutzbar.</div></div>
{/if}

<main class="container content">
	{@render children()}
</main>

<footer class="container source"><a href={SOURCE_URL} rel="noopener" target="_blank">party-snaps {data.version} · Quellcode</a></footer>

<style>
	.source {
		padding: 24px 16px 32px;
		font-size: 0.8rem;
		text-align: center;
	}
	.source a {
		color: var(--muted);
	}
	.topbar {
		background: var(--surface);
		border-bottom: 1px solid var(--border);
		position: sticky;
		top: 0;
		z-index: 10;
	}
	.bar {
		display: flex;
		align-items: center;
		gap: 20px;
		min-height: 60px;
		flex-wrap: wrap;
	}
	.brand {
		font-weight: 800;
		text-decoration: none;
	}
	nav {
		display: flex;
		gap: 4px;
		flex: 1;
	}
	nav a {
		padding: 8px 12px;
		border-radius: 999px;
		text-decoration: none;
		color: var(--text);
		font-weight: 600;
		white-space: nowrap;
	}
	nav a.active {
		background: var(--bg2);
		color: var(--primary);
	}
	.me {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.content {
		padding-block: 24px 64px;
	}
	@media (max-width: 720px) {
		.bar {
			gap: 8px;
			padding-block: 8px;
		}
		.brand {
			flex: 1;
		}
		nav {
			order: 3;
			flex-basis: 100%;
			overflow-x: auto;
		}
		.who {
			display: none;
		}
	}
</style>
