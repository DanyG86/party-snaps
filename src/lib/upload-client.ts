import type { GalleryItem } from './types';

export type UploadJob = {
	id: string;
	file: File;
	progress: number;
	status: 'wartet' | 'lädt' | 'verarbeitet' | 'fertig' | 'fehler';
	error?: string;
	preview?: string;
};

/** Meldungen für Antworten ohne JSON, z.B. direkt vom Reverse Proxy. */
function errorText(status: number): string {
	if (status === 413) return 'Die Datei ist zu groß für den Server (Upload-Limit des Proxys).';
	if (status === 502 || status === 503 || status === 504) return 'Der Server hat nicht rechtzeitig geantwortet. Bitte erneut versuchen.';
	if (status === 401 || status === 403) return 'Keine Berechtigung. Bitte die Seite neu laden.';
	return `Fehler ${status}`;
}

/** Lädt eine Datei als rohen Body hoch (Fortschritt über XHR). */
export function uploadFile(slug: string, job: UploadJob, onProgress: (p: number) => void): Promise<GalleryItem> {
	return new Promise((resolve, reject) => {
		const xhr = new XMLHttpRequest();
		xhr.open('POST', `/${slug}/upload`);
		xhr.setRequestHeader('Content-Type', 'application/octet-stream');
		xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
		xhr.onload = () => {
			let body: { message?: string } & Partial<GalleryItem> = {};
			try {
				body = JSON.parse(xhr.responseText);
			} catch {
				/* ignorieren */
			}
			if (xhr.status >= 200 && xhr.status < 300) resolve(body as GalleryItem);
			else reject(new Error(body.message ?? errorText(xhr.status)));
		};
		xhr.onerror = () => reject(new Error('Netzwerkfehler – bitte erneut versuchen.'));
		xhr.send(job.file);
	});
}
