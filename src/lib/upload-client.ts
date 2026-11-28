import type { GalleryItem } from './types';

export type UploadJob = {
	id: string;
	file: File;
	progress: number;
	status: 'wartet' | 'lädt' | 'verarbeitet' | 'fertig' | 'fehler';
	error?: string;
	preview?: string;
};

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
			else reject(new Error(body.message ?? `Fehler ${xhr.status}`));
		};
		xhr.onerror = () => reject(new Error('Netzwerkfehler – bitte erneut versuchen.'));
		xhr.send(job.file);
	});
}
