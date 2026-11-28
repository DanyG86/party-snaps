import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { config } from './env';

/** Kryptografisch zufälliger, URL-sicherer Token (Standard 32 Byte = 256 Bit). */
export function randomToken(bytes = 32): string {
	return randomBytes(bytes).toString('base64url');
}

export function sha256(value: string): string {
	return createHash('sha256').update(value).digest('base64url');
}

function deriveKey(purpose: string): Buffer {
	return Buffer.from(hkdfSync('sha256', config.appSecret, 'party-snaps', purpose, 32));
}

let encKey: Buffer | undefined;
let macKey: Buffer | undefined;

/** AES-256-GCM. Ausgabe: v1.<iv>.<tag>.<ciphertext> (base64url). */
export function encrypt(plain: string): string {
	encKey ??= deriveKey('enc-v1');
	const iv = randomBytes(12);
	const cipher = createCipheriv('aes-256-gcm', encKey, iv);
	const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
	return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), ct.toString('base64url')].join('.');
}

export function decrypt(payload: string): string {
	encKey ??= deriveKey('enc-v1');
	const [v, iv, tag, ct] = payload.split('.');
	if (v !== 'v1' || !iv || !tag || !ct) throw new Error('Ungültiges Chiffrat');
	const decipher = createDecipheriv('aes-256-gcm', encKey, Buffer.from(iv, 'base64url'));
	decipher.setAuthTag(Buffer.from(tag, 'base64url'));
	return Buffer.concat([decipher.update(Buffer.from(ct, 'base64url')), decipher.final()]).toString('utf8');
}

/** Signierter, ablaufender Wert: <payload>.<exp>.<sig> */
export function sign(payload: string, ttlSeconds: number): string {
	macKey ??= deriveKey('mac-v1');
	const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
	const body = `${payload}.${exp}`;
	const sig = createHmac('sha256', macKey).update(body).digest('base64url');
	return `${body}.${sig}`;
}

export function verifySigned(value: string | undefined): string | null {
	if (!value) return null;
	macKey ??= deriveKey('mac-v1');
	const i = value.lastIndexOf('.');
	if (i < 0) return null;
	const body = value.slice(0, i);
	const sig = Buffer.from(value.slice(i + 1), 'base64url');
	const expected = createHmac('sha256', macKey).update(body).digest();
	if (sig.length !== expected.length || !timingSafeEqual(sig, expected)) return null;
	const j = body.lastIndexOf('.');
	const exp = Number(body.slice(j + 1));
	if (!Number.isFinite(exp) || exp < Date.now() / 1000) return null;
	return body.slice(0, j);
}
