// Startet den gebauten SvelteKit-Server (adapter-node) mit längerem
// Request-Timeout. Node bricht Requests sonst nach 5 Minuten ab, was bei
// großen Videos über eine langsame Mobilverbindung zu wenig ist.
import http from 'node:http';

const seconds = Number(process.env.REQUEST_TIMEOUT ?? 3600);
const createServer = http.createServer;
http.createServer = function (...args) {
	const server = createServer.apply(this, args);
	server.requestTimeout = Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : 3_600_000;
	return server;
};

await import('./build/index.js');
