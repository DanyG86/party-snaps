import { hash, verify } from '@node-rs/argon2';

// Argon2id mit OWASP-empfohlenen Parametern (19 MiB, 2 Iterationen).
const opts = { memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 } as const;

export const PASSWORD_MIN_LENGTH = 12;

export function hashPassword(pw: string) {
	return hash(pw, opts);
}

export async function verifyPassword(hashed: string, pw: string) {
	try {
		return await verify(hashed, pw);
	} catch {
		return false;
	}
}

/** Gibt eine Fehlermeldung zurück oder null, wenn das Passwort akzeptabel ist. */
export function passwordProblem(pw: string, username?: string): string | null {
	if (pw.length < PASSWORD_MIN_LENGTH) return `Das Passwort muss mindestens ${PASSWORD_MIN_LENGTH} Zeichen lang sein.`;
	if (pw.length > 256) return 'Das Passwort ist zu lang.';
	if (username && pw.toLowerCase().includes(username.toLowerCase())) return 'Das Passwort darf den Benutzernamen nicht enthalten.';
	if (/^(.)\1+$/.test(pw)) return 'Das Passwort ist zu einfach.';
	return null;
}

// Dummy-Hash, um Timing-Unterschiede zwischen "Benutzer existiert nicht" und
// "falsches Passwort" zu vermeiden.
let dummy: Promise<string> | undefined;
export async function burnPasswordTime(pw: string) {
	dummy ??= hashPassword('dummy-password-for-timing');
	await verifyPassword(await dummy, pw);
}
