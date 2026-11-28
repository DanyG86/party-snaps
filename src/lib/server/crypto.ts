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

// Schlüssel werden erst bei Bedarf abgeleitet (der Build läuft ohne APP_SECRET).
const keys: Record<string, Buffer> = {};
const key = (purpose: 'enc-v1' | 'mac-v1') => (keys[purpose] ??= deriveKey(purpose));

/** Vergleich in konstanter Zeit (gegen Timing-Angriffe). */
export function safeEqual(a: string | Buffer, b: string | Buffer): boolean {
	const x = Buffer.isBuffer(a) ? a : Buffer.from(a);
	const y = Buffer.isBuffer(b) ? b : Buffer.from(b);
	return x.length === y.length && timingSafeEqual(x, y);
}

/** AES-256-GCM. Ausgabe: v1.<iv>.<tag>.<ciphertext> (base64url). */
export function encrypt(plain: string): string {
	const iv = randomBytes(12);
	const cipher = createCipheriv('aes-256-gcm', key('enc-v1'), iv);
	const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
	return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), ct.toString('base64url')].join('.');
}

export function decrypt(payload: string): string {
	const [v, iv, tag, ct] = payload.split('.');
	if (v !== 'v1' || !iv || !tag || !ct) throw new Error('Ungültiges Chiffrat');
	const decipher = createDecipheriv('aes-256-gcm', key('enc-v1'), Buffer.from(iv, 'base64url'));
	decipher.setAuthTag(Buffer.from(tag, 'base64url'));
	return Buffer.concat([decipher.update(Buffer.from(ct, 'base64url')), decipher.final()]).toString('utf8');
}

/** Signierter, ablaufender Wert: <payload>.<exp>.<sig> */
export function sign(payload: string, ttlSeconds: number): string {
	const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
	const body = `${payload}.${exp}`;
	const sig = createHmac('sha256', key('mac-v1')).update(body).digest('base64url');
	return `${body}.${sig}`;
}

export function verifySigned(value: string | undefined): string | null {
	if (!value) return null;
	const i = value.lastIndexOf('.');
	if (i < 0) return null;
	const body = value.slice(0, i);
	const sig = Buffer.from(value.slice(i + 1), 'base64url');
	const expected = createHmac('sha256', key('mac-v1')).update(body).digest();
	if (!safeEqual(sig, expected)) return null;
	const j = body.lastIndexOf('.');
	const exp = Number(body.slice(j + 1));
	if (!Number.isFinite(exp) || exp < Date.now() / 1000) return null;
	return body.slice(0, j);
}
