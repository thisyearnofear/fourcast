# Centaur Edge (`/edge`)

Social Edge is Fourcast's verified social-positioning surface, built on the
[Centaur](https://www.centaur.io) API for the Centaur Builder Challenge
(closes 2026-12-16 23:59 UTC).

## What it shows

Centaur turns public trader posts on X and Telegram into structured,
source-backed trade events, open positions, and aggregate stats. `/edge`
joins four Position Intelligence views — computed server-side by Centaur —
with source-linked feed evidence and per-trader verified 1D/7D/30D track records:

| View | Endpoint | Question it answers |
|---|---|---|
| Smart money vs crowd | `GET /v2/signals/smart-money` | Where top leaders & specialists disagree with the crowd |
| Crowd fade | `GET /v2/signals/crowd-fade` | Where the crowd is crowded and which side smart positioning leans |
| Early opportunities | `GET /v2/signals/early-opportunities` | Lightly held assets already moving in the held direction |
| Trending positioning | `GET /v2/signals/trending` | Where net open trader count is shifting fastest |

On top of the live views, Social Edge adds:
- **Lead Divergence spotlight** with an opposing Smart-vs-Crowd tension bar, asset switcher, **Compare on Markets** bridge (`/markets?q=<symbol>`), and client-side **SHA-256 thesis receipt sealing** (`fourcast.social-edge.thesis.v1`).
- **On-demand receipt hydration** (`GET /api/edge?assetId=<id>`) so expanding any row fetches asset-filtered Centaur posts + trader stats if not already in the global feed window.
- **1D · 7D · 30D accountability switcher** driving both the Live Audited Receipts grid and the **Verified Callers vs Sharpest Fades** scoreboard.
- **Shareable OG receipt cards** via `GET /api/og?type=edge-receipt` (1200×630 PNG) and route metadata (`/api/og?type=route&name=edge`).

## Files

- `services/centaurService.js` — read-only client over `fetchWithBudget` (`x-api-key` auth, 60s cache, graceful null on failure).
- `services/edgeAggregator.js` — 2-stage parallel assembler (runs `resolveAssets`, `getTraderStats`, and missing Smart Money feed backfill concurrently), strips Telegram HTML + trailing `t.co` shortlinks, and exposes `getEdgePayload()` + `getAssetEvidence(assetId)`.
- `app/api/edge/route.js` — `GET /api/edge` (and `?assetId=<id>`) with `Cache-Control: public, s-maxage=60, stale-while-revalidate=600`.
- `app/api/og/route.js` — `type=route&name=edge` and `type=edge-receipt` dynamic OG image generation.
- `app/edge/page.js` — Server Component entry point that SSR-hydrates `EdgeBoardClient` with zero client-fetch skeleton delay.
- `app/edge/EdgeBoardClient.js` — interactive workbench over Fourcast's WebGL `LiquidField` and frosted `GlassPanel` instruments.

## Honesty notes

Centaur extracts *self-reported* public trades from curated X and Telegram
accounts — not complete exchange books or wallets. That caveat is surfaced
directly in the page footer, and every position links back to its source post
so readers can inspect the raw claim alongside the trader's verified record.
