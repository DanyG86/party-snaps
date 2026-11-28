# party-snaps

Fotos und Videos einer Feier gemeinsam sammeln. Gäste scannen einen QR-Code, geben ihren Namen ein und laden Bilder und Videos hoch. Alle Gäste sehen die Galerie und können liken. Organisatoren sehen, wer was hochgeladen hat, und laden alles als ZIP herunter.

- **Gäste:** kein Konto, kein Passwort. Zugang nur über den QR-Code der Party.
- **Organisatoren:** gestalten ihre Party (28 Designs, Überschrift, Untertitel, Datum), verwalten Galerie und Gäste, laden den QR-Code herunter.
- **Admins:** sehen alle Partys, legen Partys an, laden Organisatoren ein, stellen Upload-Limits pro Party ein.
- **Anmeldung im Backend:** Benutzername + Passwort mit Pflicht-2FA (Passkey empfohlen, alternativ Authenticator-App) oder direkt per Passkey.

## Schnellstart (Docker Compose)

```bash
cp .env.example .env
# .env ausfüllen:
#   SITE_URL          öffentliche Adresse, z.B. https://party-snaps.example.de
#   APP_SECRET        openssl rand -base64 48
#   SETUP_TOKEN       openssl rand -hex 24
#   POSTGRES_PASSWORD openssl rand -hex 24

mkdir -p Media data/postgres
sudo chown 1000:1000 Media        # muss zu PUID/PGID in der .env passen

docker compose pull               # fertiges Image (sobald die GitHub-Action läuft)
# oder lokal bauen:  docker compose build
docker compose up -d
docker compose logs -f app
```

Danach `https://<SITE_URL>/setup` öffnen, den `SETUP_TOKEN` aus der `.env` eingeben (ist er leer, steht ein automatisch erzeugter Token im Log: `docker logs party-snaps-app`) und den ersten Admin anlegen. Die Setup-Seite ist gesperrt, sobald ein Benutzer existiert. Anschließend wird die Einrichtung eines Passkeys oder einer Authenticator-App erzwungen.

### Container

| Container          | Aufgabe                         |
| ------------------ | ------------------------------- |
| `party-snaps-app`  | Web-App (Node.js, Port 3000)    |
| `party-snaps-db`   | PostgreSQL 17                   |

### Reverse Proxy

Die App lauscht standardmäßig auf `127.0.0.1:3000`. Der Proxy muss
`X-Forwarded-For` setzen und große Uploads zulassen, zum Beispiel:

```nginx
client_max_body_size 1G;          # >= größtes Video-Limit
proxy_request_buffering off;      # Uploads direkt durchreichen
proxy_read_timeout 3600s;        # große Videos über langsame Leitungen
proxy_send_timeout 3600s;
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
proxy_set_header Host $host;
```

Bei Traefik/Caddy entsprechend das Body-Limit erhöhen. Hängt der Proxy in einem
Docker-Netz, in `compose.yaml` das Netz `proxy` einkommentieren und `APP_BIND`
anpassen.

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
```

Der Ordnername entspricht dem generischen Pfad der Party in der Adresse
(`https://party-snaps.example.de/party-k7m2x9`). Er verrät nichts über die echte Feier.

Unterstützt: JPEG, PNG, WebP, GIF, HEIC/HEIF (iPhone, wird zu JPEG), MP4, MOV (wird ohne Neukodierung zu MP4), WebM.
Videos, die nicht schon H.264 sind (z.B. HEVC/HDR vom iPhone), bekommen im Hintergrund
zusätzlich eine H.264-Version (max. 1080p, `*.h264.mp4`). Browser, die das Original nicht
abspielen können (Firefox, ältere Android-Geräte), bekommen automatisch diese Version.
In der Galerie werden kleine Vorschaubilder geladen, das Original erst beim Antippen.
Limits pro Party im Backend (Standard 50 MB Bilder, 300 MB Videos).

## Zugang nur per QR-Code: was technisch geht

Ein QR-Code enthält nur einen Link. Ob dieser per Handykamera, Online-Scanner
oder Copy & Paste geöffnet wird, kann kein Server unterscheiden. Umgesetzt ist:

- Der Link enthält einen 256-Bit-Zufallsschlüssel (`/party-k7m2x9?k=…`). Ohne Schlüssel liefert die Adresse nur „Nicht gefunden“.
- Beim ersten Aufruf wird der Schlüssel gegen ein Cookie getauscht und sofort aus der Adresszeile entfernt.
- „Neuen QR-Code erzeugen“ macht den alten Code sofort ungültig (bereits eingetragene Gäste behalten Zugriff).
- „Alle Gäste abmelden“ beendet zusätzlich alle Gast-Sitzungen.
- Optionales Ablaufdatum für den Gastzugang, Uploads separat schließbar.
- Rate-Limits gegen Durchprobieren, `noindex` überall, kein öffentliches Verzeichnis der Partys.

Mehr dazu in [docs/SICHERHEIT.md](docs/SICHERHEIT.md).

## Entwicklung

```bash
npm install
cp .env.example .env   # DATABASE_URL, APP_SECRET, SETUP_TOKEN, SITE_URL=http://localhost:5173
npm run dev
npm run check          # Typprüfung
npm test               # Unit-Tests
npm run db:generate    # Migration nach Schemaänderung erzeugen (drizzle/)
```

Migrationen laufen beim Start der App automatisch.

**GitHub Actions:** `.github/workflows/docker.yml` prüft und testet jeden Push und
baut das Image `ghcr.io/danyg86/party-snaps`:

| Tag | Inhalt |
| --- | --- |
| `latest` | neuestes Release (für automatische Updates) |
| `0.1.0`, `0.1` | feste Release-Versionen |
| `edge` | aktueller Stand von `main`, nicht für Produktion |

**Release erstellen:** Version in `package.json` erhöhen, committen, Tag setzen und pushen
(`git tag v0.2.0 && git push origin v0.2.0`), dann auf GitHub ein Release zum Tag anlegen.

## Automatische Updates

Da das Paket privat ist, braucht der Server einmalig einen Login bei ghcr.io mit einem
GitHub-Token (classic, nur Scope `read:packages`):

```bash
echo <TOKEN> | docker login ghcr.io -u DanyG86 --password-stdin
```

Danach z.B. per Cron täglich um 4 Uhr das neueste Release ziehen:

```cron
0 4 * * * cd /opt/port_vol/party-snaps-test && docker compose pull -q && docker compose up -d && docker image prune -f
```

Datenbank-Migrationen laufen beim Start automatisch. Für einen festen Stand statt
`latest` in der `.env` z.B. `PARTY_SNAPS_IMAGE=ghcr.io/danyg86/party-snaps:0.1.0` setzen.

Architektur und Erweiterungspunkte: [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md).

## Backup

Zwei Dinge sichern: den Ordner `MEDIA_PATH` und die Datenbank

```bash
docker exec party-snaps-db pg_dump -U partysnaps partysnaps > backup.sql
```

sowie die `.env` (ohne `APP_SECRET` lassen sich gespeicherte QR-Codes und 2FA-Secrets nicht mehr entschlüsseln).
