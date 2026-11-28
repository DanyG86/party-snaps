import type { User } from '$lib/server/db/schema';
import type { SessionInfo } from '$lib/server/auth/session';

declare global {
	namespace App {
		interface Locals {
			user: User | null;
			session: SessionInfo | null;
			/** true, wenn Benutzer + Session vollständig (inkl. 2. Faktor) authentifiziert sind. */
			authenticated: boolean;
			/** true, wenn der Benutzer noch keinen zweiten Faktor eingerichtet hat. */
			needsMfaSetup: boolean;
		}
		interface Error {
			message: string;
		}
	}
}

export {};
