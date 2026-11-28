/**
 * Erkennung des Dateityps anhand der Magic Bytes. Der vom Browser gesendete
 * Content-Type wird bewusst ignoriert.
 */
export type Sniffed = { kind: 'image' | 'video'; mime: string; ext: string };

export function sniff(head: Uint8Array): Sniffed | null {
	const b = head;
	const ascii = (start: number, len: number) => String.fromCharCode(...b.subarray(start, start + len));
	if (b.length < 12) return null;
	if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { kind: 'image', mime: 'image/jpeg', ext: 'jpg' };
	if (b[0] === 0x89 && ascii(1, 3) === 'PNG') return { kind: 'image', mime: 'image/png', ext: 'png' };
	if (ascii(0, 4) === 'GIF8') return { kind: 'image', mime: 'image/gif', ext: 'gif' };
	if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return { kind: 'image', mime: 'image/webp', ext: 'webp' };
	if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { kind: 'video', mime: 'video/webm', ext: 'webm' };
	if (ascii(4, 4) === 'ftyp') {
		const brand = ascii(8, 4);
		if (['heic', 'heix', 'mif1', 'msf1', 'heim', 'heis'].includes(brand)) return { kind: 'image', mime: 'image/heic', ext: 'heic' };
		if (brand === 'avif') return { kind: 'image', mime: 'image/avif', ext: 'avif' };
		if (brand === 'qt  ') return { kind: 'video', mime: 'video/quicktime', ext: 'mov' };
		return { kind: 'video', mime: 'video/mp4', ext: 'mp4' };
	}
	return null;
}
