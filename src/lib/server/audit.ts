import { db, schema } from './db';

export async function audit(action: string, opts: { userId?: string | null; ip?: string; details?: unknown } = {}) {
	try {
		await db.insert(schema.auditLog).values({
			action,
			userId: opts.userId ?? null,
			ip: opts.ip,
			details: opts.details ?? null
		});
	} catch (err) {
		console.error('[audit] Schreiben fehlgeschlagen', err);
	}
}
