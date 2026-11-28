import { env as kitEnv } from '$env/dynamic/private';
import { building } from '$app/environment';

// Fallback auf process.env (z.B. in Tests oder Skripten außerhalb von SvelteKit).
const env = new Proxy({} as Record<string, string | undefined>, {
	get: (_t, k: string) => kitEnv[k] ?? process.env[k]
});

function required(name: string): string {
	const v = env[name];
	if (!v && !building) throw new Error(`Umgebungsvariable ${name} fehlt`);
	return v ?? '';
}

/** Zentral validierte Konfiguration. Wird lazy gelesen, damit `vite build` ohne .env läuft. */
export const config = {
	get databaseUrl() {
		return required('DATABASE_URL');
	},
	/** Öffentliche Basis-URL aus SITE_URL, z.B. https://party-snaps.example.de */
	get origin() {
		const raw = env.SITE_URL ?? env.ORIGIN ?? 'http://localhost:5173';
		return new URL(raw).origin;
	},
	/** Einmal-Token für die Ersteinrichtung des ersten Admins. */
	get setupToken() {
		return env.SETUP_TOKEN ?? '';
	},
	get appSecret() {
		const s = required('APP_SECRET');
		if (!building && s.length < 32) throw new Error('APP_SECRET muss mindestens 32 Zeichen haben');
		return s;
	},
	get mediaDir() {
		return env.MEDIA_DIR ?? './data/media';
	},
	get appName() {
		return env.APP_NAME ?? 'party-snaps';
	}
};
