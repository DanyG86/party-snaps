import { env as kitEnv } from '$env/dynamic/private';
import { building } from '$app/environment';
import { randomBytes } from 'node:crypto';

let generatedSetupToken: string | undefined;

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
	/**
	 * Anzeige-Version aus dem Image (APP_VERSION/APP_REVISION, gesetzt beim Build):
	 * "v1.2.3" für Releases, sonst z.B. "edge · 1a2b3c4" oder "dev".
	 */
	get version() {
		const v = env.APP_VERSION || 'dev';
		const rev = (env.APP_REVISION ?? '').slice(0, 7);
		if (/^\d+\.\d+\.\d+/.test(v)) return `v${v}`;
		return rev ? `${v} · ${rev}` : v;
	},
	get databaseUrl() {
		return required('DATABASE_URL');
	},
	/** Öffentliche Basis-URL aus SITE_URL, z.B. https://party-snaps.example.de */
	get origin() {
		const raw = env.SITE_URL ?? env.ORIGIN ?? 'http://localhost:5173';
		return new URL(raw).origin;
	},
	/**
	 * Einmal-Token für die Ersteinrichtung des ersten Admins. Ist SETUP_TOKEN nicht
	 * (ausreichend lang) gesetzt, erzeugt die App beim Start einen zufälligen Token und
	 * schreibt ihn ins Container-Log (siehe hooks.server.ts).
	 */
	get setupToken() {
		const fromEnv = (env.SETUP_TOKEN ?? '').trim();
		if (fromEnv.length >= 16) return fromEnv;
		generatedSetupToken ??= randomBytes(18).toString('base64url');
		return generatedSetupToken;
	},
	get setupTokenFromEnv() {
		return (env.SETUP_TOKEN ?? '').trim().length >= 16;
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
