import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [sveltekit()],
	test: {
		include: ['src/**/*.test.ts'],
		env: { APP_SECRET: 'test-secret-test-secret-test-secret-1234', MEDIA_DIR: './data/test-media' }
	}
});
