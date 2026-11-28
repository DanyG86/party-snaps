import { config } from '$lib/server/env';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
	const u = locals.user!;
	return {
		me: { id: u.id, username: u.username, displayName: u.displayName, role: u.role },
		needsMfaSetup: locals.needsMfaSetup,
		version: config.version
	};
};
