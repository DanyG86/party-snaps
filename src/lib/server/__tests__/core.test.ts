import { beforeAll, describe, expect, it } from 'vitest';

beforeAll(() => {
	process.env.APP_SECRET = 'test-secret-test-secret-test-secret-1234';
});

describe('crypto', () => {
	it('verschlüsselt und entschlüsselt', async () => {
		const { encrypt, decrypt } = await import('../crypto');
		const c = encrypt('hallo welt');
		expect(c).not.toContain('hallo');
		expect(decrypt(c)).toBe('hallo welt');
	});

	it('erkennt manipulierte Chiffrate', async () => {
		const { encrypt, decrypt } = await import('../crypto');
		const c = encrypt('x').split('.');
		c[3] = Buffer.from('y').toString('base64url');
		expect(() => decrypt(c.join('.'))).toThrow();
	});

	it('prüft Signaturen und Ablauf', async () => {
		const { sign, verifySigned } = await import('../crypto');
		const s = sign('party:1', 60);
		expect(verifySigned(s)).toBe('party:1');
		expect(verifySigned(s.slice(0, -2) + 'xx')).toBeNull();
		expect(verifySigned(sign('party:1', -1))).toBeNull();
	});
});

describe('sniff', () => {
	it('erkennt gängige Formate an Magic Bytes', async () => {
		const { sniff } = await import('../media/sniff');
		const pad = (b: number[]) => new Uint8Array([...b, ...new Array(16).fill(0)]);
		expect(sniff(pad([0xff, 0xd8, 0xff, 0xe0]))?.mime).toBe('image/jpeg');
		expect(sniff(pad([0x89, 0x50, 0x4e, 0x47]))?.mime).toBe('image/png');
		expect(sniff(new Uint8Array([0, 0, 0, 0x18, ...Buffer.from('ftypqt  '), 0, 0, 0, 0]))?.mime).toBe('video/quicktime');
		expect(sniff(new Uint8Array([0, 0, 0, 0x18, ...Buffer.from('ftypheic'), 0, 0, 0, 0]))?.mime).toBe('image/heic');
		expect(sniff(new Uint8Array([0, 0, 0, 0x1c, ...Buffer.from('ftypmif1'), 0, 0, 0, 0, ...Buffer.from('mif1avifmiaf')]))?.mime).toBe('image/avif');
		expect(sniff(new Uint8Array([0, 0, 0, 0x1c, ...Buffer.from('ftypmif1'), 0, 0, 0, 0, ...Buffer.from('mif1heicmiaf')]))?.mime).toBe('image/heic');
		expect(sniff(pad(Array.from(Buffer.from('<svg xmlns')))) ).toBeNull();
		expect(sniff(pad(Array.from(Buffer.from('<html>'))))).toBeNull();
	});
});

describe('Eingaben', () => {
	it('bereinigt Gastnamen', async () => {
		const { cleanGuestName } = await import('../guest');
		expect(cleanGuestName('  Anna   Maria ')).toBe('Anna Maria');
		expect(cleanGuestName('A‮B\u0000C')).toBe('ABC');
		expect(cleanGuestName('x')).toBeNull();
		expect(cleanGuestName('x'.repeat(41))).toBeNull();
		expect(cleanGuestName(42)).toBeNull();
	});

	it('prüft Party-Pfade', async () => {
		const { slugProblem, randomSlug } = await import('../party');
		expect(slugProblem(randomSlug())).toBeNull();
		expect(slugProblem('admin')).not.toBeNull();
		expect(slugProblem('Groß')).not.toBeNull();
		expect(slugProblem('../etc')).not.toBeNull();
	});
});

describe('RateLimiter', () => {
	it('blockt nach dem Limit', async () => {
		const { RateLimiter } = await import('../ratelimit');
		const rl = new RateLimiter(2, 60_000);
		expect(rl.hit('a')).toBe(true);
		expect(rl.hit('a')).toBe(true);
		expect(rl.hit('a')).toBe(false);
		expect(rl.hit('b')).toBe(true);
	});
});

describe('Storage', () => {
	it('verhindert Path Traversal', async () => {
		const { resolveKey } = await import('../media/storage');
		expect(() => resolveKey('../../etc/passwd')).toThrow();
		expect(resolveKey('party-abc123/x.jpg')).toContain('party-abc123');
	});
});
