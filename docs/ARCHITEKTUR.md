# Architektur

## Stack

- **SvelteKit 2 + Svelte 5 + TypeScript**, gebaut mit `@sveltejs/adapter-node`
- **PostgreSQL 17** über `postgres` (postgres.js) und **Drizzle ORM** (Schema + Migrationen)
- **sharp** für Bilder, **ffmpeg/ffprobe** für Videos
- **@simplewebauthn** für Passkeys, **otplib** für TOTP, **@node-rs/argon2** für Passwörter
- Schriften lokal über **@fontsource** (DSGVO: keine Anfragen an Google)

## Verzeichnisstruktur

```
src/
  hooks.server.ts            Start (Migrationen), Session laden, Zugriffsschutz /admin, Security-Header
  params/slug.ts             Matcher für Party-Pfade
  lib/
    designs.ts               Alle Party-Designs (neue einfach hier ergänzen)
    server/
      db/schema.ts           Datenmodell
      auth/                  Passwort, Sessions, TOTP, WebAuthn, Login-Logik
      media/                 Dateityp-Erkennung, Verarbeitung, Speicherung
      party.ts guest.ts      Party-Schlüssel/QR, Gast-Sitzungen
      gallery.ts             Galerie-Abfragen, Likes, Löschen
      guards.ts              Rechteprüfung Backend
      guest-context.ts       Rechteprüfung Gast-Bereich (Gast oder Organisator)
  routes/
    setup/                   Ersteinrichtung (SETUP_TOKEN)
    login/  logout/          Anmeldung, 2. Faktor
    einladung/[token]/       Einladung annehmen
    admin/                   Backend (Partys, Galerie, Benutzer, Konto)
    api/                     Passkey-Endpunkte
    [slug=slug]/             Gästebereich: Galerie, Upload, Likes, Medien-Auslieferung
drizzle/                     SQL-Migrationen (werden beim Start ausgeführt)
```

## Datenmodell

`users` → `passkeys`, `sessions` · `parties` ↔ `party_organizers` ↔ `users` ·
`parties` → `guests` → `media` → `likes` · `invitations` · `audit_log`

## Abläufe

**Gast-Beitritt:** `/<slug>?k=<schlüssel>` → Schlüssel prüfen → signiertes Ticket-Cookie (30 min) → Redirect auf `/<slug>` → Name eingeben → Gast-Cookie (Pfad `/<slug>`).

**Upload:** Browser sendet jede Datei einzeln als rohen Body an `/<slug>/upload` (Fortschritt per XHR, 2 parallel) → Stream auf `MEDIA_DIR/.tmp` → Magic-Bytes → Limit → Verarbeitung → Ablage in `MEDIA_DIR/<slug>/` → DB-Eintrag.

**Video-Fallback:** Nach dem Upload prüft eine Warteschlange (`media/transcode.ts`, ein Video nach dem anderen, `nice`) jedes Video. Nicht-H.264 bzw. HDR → H.264-Version als `displayKey`, Codec des Originals in `original_type`; der Player bietet beide als `<source>` an. Unerledigtes wird beim Start nachgeholt.

**Backend-Login:** Passwort → Session mit `mfa_verified=false` (10 min) → TOTP oder Passkey → neue Session. Oder direkt Passkey.

## Erweitern

- **Neues Design:** Eintrag in `src/lib/designs.ts`, fertig.
- **Schemaänderung:** `src/lib/server/db/schema.ts` anpassen, `npm run db:generate`, Migration committen.
- **S3/MinIO statt Ordner:** `src/lib/server/media/storage.ts` kapselt alle Dateizugriffe.
- **Mehrere App-Instanzen:** `ratelimit.ts` und die Challenge-Map in `auth/webauthn.ts` auf Redis umstellen.

## Ideen für später

- Diashow-Modus für Beamer/TV bei der Feier
- Wiederherstellungscodes für den zweiten Faktor
- Moderation vor Veröffentlichung (optional pro Party)
- E-Mail-Versand von Einladungen
- Schlüssel-Rotation für `APP_SECRET`
