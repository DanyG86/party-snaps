<script lang="ts">
	import { uploadFile, type UploadJob } from '$lib/upload-client';
	import type { GalleryItem } from '$lib/types';

	let { slug, maxImageMb, maxVideoMb, onuploaded }: { slug: string; maxImageMb: number; maxVideoMb: number; onuploaded: (item: GalleryItem) => void } = $props();

	let jobs = $state<UploadJob[]>([]);
	let input: HTMLInputElement;
	const PARALLEL = 2;
	const active = $derived(jobs.filter((j) => j.status === 'wartet' || j.status === 'lädt' || j.status === 'verarbeitet').length);

	// Viele Browser (v.a. am Desktop) liefern für HEIC/MOV keinen MIME-Typ.
	// Der Server prüft den Inhalt ohnehin selbst, hier geht es nur um Limit und Vorschau.
	const IMAGE_EXT = /\.(jpe?g|png|gif|webp|heic|heif|avif)$/i;
	const VIDEO_EXT = /\.(mp4|m4v|mov|qt|webm|3gp)$/i;
	const PREVIEWABLE = /^image\/(jpeg|png|gif|webp|avif)$/;
	function kindOf(file: File): 'image' | 'video' | null {
		if (file.type.startsWith('video/') || VIDEO_EXT.test(file.name)) return 'video';
		if (file.type.startsWith('image/') || IMAGE_EXT.test(file.name)) return 'image';
		return null;
	}

	function pick() {
		input.click();
	}

	function add(files: FileList | null) {
		if (!files) return;
		for (const file of files) {
			const kind = kindOf(file);
			const isVideo = kind === 'video';
			const limit = (isVideo ? maxVideoMb : maxImageMb) * 1024 * 1024;
			const job: UploadJob = { id: crypto.randomUUID(), file, progress: 0, status: 'wartet' };
			if (!kind) {
				job.status = 'fehler';
				job.error = 'Nur Bilder und Videos.';
			} else if (file.size > limit) {
				job.status = 'fehler';
				job.error = `Zu groß (max. ${isVideo ? maxVideoMb : maxImageMb} MB).`;
			} else if (kind === 'image' && PREVIEWABLE.test(file.type)) {
				job.preview = URL.createObjectURL(file);
			}
			jobs.push(job);
		}
		input.value = '';
		pump();
	}

	function pump() {
		const running = jobs.filter((j) => j.status === 'lädt' || j.status === 'verarbeitet').length;
		const next = jobs.filter((j) => j.status === 'wartet').slice(0, Math.max(0, PARALLEL - running));
		for (const job of next) void run(job);
	}

	async function run(job: UploadJob) {
		const j = jobs.find((x) => x.id === job.id)!;
		j.status = 'lädt';
		try {
			const item = await uploadFile(slug, j, (p) => {
				j.progress = p;
				if (p >= 1) j.status = 'verarbeitet';
			});
			j.status = 'fertig';
			onuploaded(item);
			setTimeout(() => remove(j.id), 2500);
		} catch (e) {
			j.status = 'fehler';
			j.error = e instanceof Error ? e.message : 'Fehler';
		}
		pump();
	}

	function remove(id: string) {
		const j = jobs.find((x) => x.id === id);
		if (j?.preview) URL.revokeObjectURL(j.preview);
		jobs = jobs.filter((x) => x.id !== id);
	}
</script>

<input bind:this={input} class="sr-only" type="file" accept="image/*,video/*,.heic,.heif,.mov,.mp4,.m4v,.webm" multiple onchange={(e) => add(e.currentTarget.files)} tabindex="-1" aria-hidden="true" />

<button class="fab" type="button" onclick={pick} aria-label="Fotos oder Videos hochladen">
	<span aria-hidden="true">＋</span><span class="txt">Fotos & Videos teilen</span>
	{#if active}<span class="count">{active}</span>{/if}
</button>

{#if jobs.length}
	<div class="queue" role="status" aria-live="polite">
		{#each jobs as j (j.id)}
			<div class="job" class:err={j.status === 'fehler'} class:done={j.status === 'fertig'}>
				<div class="thumb">
					{#if j.preview}<img src={j.preview} alt="" />{:else}<span>{kindOf(j.file) === 'video' ? '🎬' : '🖼'}</span>{/if}
				</div>
				<div class="body">
					<div class="name">{j.file.name}</div>
					{#if j.status === 'fehler'}
						<div class="msg">{j.error}</div>
					{:else if j.status === 'verarbeitet'}
						<div class="msg">Wird verarbeitet …</div>
					{:else if j.status === 'fertig'}
						<div class="msg">Fertig ✓</div>
					{:else}
						<div class="bar"><i style="width:{Math.round(j.progress * 100)}%"></i></div>
					{/if}
				</div>
				{#if j.status === 'fehler'}<button class="x" type="button" onclick={() => remove(j.id)} aria-label="Entfernen">✕</button>{/if}
			</div>
		{/each}
	</div>
{/if}

<style>
	.fab {
		position: fixed;
		right: max(16px, env(safe-area-inset-right));
		bottom: max(16px, env(safe-area-inset-bottom));
		z-index: 30;
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 14px 22px;
		border: 0;
		border-radius: 999px;
		background: var(--primary);
		color: var(--on-primary);
		font-weight: 800;
		font-size: 1.05rem;
		box-shadow: 0 8px 28px color-mix(in srgb, var(--primary) 45%, transparent);
		cursor: pointer;
	}
	.fab span[aria-hidden] {
		font-size: 1.5rem;
		line-height: 1;
	}
	.count {
		background: var(--on-primary);
		color: var(--primary);
		border-radius: 999px;
		min-width: 24px;
		padding: 0 6px;
		font-size: 0.85rem;
	}
	.queue {
		position: fixed;
		right: max(16px, env(safe-area-inset-right));
		bottom: calc(84px + env(safe-area-inset-bottom));
		z-index: 29;
		width: min(360px, calc(100vw - 32px));
		max-height: 50vh;
		overflow: auto;
		display: grid;
		gap: 8px;
	}
	.job {
		display: flex;
		gap: 10px;
		align-items: center;
		background: var(--surface);
		color: var(--text);
		border-radius: 12px;
		padding: 8px;
		box-shadow: 0 4px 18px rgb(0 0 0 / 15%);
	}
	.job.err {
		outline: 2px solid #c0392b;
	}
	.thumb {
		width: 44px;
		height: 44px;
		border-radius: 8px;
		overflow: hidden;
		background: var(--bg2);
		display: grid;
		place-items: center;
		flex-shrink: 0;
	}
	.thumb img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.body {
		flex: 1;
		min-width: 0;
	}
	.name {
		font-size: 0.85rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.msg {
		font-size: 0.8rem;
		color: var(--muted);
	}
	.err .msg {
		color: #c0392b;
	}
	.bar {
		height: 6px;
		background: var(--bg2);
		border-radius: 999px;
		overflow: hidden;
		margin-top: 4px;
	}
	.bar i {
		display: block;
		height: 100%;
		background: var(--primary);
		transition: width 0.2s;
	}
	.x {
		border: 0;
		background: none;
		cursor: pointer;
		color: var(--muted);
		font-size: 1rem;
	}
	@media (max-width: 480px) {
		.fab {
			left: 16px;
			right: 16px;
			justify-content: center;
		}
	}
</style>
