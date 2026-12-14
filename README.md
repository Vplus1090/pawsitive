# 🐾 PAWSITIVE — Global Community Animal Welfare & Wildlife Pokédex App

[![npm version](https://img.shields.io/badge/npm-v1.0.0-cb3837.svg)](https://www.npmjs.com/)
[![Node.js](https://img.shields.io/badge/Node.js-v22%2B-green.svg)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-blue.svg)](https://react.dev/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-v4-38bdf8.svg)](https://tailwindcss.com/)
[![MongoDB](https://img.shields.io/badge/Database-MongoDB-47A248.svg)](https://www.mongodb.com/)

**Pawsitive** is a borderless, mobile-first community animal welfare and wildlife Pokédex web app. Anyone, anywhere in the world can spot and catalog local wildlife, post real-time animal aid requests, coordinate care with nearby helpers, and earn verified PawPoints and tiered badges.

---

## ⚡ Quick Start

### 1. Configure Environment
Copy `.env.example` to `.env` and configure MongoDB and (optionally) Gemini Vision AI:

```bash
cp .env.example .env
```

```env
MONGODB_URI=mongodb://127.0.0.1:27017/pawsitive
MONGODB_DB=pawsitive
JWT_SECRET=your-strong-secret-here
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-2.5-flash
SEED_DEMO_DATA=false
```

> **Note:** When `GEMINI_API_KEY` is set, species recognition and deed proof photo verification run against the **Gemini Vision API**. When omitted, Pawsitive honestly falls back to heuristic hints and community peer verification without fabricating AI confidence scores.

### 2. Install & Run

```bash
# Install dependencies
npm install

# Run the production full-stack app
npm start
```

Or run in concurrent live-reload development mode:
```bash
npm run dev
```

Run the automated MongoDB & economy validation test suite:
```bash
npm test
```

---

## NPM Scripts & CLI Reference

| Command | Action |
|---|---|
| `npm start` | Launches the unified server via `bin/cli.js`, compiles assets if needed, prints phone Wi-Fi port links, and serves both frontend and API on a single port. |
| `npm run dev` | Runs both Node.js Express server (`:5001`) and Vite React client (`:5173`) concurrently with hot module replacement (HMR). |
| `npm test` | Runs the automated MongoDB, PawPoints anti-abuse, rarity, streak, badge, and geolocation test suite against an isolated `pawsitive_test` database. |
| `npm run build` | Compiles frontend assets into `dist/` with Vite and Tailwind v4. |
| `npx pawsitive` | Direct CLI executable command configured via `"bin": { "pawsitive": "./bin/cli.js" }`. |

---

## 🌟 Core Features

- **Borderless Feed & Live Map**: Filter aid requests and completed deeds globally or by proximity (`5 km`, `25 km`, `100 km`), urgency (`Low`, `Normal`, `Urgent`, `Critical`), and help category (`Feed`, `Shelter`, `Rescue`, `Clothes`, `Vaccine`, `Adopt`). Claim open requests ("I'm On My Way"), coordinate in chat, and verify deeds with before/after photo checks.
- **130-Species Wildlife Pokédex with Rarity Tiers**: Catalog mammals, birds, insects, reptiles, and amphibians across `Common`, `Uncommon`, `Rare`, and `Exotic` tiers. Species level up to `Lv.50` as you record sightings.
- **Gemini Vision AI + Community Peer Verification**: Multimodal species identification with safety/welfare tips and proof-photo deed comparison, paired with SHA-256 duplicate photo blocking and peer "Paw Up" endorsements.
- **Balanced PawPoints Economy & Anti-Abuse Guardrails**:
  - Rarity-scaled first-discovery bonuses (`+20` to `+100 PAW`).
  - Daily per-species scan caps with diminishing returns, duplicate-photo rejection, self-resolve delta enforcement (preventing double-dipping), and substantive comment caps.
  - Progressive Trainer RPG leveling (`Stray Scout` → `Paws Legend`), daily care streaks (`+10` to `+50 PAW`), and 16 tiered data-driven badges.
- **Mobile-First 8-Bit UI + Desktop Toggle**: Designed for smartphone viewports with PWA support, haptic/8-bit Web Audio feedback, and a desktop Handheld / Full View switcher.
