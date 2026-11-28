import { authenticator } from 'otplib';
import { eq } from 'drizzle-orm';
import QRCode from 'qrcode';
import { db, schema } from '../db';
import { decrypt, encrypt } from '../crypto';
import { config } from '../env';
import type { User } from '../db/schema';

authenticator.options = { window: 1, step: 30, digits: 6 };

export function newTotpSecret() {
	return authenticator.generateSecret(20);
}

export async function totpSetupData(username: string, secret: string) {
	const uri = authenticator.keyuri(username, config.appName, secret);
	const qrSvg = await QRCode.toString(uri, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
	return { uri, qrSvg, secret };
}

/** Prüft einen Code und gibt den verwendeten Zeitschritt zurück (oder null). */
export function checkTotp(code: string, secret: string): number | null {
	const clean = code.replace(/\s/g, '');
	if (!/^\d{6}$/.test(clean)) return null;
	const delta = authenticator.checkDelta(clean, secret);
	if (delta === null) return null;
	return Math.floor(Date.now() / 30_000) + delta;
}

/** Verifiziert den Code eines Benutzers inkl. Replay-Schutz. */
export async function verifyUserTotp(user: User, code: string): Promise<boolean> {
	if (!user.totpEnabled || !user.totpSecretEnc) return false;
	const step = checkTotp(code, decrypt(user.totpSecretEnc));
	if (step === null) return false;
	if (user.totpLastStep !== null && step <= user.totpLastStep) return false;
	await db.update(schema.users).set({ totpLastStep: step }).where(eq(schema.users.id, user.id));
	return true;
}

export function encryptSecret(secret: string) {
	return encrypt(secret);
}
