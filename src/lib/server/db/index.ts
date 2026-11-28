import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { config } from '../env';
import * as schema from './schema';

let client: ReturnType<typeof postgres> | undefined;
let instance: ReturnType<typeof drizzle<typeof schema>> | undefined;

export function getDb() {
	if (!instance) {
		client = postgres(config.databaseUrl, { max: 10, onnotice: () => {} });
		instance = drizzle(client, { schema });
	}
	return instance;
}

/** Lazy-Proxy, damit Module `db` importieren können, ohne beim Build zu verbinden. */
export const db = new Proxy({} as ReturnType<typeof getDb>, {
	get: (_t, prop) => Reflect.get(getDb(), prop)
});

/** Verbindungen schließen (für sauberes Herunterfahren des Containers). */
export async function closeDb() {
	await client?.end({ timeout: 5 });
}

export async function runMigrations(folder = process.env.MIGRATIONS_DIR ?? './drizzle') {
	await migrate(getDb(), { migrationsFolder: folder });
}

export { schema };
