# party-snaps

**Fotos und Videos einer Feier gemeinsam sammeln – selbst gehostet, ohne App, ohne Konto für Gäste.**

Gäste scannen einen QR-Code, geben ihren Namen ein und laden Bilder und Videos direkt aus dem
Browser hoch. Alle Gäste sehen die gemeinsame Galerie und können liken. Organisatoren sehen, wer
was hochgeladen hat, verwalten Galerie und Gäste und laden am Ende alles als ZIP herunter.

## Funktionen

**Für Gäste**
- Zugang nur über den QR-Code der Feier, kein Konto, kein Passwort
- Fotos und Videos direkt vom Handy, auch HEIC-Fotos und HEVC/HDR-Videos vom iPhone
- Galerie mit kleinen Vorschaubildern, Großansicht in Originalauflösung, Wischen am Handy
- Likes, eigene Uploads löschen, Filter „Meine“

**Für Organisatoren**
- 28 Designs (Hochzeit, Geburtstag, Taufe, Jubiläum, Firmenfeier …), Überschrift, Untertitel, Datum
- QR-Code als PNG/SVG zum Ausdrucken, Schlüssel jederzeit neu erzeugen
- Uploads schließen, Ablaufdatum für den Gastzugang, Gäste sperren, alles als ZIP herunterladen

**Für Admins**
- Übersicht über alle Partys, Partys anlegen, Organisatoren per Einladungslink hinzufügen
- Upload-Limits pro Party (Standard 50 MB je Bild, 300 MB je Video)

**Sicherheit**
- Backend-Anmeldung mit Passwort und Pflicht-2FA (Passkey empfohlen, alternativ Authenticator-App) oder direkt per Passkey
- Metadaten (EXIF, GPS-Ort) werden aus allen Fotos und Videos entfernt
- Details in [docs/SICHERHEIT.md](docs/SICHERHEIT.md)

## Schnellstart (Docker Compose)

Voraussetzungen: Docker mit Compose-Plugin und ein Reverse Proxy mit HTTPS
(nginx, Traefik, Caddy …). Passkeys funktionieren nur über HTTPS.

```bash
git clone https://github.com/DanyG86/party-snaps.git
cd party-snaps
cp .env.example .env
```

In der `.env` mindestens ausfüllen:

| Variable | Inhalt |
| --- | --- |
| `SITE_URL` | öffentliche Adresse, z.B. `https://fotos.example.org` |
| `APP_SECRET` | `openssl rand -base64 48` – **danach nie mehr ändern** |
| `POSTGRES_PASSWORD` | `openssl rand -hex 24` |
| `SETUP_TOKEN` | optional, `openssl rand -hex 24`; leer = wird erzeugt und ins Log geschrieben |

```bash
mkdir -p Media data/postgres
sudo chown 1000:1000 Media        # muss zu PUID/PGID in der .env passen

docker compose pull               # fertiges Image von ghcr.io
# oder selbst bauen:  docker compose build
docker compose up -d
docker compose logs -f app
```

Danach `<SITE_URL>/setup` öffnen, den Setup-Token eingeben (aus der `.env` oder aus
`docker logs party-snaps-app`) und den ersten Admin anlegen. Die Setup-Seite ist gesperrt,
sobald ein Benutzer existiert. Anschließend wird die Einrichtung eines Passkeys oder einer
Authenticator-App erzwungen.

### Container

| Container          | Aufgabe                         |
| ------------------ | ------------------------------- |
| `party-snaps-app`  | Web-App (Node.js, Port 3000 im Container) |
| `party-snaps-db`   | PostgreSQL 17, nur im internen Docker-Netz |

Auf dem Host lauscht die App auf `APP_BIND:APP_PORT` (Standard `127.0.0.1:3000`).

### Reverse Proxy

Der Proxy muss `X-Forwarded-For` setzen, große Uploads zulassen und lange Übertragungen
erlauben. Beispiel für nginx:

