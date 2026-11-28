import { createRequire } from 'node:module';
import { Worker } from 'node:worker_threads';

type RawImage = { width: number; height: number; data: Buffer };

/** Obergrenze gegen Dekompressionsbomben (gilt für alle Bildformate). */
export const MAX_PIXELS = 100_000_000;

/*
 * HEIC/HEIF (iPhone-Fotos) dekodieren. sharp bringt aus Lizenzgründen keinen
 * HEVC-Decoder mit, daher libheif als WebAssembly (heic-decode). Das Dekodieren
 * ist synchron und dauert bei 48 MP einige Sekunden, deshalb läuft es in einem
 * eigenen Worker-Thread, damit der Server währenddessen weiter antwortet.
 */
const WORKER = `
const { parentPort, workerData } = require('node:worker_threads');
const { readFileSync } = require('node:fs');
const decode = require(workerData.lib);
decode({ buffer: readFileSync(workerData.file) }).then(
	(img) => {
		const data = Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength);
		parentPort.postMessage({ width: img.width, height: img.height, data }, [data.buffer]);
	},
	(err) => parentPort.postMessage({ error: String(err && err.message || err) })
);
`;

const lib = createRequire(import.meta.url).resolve('heic-decode');

export function decodeHeic(file: string, timeoutMs = 120_000): Promise<RawImage> {
	return new Promise((resolve, reject) => {
		const worker = new Worker(WORKER, { eval: true, workerData: { file, lib }, resourceLimits: { maxOldGenerationSizeMb: 512 } });
		const timer = setTimeout(() => {
			void worker.terminate();
			reject(new Error('HEIC-Dekodierung: Zeitüberschreitung'));
		}, timeoutMs);
		worker.once('message', (msg: { error?: string; width: number; height: number; data: Uint8Array }) => {
			clearTimeout(timer);
			void worker.terminate();
			if (msg.error) return reject(new Error(`HEIC-Dekodierung: ${msg.error}`));
			if (msg.width * msg.height > MAX_PIXELS) return reject(new Error('HEIC: Bild zu groß'));
			resolve({ width: msg.width, height: msg.height, data: Buffer.from(msg.data.buffer, msg.data.byteOffset, msg.data.byteLength) });
		});
		worker.once('error', (err) => {
			clearTimeout(timer);
			reject(err);
		});
		worker.once('exit', (code) => {
			clearTimeout(timer);
			if (code !== 0) reject(new Error(`HEIC-Worker beendet mit Code ${code}`));
		});
	});
}
