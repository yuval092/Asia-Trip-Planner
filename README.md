# Asia Backpacking Trip Planner v6.0

> Plan, score, and optimize a multi-month Asia backpacking itinerary against a transparent, 9-axis scoring model with 8 hard constraints — now with cost-based transport, AI-powered itinerary modification, 41 regions across 15 countries, and 1640 transport cost pairs.

The planner is a single-page web app: pick regions on an interactive map, sequence them into a timeline, and get an instant score that breaks down weather, transport, cost, social, activity, diversity, risk, festival, and visa quality. When you want a second opinion, fire up the optimizer (Greedy / Simulated Annealing / Genetic Algorithm) or ask the AI assistant to build or modify your itinerary.

---

## Quick Start (Local Setup)

### Prerequisites

- **Node.js 20+** (or **Bun 1.2+** — recommended, faster)
- **Git** (to clone the repo)

### Step 1 — Clone & Install

```bash
git clone <repo-url>
cd asia-backpack-trip-planner

# Install dependencies (Bun recommended)
bun install

# Or with npm:
# npm install
```

### Step 2 — Set Up the Database

The project uses Prisma with SQLite (no external database server needed — it's a local file).

```bash
# Create the SQLite database and apply the schema
bun run db:push

# Or with npm:
# npx prisma db push
```

This creates `db/dev.db` with the `Trip`, `Visit`, and `ShareLink` tables.

### Step 3 — Start the Dev Server

```bash
bun run dev
```

The app runs on **http://localhost:3000**. Open it in your browser.

### Step 4 — Explore

1. Click **📚 Examples** in the sidebar → load "Thailand Loop"
2. Click **📊 Score** to see the 9-axis breakdown
3. Click **⚡ Optimize** → run Simulated Annealing → apply a variant
4. Click **🤖 AI Assistant** → ask it to "Create a 2-week Japan itinerary"
5. Click **🗺️ Regions** to browse all 41 regions
6. Press **⌘K** (or Ctrl+K) for the command palette

### Environment Variables

The `.env` file contains:

```
DATABASE_URL="file:./db/dev.db"
```

No API keys are needed — the AI assistant uses the free `z-ai-web-dev-sdk` which is bundled with the project.

### Production Build

```bash
bun run build
bun run start
```

---

## Docker Setup

The project can be run entirely with Docker — no local Node.js/Bun installation needed.

### Quick Start with Docker

```bash
# Build and run with a single command
docker compose up

# Or build manually
docker build -t asia-backpacker .
docker run -p 3000:3000 -v $(pwd)/db:/app/db asia-backpacker
```

The app will be available at http://localhost:3000.

### What's included

- Multi-stage Docker build (builder + runner)
- SQLite database persisted via Docker volume
- Production standalone Next.js server
- Automatic database migration on startup

### Details

- **Image**: `oven/bun:latest` for both build and runtime stages.
- **Build stage**: runs `bun install` + `bun run build` (Next.js standalone output).
- **Runtime stage**: copies the standalone server + traced `node_modules` + `public/` + `.next/static/`, plus the `prisma/` schema. The `prisma` CLI is installed globally so the container can run `prisma db push` on startup before launching `bun server.js`.
- **Persistence**: the `db-data` named volume is mounted at `/app/db`, so the SQLite file (`dev.db`) survives container rebuilds and restarts. Wipe it with `docker compose down -v`.
- **Configuration**: all runtime config is delivered via environment variables (`DATABASE_URL`, `NODE_ENV`, `PORT`, `HOSTNAME`) in `docker-compose.yml`.
- **Healthcheck**: the compose service defines a healthcheck that pings `http://localhost:3000` every 30s.

### Useful commands

```bash
# Build (no cache) + start in background
docker compose up -d --build

# Tail logs
docker compose logs -f app

# Stop and remove containers (DB volume preserved)
docker compose down

# Stop and also wipe the DB volume
docker compose down -v
```

---

## Features

- **41 regions across 15 countries** — Thailand, Vietnam, India, Nepal, Sri Lanka, Cambodia, Laos, China, Taiwan, Japan, Philippines, Indonesia, Mongolia, Georgia, Kyrgyzstan. Each region has an emoji, weather data (24 records), costs, social scores, activity scores, and transport costs.
- **Cost-based transport model** — 1640 directed transport cost pairs (every A→B combination). The score factors in both cost and duration (≤48h). Supports route chaining (A→C→B if direct doesn't exist).
- **Interactive map** — Planning vs Itinerary mode toggle, custom emoji pins, route lines, weather overlay, 5 tile layers (light/dark/terrain/satellite/streets), collapsible legend, hidden regions.
- **Region Detail View** — full-page view with weather charts, activity radar, cost breakdown, social scores, festivals, transport connections, and visa info.
- **Regions Browser** — browse all 41 regions grouped by country with search and filter.
- **Itinerary builder** — add regions via dropdown dialog (no map required), set durations and gaps, reorder with ↑/↓ buttons, auto-order by geography/weather/festival, undo & redo (survives page reload).
- **9-axis score** — Weather, Transport, Cost, Social, Activity, Diversity, Risk, Festival, Visa. Transparent, weight-based, debounced 200ms recompute.
- **8 hard constraints** — 3 BLOCK (altitude, visa overstay, seasonal road) + 5 WARN. Individually overridable.
- **Optimizer (Web Worker)** — Greedy, Simulated Annealing, Genetic Algorithm. Runs off-main-thread with progress streaming. Extended parameters (constraints, target score, region bounds, preferences). Detailed change explanations with score deltas.
- **AI Planning Assistant** — chat with an LLM that can modify your itinerary. Describe a trip ("Create a 6-week beach itinerary") and click "Apply Changes" to execute. Uses the free z-ai-web-dev-sdk.
- **Backend API** — Trip CRUD, share links (8-char codes, 90-day expiry), iCal export (RFC 5545), JSON export.
- **Data editors** — 8 editors with single-entry insertion, JSON import/export, and localStorage persistence.
- **26 example itineraries** — curated starting points including 8 six-month+ long trips, covering all trip styles.
- **Compare mode** — save and compare itineraries side-by-side including cost.
- **Dark mode** — system-aware with manual toggle.
- **Command palette** — ⌘K to jump anywhere.
- **Error boundary** — graceful error handling prevents white-screen crashes.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16 (App Router, Turbopack) |
| Language | TypeScript 5 |
| UI | React 19, Tailwind CSS 4, shadcn/ui (Radix primitives) |
| State | Zustand 5 (itineraryStore, scoreStore, uiStore, dataOverridesStore) |
| Maps | Leaflet 1.9 + react-leaflet 5 |
| Charts | Recharts 2 |
| Database | Prisma 6 + SQLite |
| AI | z-ai-web-dev-sdk (free, no API key needed) |
| Optimizer | Web Worker (SA/GA off main thread) |
| Icons | lucide-react |
| Animations | framer-motion |
| Runtime | Bun (dev) / Node (production standalone) |

The scoring engine, hard constraints, and optimizer are **pure functions** with zero side effects.

---

## Documentation

| Document | What it covers |
| --- | --- |
| [docs/user-guide.md](docs/user-guide.md) | Building itineraries, map modes, region detail, hiding regions, optimizing, AI assistant, data editing, keyboard shortcuts |
| [docs/dev-guide.md](docs/dev-guide.md) | Architecture, project structure, state stores, how to add features |
| [docs/data-schemas.md](docs/data-schemas.md) | TypeScript interfaces and sample records for all data sources |
| [docs/troubleshooting.md](docs/troubleshooting.md) | Common issues and fixes |
| [CHANGELOG.md](CHANGELOG.md) | Release history |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to contribute, code style, test setup |

All docs are also rendered in-app under the **Docs** view.

---

## Testing

```bash
# Run all tests (149 tests across 17 files)
bun run test

# Run tests in watch mode
bun run test:watch

# Lint
bun run lint
```

Tests cover: scoring engine, hard constraints, optimizer operations, undo/redo, data integrity, transport costs, and UI component flows.

---

## License

MIT © Asia Backpacking Trip Planner contributors. See [LICENSE](LICENSE) for details.
