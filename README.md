# 🌲 MemoryJar – Das kleinste soziale Netzwerk im Zauberwald

**MemoryJar** ist eine Mobile-First Progressive Web App (PWA) zum täglichen Festhalten und Teilen deines schönsten Moments – inspiriert von *Das Beste des Tages*, erweitert um **beliebig viele unabhängige 1-zu-1-Erinnerungsgläser** in einem atmosphärischen Fantasy-Zauberwald.

Keine Feeds, keine öffentlichen Likes, keine Streaks, keine Paywall – 100 % kostenlos und **self-hosted** betreibbar.

---

## ✨ Highlights & Features

- **Beliebig viele 1-zu-1-Gläser (Modell A):** Führe eigene, voneinander getrennte Tagebuch-Gläser mit verschiedenen Lieblingsmenschen – mit strikter Garantie: maximal **ein** gemeinsames Glas pro Personenpaar.
- **Einstieg ohne Registrierungs-Hürde:** Waldgeist-Emoji & Spitznamen wählen und sofort loslegen – oder direkt über einen geteilten Bestie-Link (`/invite/WALD-XXXXX`) beitreten. Optional jederzeit per passwortlosem **Magic-Link (E-Mail)** für Gerätewechsel absicherbar.
- **Echte At-Rest Envelope-Verschlüsselung (AES-256-GCM):** Jedes Glas besitzt einen eigenen zufälligen 256-Bit Data Encryption Key (DEK), der unter dem Server-Master-Key verschlüsselt wird. Jeder Tageseintrag wird per AES-256-GCM inklusive kryptografischer Kontextbindung (AAD: Jar + Autor + Datum) verschlüsselt. In MongoDB liegt niemals Klartext.
- **Achtsames Tagesritual:**
  - Reiner Text ohne Medien-Druck (bis 500 Zeichen).
  - Sofortige Sichtbarkeit des Partner-Moments ohne „Erst schreiben, dann aufdecken“-Zwang.
  - **Slack-Style Emoji-Reactions** unter jedem Moment.
  - **Glühwürmchen-Anstupser (Nudge):** Schicke deinem Bestie ein sanftes leuchtendes Glühwürmchen inkl. Web-Push.
  - **3-Tage-Nachholfenster:** Heute sowie bis zu 3 Tage rückwirkend nachhol- und bearbeitbar (basierend auf dem lokalen Kalenderdatum des Schreibenden).
  - **Restlose Auflösung:** Wird ein Glas aufgelöst, werden das Glas und alle zugehörigen Einträge vollständig aus MongoDB gelöscht.
- **Offline-First PWA:** Installierbar auf iOS & Android mit Service Worker (`@angular/service-worker`), lokalem **IndexedDB-Cache** für Jars & Timelines sowie automatischer **Hintergrund-Synchronisations-Queue** bei Rückkehr aus dem Funkloch.
- **Mobile Touch-UX:** Zentrales Waldlichtungs-Dashboard + flüssiges **horizontales Wischen (Swipe)** zum direkten Wechseln zwischen deinen Gläsern + Daumen-optimiertes Forest-Dock.

---

## 🏗️ Monorepo-Struktur

```text
MemoryJar/
├── apps/
│   ├── backend/         # NestJS 11 + Mongoose + AES-256-GCM + Web Push (VAPID) + Cron-Scheduler
│   └── frontend/        # Angular 19 + Angular Material + Service Worker PWA + IndexedDB Offline-Queue
├── libs/
│   └── shared-types/    # Gemeinsame TypeScript-DTOs, Konstanten & Schnittstellen
├── docker-compose.yml   # Komplettes Self-Hosted Setup (MongoDB + Backend + Nginx PWA)
└── .env.example         # Vorlage für Produktions-Umgebungsvariablen
```

---

## 🚀 Self-Hosting mit Docker Compose

### Option A: Vorgefertigte Images aus GitHub Packages (Empfohlen)

1. `.env` anlegen und eigene Schlüssel eintragen:
   ```bash
   cp .env.example .env
   # Sicheren 256-Bit Master-Key & JWT-Secret generieren:
   openssl rand -hex 32
   ```
2. Container direkt über die GitHub Packages starten (ohne Quellcode kompilieren zu müssen):
   ```bash
   docker compose -f docker-compose.prod.yml pull
   docker compose -f docker-compose.prod.yml up -d
   ```

### Option B: Lokal aus dem Quellcode bauen

```bash
docker compose up -d --build
```

Die PWA ist anschließend unter `http://localhost:8080` erreichbar (für Web-Push und PWA-Installation auf dem Smartphone hinter einem HTTPS-Reverse-Proxy wie Caddy/Traefik betreiben).

---

## 💻 Lokale Entwicklung & Tests

```bash
# Abhängigkeiten installieren
npm install

# Alle Pakete bauen (Shared Types + NestJS Backend + Angular PWA)
npm run build

# Alle Backend- & Frontend-Tests ausführen (nutzt automatisch MongoMemoryServer + Fake-IndexedDB)
npm test

# Entwicklungsserver starten (Backend nutzt ohne MONGODB_URI automatisch eine eingebettete In-Memory-MongoDB!)
npm run start:backend   # API auf http://localhost:3000/api
npm run start:frontend  # Angular PWA mit Proxy auf http://localhost:4200
```
