/**
 * Einfacher In-Memory-Rate-Limiter (Fixed Window). Ausreichend für eine einzelne
 * App-Instanz. Bei horizontaler Skalierung durch Redis o.ä. ersetzen.
 */
type Bucket = { count: number; resetAt: number };

export class RateLimiter {
	private buckets = new Map<string, Bucket>();

	constructor(
		private readonly limit: number,
		private readonly windowMs: number
	) {
		setInterval(() => this.sweep(), Math.max(windowMs, 60_000)).unref?.();
	}

	/** true = erlaubt */
	hit(key: string): boolean {
		const now = Date.now();
		const b = this.buckets.get(key);
		if (!b || b.resetAt <= now) {
			this.buckets.set(key, { count: 1, resetAt: now + this.windowMs });
			return true;
		}
		b.count++;
		return b.count <= this.limit;
	}

	reset(key: string) {
		this.buckets.delete(key);
	}

	private sweep() {
		const now = Date.now();
		for (const [k, b] of this.buckets) if (b.resetAt <= now) this.buckets.delete(k);
	}
}

export const limits = {
	/** Aufrufe von QR-Links pro IP – bremst Durchprobieren von Tokens. */
	guestJoin: new RateLimiter(20, 10 * 60_000),
	login: new RateLimiter(10, 15 * 60_000),
	mfa: new RateLimiter(10, 15 * 60_000),
	upload: new RateLimiter(120, 60 * 60_000),
	like: new RateLimiter(300, 10 * 60_000),
	invite: new RateLimiter(20, 15 * 60_000)
};
