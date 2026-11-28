import {
	generateAuthenticationOptions,
	generateRegistrationOptions,
	verifyAuthenticationResponse,
	verifyRegistrationResponse,
	type AuthenticationResponseJSON,
	type AuthenticatorTransportFuture,
	type RegistrationResponseJSON
} from '@simplewebauthn/server';
import type { Cookies } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db, schema } from '../db';
import { randomToken } from '../crypto';
import { config } from '../env';
import type { User } from '../db/schema';

const CHALLENGE_COOKIE = 'ps_webauthn';
const CHALLENGE_TTL_MS = 5 * 60 * 1000;

/** Challenges liegen nur im Speicher; das Cookie enthält eine zufällige Referenz. */
const challenges = new Map<string, { challenge: string; userId?: string; expires: number }>();

function rp() {
	const url = new URL(config.origin);
	return { rpID: url.hostname, rpName: config.appName, origin: url.origin };
}

function storeChallenge(cookies: Cookies, challenge: string, userId?: string) {
	const ref = randomToken(16);
	challenges.set(ref, { challenge, userId, expires: Date.now() + CHALLENGE_TTL_MS });
	cookies.set(CHALLENGE_COOKIE, ref, { path: '/', httpOnly: true, sameSite: 'strict', maxAge: CHALLENGE_TTL_MS / 1000 });
	for (const [k, v] of challenges) if (v.expires < Date.now()) challenges.delete(k);
}

function takeChallenge(cookies: Cookies) {
	const ref = cookies.get(CHALLENGE_COOKIE);
	cookies.delete(CHALLENGE_COOKIE, { path: '/' });
	if (!ref) return null;
	const c = challenges.get(ref);
	challenges.delete(ref);
	if (!c || c.expires < Date.now()) return null;
	return c;
}

export async function registrationOptions(cookies: Cookies, user: User) {
	const existing = await db.select().from(schema.passkeys).where(eq(schema.passkeys.userId, user.id));
	const { rpID, rpName } = rp();
	const options = await generateRegistrationOptions({
		rpName,
		rpID,
		userName: user.username,
		userDisplayName: user.displayName,
		userID: new TextEncoder().encode(user.id),
		attestationType: 'none',
		excludeCredentials: existing.map((p) => ({ id: p.id, transports: (p.transports ?? undefined) as AuthenticatorTransportFuture[] | undefined })),
		authenticatorSelection: { residentKey: 'required', userVerification: 'required' }
	});
	storeChallenge(cookies, options.challenge, user.id);
	return options;
}

export async function verifyRegistration(cookies: Cookies, user: User, response: RegistrationResponseJSON, name: string) {
	const c = takeChallenge(cookies);
	if (!c || c.userId !== user.id) return { ok: false as const, error: 'Die Anfrage ist abgelaufen. Bitte erneut versuchen.' };
	const { rpID, origin } = rp();
	let verification;
	try {
		verification = await verifyRegistrationResponse({
			response,
			expectedChallenge: c.challenge,
			expectedOrigin: origin,
			expectedRPID: rpID,
			requireUserVerification: true
		});
	} catch {
		return { ok: false as const, error: 'Passkey konnte nicht verifiziert werden.' };
	}
	if (!verification.verified || !verification.registrationInfo) return { ok: false as const, error: 'Passkey konnte nicht verifiziert werden.' };
	const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
	await db.insert(schema.passkeys).values({
		id: credential.id,
		userId: user.id,
		publicKey: credential.publicKey,
		counter: credential.counter,
		transports: credential.transports ?? null,
		deviceType: credentialDeviceType,
		backedUp: credentialBackedUp,
		name: name.slice(0, 60) || 'Passkey'
	});
	return { ok: true as const };
}

/** Optionen für die passwortlose Anmeldung (discoverable credentials). */
export async function authenticationOptions(cookies: Cookies) {
	const { rpID } = rp();
	const options = await generateAuthenticationOptions({ rpID, userVerification: 'required' });
	storeChallenge(cookies, options.challenge);
	return options;
}

export async function verifyAuthentication(cookies: Cookies, response: AuthenticationResponseJSON) {
	const c = takeChallenge(cookies);
	if (!c) return null;
	const [pk] = await db.select().from(schema.passkeys).where(eq(schema.passkeys.id, response.id)).limit(1);
	if (!pk) return null;
	const { rpID, origin } = rp();
	try {
		const v = await verifyAuthenticationResponse({
			response,
			expectedChallenge: c.challenge,
			expectedOrigin: origin,
			expectedRPID: rpID,
			requireUserVerification: true,
			credential: {
				id: pk.id,
				publicKey: pk.publicKey as Uint8Array<ArrayBuffer>,
				counter: pk.counter,
				transports: (pk.transports ?? undefined) as AuthenticatorTransportFuture[] | undefined
			}
		});
		if (!v.verified) return null;
		await db
			.update(schema.passkeys)
			.set({ counter: v.authenticationInfo.newCounter, lastUsedAt: new Date() })
			.where(eq(schema.passkeys.id, pk.id));
		return pk.userId;
	} catch {
		return null;
	}
}
