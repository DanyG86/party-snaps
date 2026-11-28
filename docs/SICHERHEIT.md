# Sicherheitskonzept

## Backend (Admins und Organisatoren)

| Thema | Umsetzung |
| --- | --- |
| Passwörter | Argon2id (19 MiB, 2 Iterationen), mind. 12 Zeichen, darf Benutzernamen nicht enthalten |
| Zweiter Faktor | Pflicht. Passkey (WebAuthn, User Verification erforderlich) oder TOTP. Ohne Faktor ist nur die Einrichtungsseite erreichbar. Der letzte Faktor kann nicht entfernt werden. |
| Passkey-Login | Passwortlos (discoverable credentials), Passkey zählt als vollständige Anmeldung |
| TOTP | Secret AES-256-GCM-verschlüsselt, Replay-Schutz (jeder Code nur einmal), ±30 s Toleranz |
| Brute Force | Rate-Limits pro IP und Benutzer, Kontosperre 15 min nach 8 Fehlversuchen, Timing-Angleich bei unbekannten Benutzern |
| Sitzungen | Zufälliges 256-Bit-Token, in der DB nur als SHA-256-Hash, 12 h Laufzeit, httpOnly/Secure/SameSite=Lax, ID-Rotation nach dem 2. Faktor, Abmelden aller anderen Sitzungen bei Passwortwechsel |
| Ersteinrichtung | `/setup` nur solange kein Benutzer existiert, geschützt durch `SETUP_TOKEN` aus der `.env`, Anlage in einer gesperrten Transaktion (keine Race Condition) |
| Einladungen | 256-Bit-Einmal-Link, 7 Tage gültig, atomar eingelöst, Link wird nur einmal angezeigt (nicht über URL-Parameter weitergereicht) |
| Rechte | Organisatoren sehen nur zugewiesene Partys. Fremde Partys liefern 404 statt 403. |
| Audit-Log | Logins, Fehlversuche, Sperren, 2FA-Änderungen, Party-/Benutzeränderungen, Downloads in der Tabelle `audit_log` |

## Gäste

| Thema | Umsetzung |
| --- | --- |
| Zugang | 256-Bit-Schlüssel im QR-Link, gespeichert als Hash (Lookup) und verschlüsselt (für erneute QR-Anzeige), Vergleich in konstanter Zeit |
| Schlüssel in der URL | Wird beim ersten Aufruf gegen ein signiertes Ticket-Cookie getauscht (30 min, an den aktuellen Schlüssel gebunden) und per Redirect entfernt |
| Gast-Sitzung | Zufallstoken (Hash in DB), Cookie nur für den Pfad der Party, 180 Tage. Ungültig bei Sperre, Ablauf des Zugangs oder „Alle Gäste abmelden“. |
| Namen | Unicode-normalisiert, Steuer- und unsichtbare Zeichen entfernt, 2–40 Zeichen. Ausgabe immer escaped. |
| Missbrauch | Organisator kann Gäste sperren und deren Uploads löschen. Rate-Limits für Beitritt, Upload und Likes. |

## Uploads und Medien

- Dateityp wird anhand der Magic Bytes bestimmt, nicht über Dateiname oder Content-Type. SVG/HTML werden abgelehnt.
- Upload wird gestreamt (kein Puffern im RAM), Größenlimit wird während des Streams geprüft.
- Bilder werden mit sharp neu geschrieben: EXIF, GPS und andere Metadaten entfernt, Pixel-Limit gegen Dekompressionsbomben.
- Videos werden ohne Neukodierung remuxt (MOV → MP4), dabei werden Metadaten (z.B. Aufnahmeort) entfernt. ffmpeg läuft mit Timeout.
- HEIC wird mit libheif (WebAssembly, eigener Worker-Thread mit Speicher- und Zeitlimit) dekodiert und als JPEG ohne Metadaten gespeichert.
- Gleichzeitige Verarbeitung ist begrenzt (Semaphore).
- Auslieferung nur an berechtigte Betrachter, mit `nosniff`, `Content-Security-Policy: sandbox` und festem Content-Type. Pfade werden gegen Path Traversal geprüft.

## HTTP

- Strikte CSP mit Nonces (keine externen Skripte, Schriften lokal gebündelt: keine Google-Fonts-Anfragen)
- `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy: same-origin`, COOP/CORP, `Permissions-Policy`
- HSTS, sobald über HTTPS ausgeliefert
- Origin-Prüfung für **alle** schreibenden Requests (zusätzlich zur CSRF-Prüfung von SvelteKit)
- Nicht-Upload-Requests sind auf 1 MB Body begrenzt
- `noindex` für alles, `robots.txt` sperrt Crawler

## Container

- App läuft als unprivilegierter Benutzer (`PUID`/`PGID`), Root-Dateisystem read-only, alle Linux-Capabilities entfernt, `no-new-privileges`
- Datenbank nur im internen Docker-Netz, App-Port standardmäßig nur auf `127.0.0.1`
- Healthchecks, Log-Rotation

## Bekannte Grenzen

- Rate-Limits und WebAuthn-Challenges liegen im Speicher. Das passt für eine App-Instanz. Für mehrere Instanzen Redis ergänzen.
- Ein weitergegebener QR-Link funktioniert, bis der Organisator einen neuen Code erzeugt oder ein Ablaufdatum greift.
- `APP_SECRET` darf nach der Ersteinrichtung nicht geändert werden (Schlüssel-Rotation ist noch nicht implementiert).