```nginx
server {
    listen 443 ssl;
    http2 on;
    server_name fotos.example.org;
    # ssl_certificate …; ssl_certificate_key …;

    client_max_body_size 350m;        # >= größtes Video-Limit
    proxy_request_buffering off;      # Uploads direkt an die App streamen
    proxy_buffering off;              # Video-Streaming
    proxy_read_timeout 3600s;         # große Videos über langsame Leitungen
    proxy_send_timeout 3600s;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Bei Traefik/Caddy entsprechend das Body-Limit erhöhen. Hängt der Proxy in einem
Docker-Netz, in `compose.yaml` das Netz `proxy` einkommentieren und `APP_BIND` anpassen.
Mehrere Proxies hintereinander: `TRUST_PROXY_HOPS` in der `.env` erhöhen.

## Updates

Images liegen unter `ghcr.io/danyg86/party-snaps`:

| Tag | Inhalt |
| --- | --- |
| `latest` | neuestes Release |
| `1.2.3`, `1.2` | feste Release-Versionen |
| `edge` | aktueller Stand von `main`, nicht für Produktion |

```bash
docker compose pull && docker compose up -d
```

Datenbank-Migrationen laufen beim Start automatisch. Für automatische Updates z.B. per Cron:

```cron
0 4 * * * cd /pfad/zu/party-snaps && docker compose pull -q && docker compose up -d && docker image prune -f
```

Für einen festen Stand statt `latest` in der `.env` z.B. `PARTY_SNAPS_IMAGE=ghcr.io/danyg86/party-snaps:1.0.3` setzen.

## Medien

Medien liegen **nicht** in einem Docker-Volume, sondern im Ordner `MEDIA_PATH`
(Standard `./Media`), mit einem Unterordner pro Party:

```
Media/
  party-k7m2x9/
    2026-11-28_AbC123.jpg            Original (ohne EXIF/GPS)
    2026-11-28_AbC123.display.webp   Anzeigeversion
    2026-11-28_AbC123.thumb.webp     Vorschaubild
    2026-11-28_XyZ789.mp4            Video (Metadaten/Ort entfernt)
    2026-11-28_XyZ789.h264.mp4       H.264-Version, falls nötig
```

Der Ordnername entspricht dem zufälligen Pfad der Party in der Adresse
(`https://fotos.example.org/party-k7m2x9`). Er verrät nichts über die echte Feier.

- **Formate:** JPEG, PNG, WebP, GIF, HEIC/HEIF (wird zu JPEG), MP4, MOV (wird ohne Neukodierung zu MP4), WebM.
- **Videos:** Ist ein Video nicht schon H.264 (z.B. HEVC/HDR vom iPhone), erzeugt die App im
  Hintergrund zusätzlich eine H.264-Version (max. 1080p). Browser, die das Original nicht
  abspielen können (Firefox, ältere Android-Geräte), bekommen automatisch diese Version.
- **Galerie:** kleine Vorschaubilder, das Original erst beim Antippen.

## Zugang nur per QR-Code: was technisch geht

Ein QR-Code enthält nur einen Link. Ob dieser per Handykamera, Online-Scanner
oder Copy & Paste geöffnet wird, kann kein Server unterscheiden. Umgesetzt ist:

- Der Link enthält einen 256-Bit-Zufallsschlüssel (`/party-k7m2x9?k=…`). Ohne Schlüssel liefert die Adresse nur „Nicht gefunden“.
- Beim ersten Aufruf wird der Schlüssel gegen ein Cookie getauscht und sofort aus der Adresszeile entfernt.
- „Neuen QR-Code erzeugen“ macht den alten Code sofort ungültig (bereits eingetragene Gäste behalten Zugriff).
- „Alle Gäste abmelden“ beendet zusätzlich alle Gast-Sitzungen.
- Optionales Ablaufdatum für den Gastzugang, Uploads separat schließbar.
- Rate-Limits gegen Durchprobieren, `noindex` überall, kein öffentliches Verzeichnis der Partys.

## Backup

Drei Dinge sichern:

1. den Ordner `MEDIA_PATH`
2. die Datenbank: `docker exec party-snaps-db pg_dump -U partysnaps partysnaps > backup.sql`
3. die `.env` – ohne `APP_SECRET` lassen sich gespeicherte QR-Codes und 2FA-Secrets nicht mehr entschlüsseln

## Entwicklung

Benötigt Node.js 22, PostgreSQL und ffmpeg.

```bash
npm install
cp .env.example .env   # DATABASE_URL, APP_SECRET, SITE_URL=http://localhost:5173 setzen
npm run dev
npm run check          # Typprüfung
npm test               # Unit-Tests
npm run db:generate    # Migration nach Schemaänderung erzeugen (drizzle/)
```

Die GitHub-Action `.github/workflows/docker.yml` prüft und testet jeden Push und Pull Request
und baut das Image. Ein Release entsteht über einen Tag `vX.Y.Z` mit zugehörigem GitHub-Release
(vorher die Version in `package.json` anheben).

Aufbau und Erweiterungspunkte: [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md).

## Sicherheitslücken melden

Bitte nicht als öffentliches Issue, sondern über
[GitHub Security Advisories](https://github.com/DanyG86/party-snaps/security/advisories/new) melden.

## Lizenz

[GNU AGPL-3.0](LICENSE). Du darfst party-snaps frei nutzen, verändern und weitergeben.
Wer eine **veränderte** Version für andere über das Netz betreibt, muss deren Quellcode
ebenfalls unter der AGPL bereitstellen. Den Link dafür in `src/lib/source.ts` anpassen
(er erscheint unten in der Galerie und im Backend).
