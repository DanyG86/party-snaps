import { count, eq } from 'drizzle-orm';
import { db, schema } from '../db';
import type { User } from '../db/schema';

export async function passkeyCount(userId: string) {
	const [{ n }] = await db.select({ n: count() }).from(schema.passkeys).where(eq(schema.passkeys.userId, userId));
	return n;
}

/** Hat der Benutzer mindestens einen zweiten Faktor (TOTP oder Passkey)? */
export async function userHasMfa(userId: string, user?: Pick<User, 'totpEnabled'>) {
	if (user?.totpEnabled) return true;
	return (await passkeyCount(userId)) > 0;
}
