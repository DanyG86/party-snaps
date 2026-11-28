import { startAuthentication, startRegistration, browserSupportsWebAuthn } from '@simplewebauthn/browser';

export { browserSupportsWebAuthn };

async function post(url: string, body?: unknown) {
	const res = await fetch(url, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body ?? {})
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(data.message ?? 'Unbekannter Fehler');
	return data;
}

export async function passkeyLogin(): Promise<string> {
	const optionsJSON = await post('/api/auth/passkey/options');
	const response = await startAuthentication({ optionsJSON });
	const result = await post('/api/auth/passkey/verify', response);
	return result.redirect as string;
}

export async function passkeyRegister(name: string) {
	const optionsJSON = await post('/api/konto/passkey/options');
	const response = await startRegistration({ optionsJSON });
	await post('/api/konto/passkey/verify', { response, name });
}

export function passkeyErrorMessage(err: unknown) {
	if (err instanceof Error && (err.name === 'NotAllowedError' || err.name === 'AbortError')) return 'Vorgang abgebrochen.';
	if (err instanceof Error && err.name === 'InvalidStateError') return 'Dieser Passkey ist bereits registriert.';
	return err instanceof Error ? err.message : 'Passkey-Vorgang fehlgeschlagen.';
}
