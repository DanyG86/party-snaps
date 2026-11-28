import { fail } from '@sveltejs/kit';
import { and, asc, count, eq } from 'drizzle-orm';
import { db, schema } from '$lib/server/db';
import { requireUser } from '$lib/server/guards';
import { decrypt, encrypt } from '$lib/server/crypto';
import { checkTotp, newTotpSecret, totpSetupData } from '$lib/server/auth/totp';
import { hashPassword, passwordProblem, verifyPassword } from '$lib/server/auth/password';
import { destroyAllSessions } from '$lib/server/auth/session';
import { passkeyCount } from '$lib/server/auth/mfa';
import { audit } from '$lib/server/audit';
import { clientIp } from '$lib/server/auth/login';
import { str } from '$lib/server/validation';
import type { Actions, PageServerLoad } from './$types';

const TOTP_PENDING = 'ps_totp_setup';

/** Das Einrichtungs-Cookie gilt nur für den Benutzer, der die Einrichtung gestartet hat. */
function pendingSecret(value: string | undefined, userId: string): string | null {
	if (!value) return null;
	try {
		const plain = decrypt(value);
		return plain.startsWith(`${userId}:`) ? plain.slice(userId.length + 1) : null;
	} catch {
		return null;
	}
}

export const load: PageServerLoad = async ({ locals, cookies, url }) => {
	const user = requireUser(locals);
	const passkeys = await db
		.select({ id: schema.passkeys.id, name: schema.passkeys.name, createdAt: schema.passkeys.createdAt, lastUsedAt: schema.passkeys.lastUsedAt, backedUp: schema.passkeys.backedUp })
		.from(schema.passkeys)
		.where(eq(schema.passkeys.userId, user.id))
		.orderBy(asc(schema.passkeys.createdAt));
	const [{ sessions }] = await db.select({ sessions: count() }).from(schema.sessions).where(eq(schema.sessions.userId, user.id));

	let totpSetup: { qrSvg: string; secret: string } | null = null;
	const pending = pendingSecret(cookies.get(TOTP_PENDING), user.id);
	if (pending && !user.totpEnabled) {
		const { qrSvg, secret } = await totpSetupData(user.username, pending);
		totpSetup = { qrSvg, secret };
	} else if (cookies.get(TOTP_PENDING)) {
		cookies.delete(TOTP_PENDING, { path: '/admin/konto' });
	}
	return {
		passkeys,
		totpEnabled: user.totpEnabled,
		totpSetup,
		sessions,
		mfaRequired: url.searchParams.get('mfa') === 'required' || locals.needsMfaSetup
	};
};

async function factorCount(userId: string, totpEnabled: boolean) {
	return (await passkeyCount(userId)) + (totpEnabled ? 1 : 0);
}

export const actions: Actions = {
	startTotp: async ({ locals, cookies }) => {
		const user = requireUser(locals);
		if (user.totpEnabled) return fail(400, { section: 'totp', error: 'TOTP ist bereits aktiv.' });
		cookies.set(TOTP_PENDING, encrypt(`${user.id}:${newTotpSecret()}`), { path: '/admin/konto', httpOnly: true, sameSite: 'strict', maxAge: 600 });
		return { section: 'totp' };
	},

	confirmTotp: async (event) => {
		const user = requireUser(event.locals);
		const secret = pendingSecret(event.cookies.get(TOTP_PENDING), user.id);
		if (!secret) return fail(400, { section: 'totp', error: 'Einrichtung abgelaufen. Bitte neu starten.' });
		const code = str(await event.request.formData(), 'code', 10);
		const step = checkTotp(code, secret);
		if (step === null) return fail(400, { section: 'totp', error: 'Der Code stimmt nicht. Bitte Uhrzeit des Handys prüfen und erneut versuchen.' });
		await db.update(schema.users).set({ totpSecretEnc: encrypt(secret), totpEnabled: true, totpLastStep: step }).where(eq(schema.users.id, user.id));
		event.cookies.delete(TOTP_PENDING, { path: '/admin/konto' });
		await audit('totp.enabled', { userId: user.id, ip: clientIp(event) });
		return { section: 'totp', ok: 'Authenticator-App ist aktiv.' };
	},

	disableTotp: async (event) => {
		const user = requireUser(event.locals);
		if ((await factorCount(user.id, user.totpEnabled)) <= 1) return fail(400, { section: 'totp', error: 'Der letzte zweite Faktor kann nicht entfernt werden. Richte zuerst einen Passkey ein.' });
		await db.update(schema.users).set({ totpEnabled: false, totpSecretEnc: null, totpLastStep: null }).where(eq(schema.users.id, user.id));
		await audit('totp.disabled', { userId: user.id, ip: clientIp(event) });
		return { section: 'totp', ok: 'Authenticator-App entfernt.' };
	},

	deletePasskey: async (event) => {
		const user = requireUser(event.locals);
		const id = str(await event.request.formData(), 'id', 1024);
		if ((await factorCount(user.id, user.totpEnabled)) <= 1) return fail(400, { section: 'passkeys', error: 'Der letzte zweite Faktor kann nicht entfernt werden.' });
		await db.delete(schema.passkeys).where(and(eq(schema.passkeys.id, id), eq(schema.passkeys.userId, user.id)));
		await audit('passkey.deleted', { userId: user.id, ip: clientIp(event) });
		return { section: 'passkeys', ok: 'Passkey entfernt.' };
	},

	password: async (event) => {
		const user = requireUser(event.locals);
		const form = await event.request.formData();
		const current = String(form.get('current') ?? '');
		const next = String(form.get('next') ?? '');
		const next2 = String(form.get('next2') ?? '');
		if (!(await verifyPassword(user.passwordHash, current))) return fail(400, { section: 'password', error: 'Aktuelles Passwort ist falsch.' });
		const problem = passwordProblem(next, user.username);
		if (problem) return fail(400, { section: 'password', error: problem });
		if (next !== next2) return fail(400, { section: 'password', error: 'Die neuen Passwörter stimmen nicht überein.' });
		await db.update(schema.users).set({ passwordHash: await hashPassword(next) }).where(eq(schema.users.id, user.id));
		await destroyAllSessions(user.id, event.locals.session?.idHash);
		await audit('password.changed', { userId: user.id, ip: clientIp(event) });
		return { section: 'password', ok: 'Passwort geändert. Andere Sitzungen wurden abgemeldet.' };
	},

	logoutOthers: async (event) => {
		const user = requireUser(event.locals);
		await destroyAllSessions(user.id, event.locals.session?.idHash);
		return { section: 'sessions', ok: 'Alle anderen Sitzungen wurden beendet.' };
	}
};
