export const USERNAME_RE = /^[a-zA-Z0-9._-]{3,32}$/;

export function str(form: FormData, key: string, max = 500): string {
	const v = form.get(key);
	return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

export function isUuid(v: string) {
	return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
}
