/** Begrenzt gleichzeitige, speicherintensive Verarbeitung (sharp/ffmpeg). */
export class Semaphore {
	private queue: (() => void)[] = [];
	private active = 0;
	constructor(private readonly max: number) {}

	async run<T>(fn: () => Promise<T>): Promise<T> {
		if (this.active >= this.max) await new Promise<void>((r) => this.queue.push(r));
		this.active++;
		try {
			return await fn();
		} finally {
			this.active--;
			this.queue.shift()?.();
		}
	}
}
