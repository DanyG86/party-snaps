import { requireManagedParty } from '$lib/server/guards';
import { guestQr } from '$lib/server/party';

export async function GET({ locals, params, url }) {
	const { party } = await requireManagedParty(locals, params.id);
	const format = url.searchParams.get('format') === 'svg' ? 'svg' : 'png';
	const body = await guestQr(party, format);
	return new Response(typeof body === 'string' ? body : new Uint8Array(body), {
		headers: {
			'Content-Type': format === 'svg' ? 'image/svg+xml' : 'image/png',
			'Content-Disposition': `attachment; filename="qr-${party.slug}.${format}"`,
			'Cache-Control': 'no-store'
		}
	});
}
