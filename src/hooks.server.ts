import { error, redirect, type Handle, type ServerInit } from '@sveltejs/kit';
import { mkdir } from 'node:fs/promises';
import { count } from 'drizzle-orm';
import { building } from '$app/environment';
import { closeDb, db, runMigrations, schema } from '$lib/server/db';
import { config } from '$lib/server/env';
import { resumePendingVideos } from '$lib/server/media/transcode';
import { loadSession, purgeExpiredSessions, SESSION_COOKIE } from '$lib/server/auth/session';
import { mediaRoot, tmpDir } from '$lib/server/media/storage';
import { userHasMfa } from '$lib/server/auth/mfa';

export const init: ServerInit = async () => {
	if (building) return;
	// Konfiguration früh prüfen, damit Fehler beim Start statt bei der ersten Anfrage auffallen.
	void config.appSecret;
	void config.databaseUrl;
	void config.origin;
	console.log(`[party-snaps] Version ${config.version}`);
	await runMigrations();
	await mkdir(mediaRoot(), { recursive: true });
	await mkdir(tmpDir(), { recursive: true });
	const [{ n }] = await db.select({ n: count() }).from(schema.users);
	if (n === 0) {
		const hint = config.setupTokenFromEnv
			? 'Setup-Token: Wert von SETUP_TOKEN aus der .env'
			: `Setup-Token (gilt bis zum nächsten Neustart): ${config.setupToken}`;
		console.log(`\n[party-snaps] Noch kein Admin vorhanden. Ersteinrichtung unter ${config.origin}/setup\n[party-snaps] ${hint}\n`);
	}
	// Videos, deren H.264-Prüfung/Umwandlung noch aussteht (z.B. nach einem Update), nachholen.
	void resumePendingVideos().catch((err) => console.warn('[video] Nachholen fehlgeschlagen', err));
	setInterval(() => purgeExpiredSessions().catch(console.error), 60 * 60_000).unref();
	// adapter-node meldet das Herunterfahren (SIGTERM/SIGINT) über dieses Event.
	process.once('sveltekit:shutdown' as never, () => void closeDb());
};

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const MAX_FORM_BYTES = 1024 * 1024;

/** Pfade, die ohne zweiten Faktor bzw. vor der MFA-Einrichtung erreichbar sein müssen. */
const MFA_SETUP_ALLOWED = ['/admin/konto', '/api/konto/', '/logout'];

export const handle: Handle = async ({ event, resolve }) => {
	const { url, request } = event;

	// Origin-Prüfung für alle schreibenden Requests (zusätzlich zur Formular-CSRF-Prüfung
	// von SvelteKit, die z.B. fetch-Uploads mit Binär-Body nicht abdeckt).
	if (MUTATING.has(request.method)) {
		const origin = request.headers.get('origin');
		if (!origin || origin !== url.origin) error(403, 'Ungültige Herkunft der Anfrage');
		// Große Bodies nur am Upload-Endpunkt zulassen (der streamt auf die Platte).
		// Alles andere (Formulare, JSON) ist klein und wird im Speicher gelesen.
		const isUpload = event.route.id === '/[slug=slug]/upload';
		const len = Number(request.headers.get('content-length') ?? 0);
		if (!isUpload && (len > MAX_FORM_BYTES || (!request.headers.has('content-length') && request.body))) {
			error(413, 'Anfrage zu groß');
		}
	}

	event.locals.user = null;
	event.locals.session = null;
	event.locals.authenticated = false;
	event.locals.needsMfaSetup = false;

	if (event.cookies.get(SESSION_COOKIE)) {
		const loaded = await loadSession(event.cookies);
		if (loaded) {
			event.locals.user = loaded.user;
			event.locals.session = loaded.session;
			event.locals.authenticated = loaded.session.mfaVerified;
			if (loaded.session.mfaVerified) event.locals.needsMfaSetup = !(await userHasMfa(loaded.user.id, loaded.user));
		}
	}

	if (url.pathname.startsWith('/admin')) {
		if (!event.locals.user) redirect(303, `/login?next=${encodeURIComponent(url.pathname)}`);
		if (!event.locals.authenticated) redirect(303, '/login/2fa');
		if (event.locals.needsMfaSetup && !MFA_SETUP_ALLOWED.some((p) => url.pathname.startsWith(p))) {
			redirect(303, '/admin/konto?mfa=required');
		}
	}

	const response = await resolve(event);

	const h = response.headers;
	h.set('X-Content-Type-Options', 'nosniff');
	// same-origin: keine Referrer an fremde Seiten. ("no-referrer" würde bei Formular-POSTs
	// "Origin: null" erzeugen und damit die CSRF-Prüfung brechen.)
	h.set('Referrer-Policy', 'same-origin');
	h.set('X-Frame-Options', 'DENY');
	h.set('Cross-Origin-Opener-Policy', 'same-origin');
	h.set('Cross-Origin-Resource-Policy', 'same-origin');
	h.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()');
	h.set('X-Robots-Tag', 'noindex, nofollow');
	if (url.protocol === 'https:') h.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
	if (!h.has('Cache-Control') && !url.pathname.startsWith('/_app/')) h.set('Cache-Control', 'no-store');
	return response;
};
