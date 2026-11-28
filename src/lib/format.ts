export function formatDate(d: string | Date | null | undefined) {
	if (!d) return '';
	const date = typeof d === 'string' ? new Date(d.length === 10 ? `${d}T12:00:00` : d) : d;
	return date.toLocaleDateString('de-DE', { day: '2-digit', month: 'long', year: 'numeric' });
}

export function formatDateTime(d: string | Date | null | undefined) {
	if (!d) return '';
	return new Date(d).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
}

export function formatBytes(n: number) {
	if (n < 1024) return `${n} B`;
	if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
	if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
	return `${(n / 1024 ** 3).toFixed(2)} GB`;
}
