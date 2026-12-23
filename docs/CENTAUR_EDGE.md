# Social Edge (`/edge`)

Social Edge is Fourcast's verified social-positioning surface. It is
**provider-agnostic**: Centaur Position Intelligence is the primary source,
[Socialscan](https://docs.socialscan.sh) v3 is the live fallback, and a
committed preview fixture guarantees the board always renders. Originally
built on the [Centaur](https://www.centaur.io) API for the Centaur Builder
Challenge (closed 2026-12-16).

## Try it in 60 seconds (no keys)

```bash
npm install && npm run dev
# open http://localhost:3000/edge
```

With no provider key configured, `/edge` serves the committed snapshot at
`services/socialSignals/fixtures/edge-preview.json` (badge: "preview data").
Set `SOCIAL_SIGNALS_PROVIDER=preview` to force it, or `=socialscan` /
`=centaur` to pin a live provider.

## Provider chain

`getEdgePayload()` (`services/edgeAggregator.js`) tries providers in order —
`centaur` (if `CENTAUR_API_KEY`) → `socialscan` (if `SOCIALSCAN_API_KEY`) →
`preview` (always) — and stamps `provider`/`preview` on the payload so the UI
can badge non-primary sources. A provider failure falls through instead of
blanking the board.

`services/socialscanService.js` normalizes Socialscan's raw call stream
(posts → calls with direction, entry, leverage, price) into canonical feed
items and synthesizes the four signal views itself (consensus, crowded-thin,
first-call-recency, volume). Trader PnL comes from `/v3/traders/{id}/pnl`.
Deeper provider notes: `docs/SOCIAL_DATA_PROVIDERS.md`.

## What it shows

Centaur turns public trader posts on X and Telegram into structured,
source-backed trade events, open positions, and aggregate stats. `/edge`
joins four Position Intelligence views — computed server-side by Centaur —
with source-linked feed evidence and per-trader verified 1D/7D/30D track records.

On top of the raw views, Social Edge computes its own answer layer:

- **Edge Verdicts** — one `STRONG`/`FOLLOW`/`NO EDGE` call per asset with a
  signed score, confidence, and human-readable drivers. Weighs smart-money
  gap, crowd-fade lean (inverted — smart money fades the crowd), early-opportunity
  flow, trending drift, the audited 30D win rate of traders calling the asset,
  and how many of those calls were earliest tracked. Rendered as a verdict
  strip in the spotlight stage and as a per-row badge in the divergence table.
- **First-vs-late call order** — every receipt is indexed against all feed
  events for the same asset+direction: `firstCall` marks the earliest tracked
  call ("Earliest call" badge) and `earlierCalls` counts prior joiners
  ("joiner · N earlier"). Computed in `buildCallIndex`/`annotateCallOrder`
  over a 160-item feed window; "first" means first observed in that window.
- **Shareable verdict links** — `/edge?a=<SYMBOL>` deep-links to an asset's
  spotlight, resolves server-side in `generateMetadata`, and unfurls a
  dedicated `type=edge-verdict` OG card (`/api/og`) with the verdict, score,
  confidence, and lead driver. The spotlight stage has a "Share verdict"
  copy-link button.
- **Thesis layer** — `GET /v2/theses`, `/signals/leaders-book`, and
  `/signals/specialist-ideas` join the payload as `views.theses`,
  `views.leadersBook`, and `views.specialistIdeas`. Live theses are bucketed
  per asset and feed verdict drivers ("N live theses (M backing)"); the board
  renders a Live Theses panel and two extra signal cards (Leaders' book
  confluence + leader portfolios, Specialist ideas).

## Trader Pods (`/edge/pod`)

Tawam-style "copy a team, not a star": pick 3–5 verified traders and measure
the *team*. `services/edgePods.js` + `GET /api/edge/pod` (`?q=` search,
`?ids=` build) produce:

- **Independence score** — mean Jaccard overlap of pod members' asset
  footprints; PASS under 25% (correlated pods are flagged, not hidden).
- **Pod consensus** — assets where ≥2 members align, with support/dissent
  counts and unanimity.
- **Merged call tape** — pod members' recent feed events flattened per
  event (direction, asset, price, source link, timestamp).
- **Audited performance** — `POST /trader-performance/query` win rate and
  mean return at 1D/7D/30D per member.
- Shareable `/edge/pod?ids=…` links.

## Basket Equity (`/edge/curve`)

CentaurCurve-style cohort analytics: `services/edgeCurve.js` +
`GET /api/edge/curve?ids=…` (1–200 traders) produce a step curve of
equal-weight mean fixed-window position returns at 1D/7D/30D
(`POST /positions/query`, one call per horizon), a cross-sectional median
benchmark (honestly labeled — Centaur has no price-history endpoint), and
per-trader PnL attribution with contribution share.

| View | Endpoint | Question it answers |
|---|---|---|
| Smart money vs crowd | `GET /v2/signals/smart-money` | Where top leaders & specialists disagree with the crowd |
| Crowd fade | `GET /v2/signals/crowd-fade` | Where the crowd is crowded and which side smart positioning leans |
| Early opportunities | `GET /v2/signals/early-opportunities` | Lightly held assets already moving in the held direction |
| Trending positioning | `GET /v2/signals/trending` | Where net open trader count is shifting fastest |
| Live theses | `GET /v2/theses` | Multi-backer arguments per asset (side, importance, backers) |
| Leaders' book | `GET /v2/signals/leaders-book` | Leader portfolios + asset confluence |
| Specialist ideas | `GET /v2/signals/specialist-ideas` | Assets proven specialists are calling |

On top of the live views, Social Edge adds:
- **Lead Divergence spotlight** with an opposing Smart-vs-Crowd tension bar, asset switcher, **Compare on Markets** bridge (`/markets?q=<symbol>`), and client-side **SHA-256 thesis receipt sealing** (`fourcast.social-edge.thesis.v1`).
- **On-demand receipt hydration** (`GET /api/edge?assetId=<id>`) so expanding any row fetches asset-filtered Centaur posts + trader stats if not already in the global feed window.
- **1D · 7D · 30D accountability switcher** driving both the Live Audited Receipts grid and the **Verified Callers vs Sharpest Fades** scoreboard.
- **Shareable OG receipt cards** via `GET /api/og?type=edge-receipt` (1200×630 PNG) and route metadata (`/api/og?type=route&name=edge`).

## Files

- `services/centaurService.js` — read-only client over `fetchWithBudget` (`x-api-key` auth, 60s cache, graceful null on failure). GET views/feed/theses plus POST query primitives (`/positions/query`, `/trader-performance/query`, `/traders/rankings/query`).
- `services/socialscanService.js` — Socialscan v3 fallback provider: call-stream normalization, view synthesis, trader PnL.
- `services/socialSignals/preview.js` + `fixtures/edge-preview.json` — committed snapshot powering no-key preview mode.
- `services/edgePods.js` — pod builder (independence, consensus, tape, audited stats).
- `services/edgeCurve.js` — basket step-curve + attribution over `positions/query`.
- `services/edgeAggregator.js` — provider chain (`buildWithProviders`), 2-stage parallel assembler (runs `resolveAssets`, `getTraderStats`, thesis/specialist reads, and missing Smart Money feed backfill concurrently), strips Telegram HTML + trailing `t.co` shortlinks, annotates call order, computes Edge Verdicts, and exposes `getEdgePayload()` + `getAssetEvidence(assetId)`.
- `app/api/edge/route.js` — `GET /api/edge` (and `?assetId=<id>`) with `Cache-Control: public, s-maxage=60, stale-while-revalidate=600`.
- `app/api/edge/pod/route.js` — `GET /api/edge/pod?q=` (trader search) / `?ids=` (pod build).
- `app/api/edge/curve/route.js` — `GET /api/edge/curve?ids=` basket curve + attribution.
- `app/api/mcp/route.js` — MCP tools `edge_verdict`, `edge_receipts`, `edge_pod`.
- `app/api/og/route.js` — `type=route&name=edge`, `type=edge-receipt`, and `type=edge-verdict` dynamic OG image generation.
- `app/edge/page.js` — Server Component entry point that SSR-hydrates `EdgeBoardClient` with zero client-fetch skeleton delay.
- `app/edge/EdgeBoardClient.js` — interactive workbench over Fourcast's WebGL `LiquidField` and frosted `GlassPanel` instruments.


## Verdict track record (sealed + reconciled)

Every verdict the board computes is a claim — so the product scores its own
claims. The daily reconcile cron (`/api/edge/thesis/reconcile`, 12:30 UTC):

1. **Reconciles** due sealed theses and verdicts against current view-row
   prices (Centaur has no quote endpoint — prices ride inside signal view
   rows only, so assets outside the view universe stay honestly pending).
2. **Seals** today's actionable verdicts (`STRONG`/`FOLLOW` with a side) as
   SHA-256 snapshots with spot price, drivers, and score — deduped per asset
   (same side within 7D is the same call; a flip is a new one). `NO EDGE` is
   an abstention and is never sealed: you cannot score sitting out.
3. Outcomes land at 7D/30D: signed return beyond ±0.05% → correct/incorrect,
   inside → flat. Hit rates count decided outcomes only.

`GET /api/edge/verdicts` serves the sealed calls plus aggregate hit rates —
overall and split by label, because whether `STRONG` actually outperforms
`FOLLOW` is the epistemically interesting question. The verdict strip in the
spotlight carries the aggregate line ("sealed track record · 7D 62% correct
(n=21)"), and the `edge_verdict` MCP tool returns the same track record so
agents can weight the call by its measured reliability.

## Forecast pipeline integration

`/api/analyze` enriches every forecast whose market title matches a tracked
asset: `findSocialEdgeForQuery` builds a prompt summary (edge verdict +
drivers, smart-vs-crowd decomposition when the provider supports it, plus up
to three source-linked calls annotated with audited 30D win rates) injected
into the Venice synthesis context. The same object rides the analysis
response as `social_edge` (verdict, views, evidence count, provider) and is
rendered in the markets UI analysis panel — verdict badge, smart/crowd
directions, and a link back to the asset's edge board — so the evidence the
forecast consumed is visible where the trade decision happens.

Provider-agnostic end to end: enrichment follows the same provider chain as
the board (no Centaur-key gate), and synthesized fallback rows degrade to
consensus counts rather than fake smart-vs-crowd decomposition. Non-blocking
— capped at 2.5s, null on miss.

## Honesty notes

Centaur extracts *self-reported* public trades from curated X and Telegram
accounts — not complete exchange books or wallets. That caveat is surfaced
directly in the page footer, and every position links back to its source post
so readers can inspect the raw claim alongside the trader's verified record.
