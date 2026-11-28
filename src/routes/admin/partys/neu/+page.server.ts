import { fail, redirect } from '@sveltejs/kit';
import { asc, eq } from 'drizzle-orm';
import { db, schema } from '$lib/server/db';
import { requireAdmin } from '$lib/server/guards';
import { newGuestToken, randomSlug, slugProblem } from '$lib/server/party';
import { createInvitation, setInviteFlash } from '$lib/server/invite';
import { audit } from '$lib/server/audit';
import { clientIp } from '$lib/server/auth/login';
import { isUuid, str } from '$lib/server/validation';
import { DEFAULT_DESIGN } from '$lib/designs';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireAdmin(locals);
	const organizers = await db
		.select({ id: schema.users.id, displayName: schema.users.displayName, username: schema.users.username, role: schema.users.role })
		.from(schema.users)
		.where(eq(schema.users.disabled, false))
		.orderBy(asc(schema.users.displayName));
	return { organizers, suggestedSlug: randomSlug() };
};

export const actions: Actions = {
	default: async (event) => {
		const admin = requireAdmin(event.locals);
		const form = await event.request.formData();
		const title = str(form, 'title', 120);
		const slug = str(form, 'slug', 40).toLowerCase() || randomSlug();
		const organizerIds = form.getAll('organizers').map(String).filter(isUuid);
		const inviteNote = str(form, 'inviteNote', 200);
		const invite = form.get('invite') === 'on';
		const maxImageMb = Number(form.get('maxImageMb') ?? 50);
		const maxVideoMb = Number(form.get('maxVideoMb') ?? 300);
		const values = { title, slug, inviteNote };

		if (title.length < 2) return fail(400, { ...values, error: 'Bitte einen Titel angeben.' });
		const sp = slugProblem(slug);
		if (sp) return fail(400, { ...values, error: sp });
		if (!validLimit(maxImageMb, 1, 500) || !validLimit(maxVideoMb, 1, 4096)) return fail(400, { ...values, error: 'Ungültige Upload-Limits.' });

		const [exists] = await db.select({ id: schema.parties.id }).from(schema.parties).where(eq(schema.parties.slug, slug)).limit(1);
		if (exists) return fail(400, { ...values, error: 'Dieser Pfad ist bereits vergeben.' });

		const party = await db.transaction(async (tx) => {
			const [p] = await tx
				.insert(schema.parties)
				.values({ slug, title, designId: DEFAULT_DESIGN, maxImageMb, maxVideoMb, createdBy: admin.id, ...newGuestToken() })
				.returning();
			if (organizerIds.length) {
				await tx.insert(schema.partyOrganizers).values(organizerIds.map((userId) => ({ partyId: p.id, userId }))).onConflictDoNothing();
			}
			return p;
		});

		let inviteUrl: string | null = null;
		if (invite) inviteUrl = await createInvitation({ role: 'organizer', partyId: party.id, note: inviteNote, createdBy: admin.id });
		await audit('party.created', { userId: admin.id, ip: clientIp(event), details: { partyId: party.id, slug } });

		if (inviteUrl) setInviteFlash(event.cookies, inviteUrl);
		redirect(303, `/admin/partys/${party.id}`);
	}
};

function validLimit(n: number, min: number, max: number) {
	return Number.isInteger(n) && n >= min && n <= max;
}
