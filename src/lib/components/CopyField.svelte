<script lang="ts">
	let { value }: { value: string } = $props();
	let copied = $state(false);
	async function copy() {
		try {
			await navigator.clipboard.writeText(value);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			/* Clipboard nicht verfügbar – Feld ist markierbar */
		}
	}
</script>

<div class="copy">
	<input type="text" readonly {value} onfocus={(e) => e.currentTarget.select()} aria-label="Link" />
	<button type="button" class="btn small" onclick={copy}>{copied ? 'Kopiert ✓' : 'Kopieren'}</button>
</div>

<style>
	.copy {
		display: flex;
		gap: 8px;
		align-items: center;
	}
	input {
		flex: 1;
		font-family: ui-monospace, monospace;
		font-size: 0.82rem;
	}
</style>
