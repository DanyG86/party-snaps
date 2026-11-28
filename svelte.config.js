import adapter from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),
	kit: {
		adapter: adapter({ out: 'build', precompress: true }),
		// Strikte Content-Security-Policy. SvelteKit ergänzt automatisch Nonces/Hashes
		// für seine eigenen Inline-Skripte.
		csp: {
			mode: 'auto',
			directives: {
				'default-src': ['self'],
				'script-src': ['self'],
				'style-src': ['self', 'unsafe-inline'],
				'img-src': ['self', 'data:', 'blob:'],
				'media-src': ['self', 'blob:'],
				'font-src': ['self', 'data:'],
				'connect-src': ['self'],
				'object-src': ['none'],
				'base-uri': ['none'],
				'form-action': ['self'],
				'frame-ancestors': ['none']
			}
		},
		// CSRF-Schutz für Formular-Posts (zusätzlich prüfen wir Origin in hooks.server.ts
		// für alle schreibenden Requests, auch fetch-Uploads).
		csrf: { trustedOrigins: [] }
	}
};

export default config;
