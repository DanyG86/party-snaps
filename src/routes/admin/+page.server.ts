import { desc, eq, inArray, sql } from 'drizzle-orm';
import { db, schema } from '$lib/server/db';
import { requireUser } from '$lib/server/guards';
import { getDesign } from '$lib/designs';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const user = requireUser(locals);
	const p = schema.parties;

	const base = db
		.select({
			id: p.id,
			slug: p.slug,
			title: p.title,
			eventDate: p.eventDate,
			designId: p.designId,
			createdAt: p.createdAt,
			mediaCount: sql<number>`(select count(*)::int from ${schema.media} m where m.party_id = "parties"."id")`,
			guestCount: sql<number>`(select count(*)::int from ${schema.guests} g where g.party_id = "parties"."id")`
		})
		.from(p)
		.orderBy(desc(p.createdAt))
		.$dynamic();

	const rows =
		user.role === 'admin'
			? await base
			: await base.innerJoin(schema.partyOrganizers, eq(schema.partyOrganizers.partyId, p.id)).where(eq(schema.partyOrganizers.userId, user.id));

	const orgRows = rows.length
		? await db
				.select({ partyId: schema.partyOrganizers.partyId, name: schema.users.displayName })
				.from(schema.partyOrganizers)
				.innerJoin(schema.users, eq(schema.users.id, schema.partyOrganizers.userId))
				.where(inArray(schema.partyOrganizers.partyId, rows.map((r) => r.id)))
		: [];

	return {
		parties: rows.map((r) => ({
			...r,
			designName: getDesign(r.designId).name,
			ornament: getDesign(r.designId).ornament,
			organizers: orgRows.filter((o) => o.partyId === r.id).map((o) => o.name)
		}))
	};
};
