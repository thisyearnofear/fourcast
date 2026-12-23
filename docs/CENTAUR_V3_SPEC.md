# Social Edge v3 — winner-inspired feature specs

Internal spec. Grounded in the live Centaur v2 OpenAPI
(`https://api.centaur.io/v2/openapi.json`, pulled 2026-12-23).

Context: post-mortem in [`CENTAUR_POSTMORTEM.md`](./CENTAUR_POSTMORTEM.md).
v2 shipped Edge Verdicts, first-vs-late call order, and shareable verdict
links. This doc specs the remaining winner patterns, adapted to Fourcast.

---

## Spec 1 — Trader Pods ("don't copy the leaderboard, copy a pod")

**Inspiration:** Tawam (2nd place). **Hook:** pick 3–5 traders; see whether
the *team* beats the leaderboard average, without duplicated bets.

### What it computes that Centaur doesn't

- **Pod selection under an independence constraint.** A candidate joins the
  pod only if its (assetId, direction) bet set overlaps < 25% (Jaccard) with
  every existing member — Tawam's "superteam" rule, applied to our data.
- **First-call rate per trader.** We already compute `firstCall` /
  `earlierCalls` per receipt; aggregate to "X% of this trader's calls were
  earliest tracked for their side" — the Trellis signal, per trader.
- **Quiet-account filter.** Traders with zero scored positions in the window
  are excluded (Tawam's rule; Centaur's own research shows quiet accounts
  send no usable signals).
- **Pod verdict.** Reuse `computeEdgeVerdicts` scoring on the pod's combined
  book → one `STRONG/FOLLOW/NO EDGE` answer for the *team*.

### Centaur endpoints

| Endpoint | Use |
|---|---|
| `GET /v2/traders` | Trader directory search (name/handle) for the picker |
| `GET /v2/traders/rankings` or `POST /v2/traders/rankings/query` | Cohort ranking by win_rate / avg_return / sharpe over a window |
| `POST /v2/trader-performance/query` | Per-trader metrics: `horizons:["7D","30D"]`, `metrics:[mean_return_pct, median_return_pct, win_rate_pct, return_mean_over_sample_sd]`, `minimumScoredPositions` to enforce the quiet filter |
| `GET /v2/positions` or `POST /v2/positions/query` | Pod book: positions opened in last 90d per member → bet sets for overlap + first-call join |
| `GET /v2/feed` | Pod call tape (reuse existing `getFeed`) |

### Data flow

```
services/edgePods.js (new)
  discoverTraders(query)      → GET /traders (+ /traders/rankings for "top picks")
  scoreTrader(traderId)       → POST /trader-performance/query + positions for firstCallRate
  buildPod(traderIds[])       → validate ≤5 members, pairwise overlap <25%,
                                aggregate metrics, pod verdict, merged call tape
GET /api/edge/pod?t=12,45,67  → cached payload (same SWR pattern as /api/edge)
```

Pods are ephemeral — shareable via `/edge/pod?t=<csv traderIds>` which
resolves server-side (same pattern as `/edge?a=`).

### UI

New `/edge/pod` surface (or a "Pods" tab inside `/edge`):

1. **Picker** — search directory or "auto-pick" top-5 by audited score with
   independence enforced greedily (highest score first, skip if overlap ≥25%).
2. **Pod card** — member avatars + 30D record, overlap matrix warning,
   combined pod verdict strip (reuse verdict component).
3. **Pod tape** — merged member calls, each with `firstCall`/`joiner`
   badges and per-trader audited record.
4. **Share** — `/edge/pod?t=…` unfurls an OG card
   (`type=edge-pod`: pod size, avg win rate, pod verdict).

### Honesty notes

- Pod score is *reconstructed* from Centaur's fixed-window snapshots —
  label "reconstructed from 1D/7D/30D snapshots, not tick data".
- No live execution in v1 (that was Tawam's Hyperliquid leg; Fourcast's
  mandate layer could gate it later — out of scope here).

### Effort: L · Rubric: originality + reach + Centaur-data-drives-it

---

## Spec 2 — Basket Equity Curve + Attribution ("what would copying actually make?")

**Inspiration:** CentaurCurve (3rd place). **Hook:** equity curve of a
trader basket vs benchmark, with per-trader PnL attribution.

### What it computes that Centaur doesn't

- **Reconstructed equity curve.** Pull every position in the pod/book cohort
  via `POST /v2/positions/query` (`state:"any"`, `openedAt` last 90d,
  `measure:{id:"fixed_window_return_pct", horizon:"30D"}` or
  `current_return_pct` for open books), page all results (limit ≤200/cursor),
  equal-weight each call, compound by horizon-maturity date → step curve.
- **Per-trader attribution.** Sum scored returns per traderId → "Trader A
  contributed +8.2pp, Trader B −3.1pp" table.
- **Basket report card.** Win rate, avg/median return, best/worst call,
  open-book unrealized PnL — all vs the same cohort's leaderboard average.

### Centaur endpoints

| Endpoint | Use |
|---|---|
| `POST /v2/positions/query` | The core: complete position selection with `fixed_window_return_pct` / `current_return_pct`, paged via cursor |
| `GET /v2/assets` + `GET /v2/assets/stats` | Benchmark asset resolution (BTC) and stats |
| `POST /v2/trader-performance/query` | Attribution cross-check per member |

### Benchmark caveat (honesty)

Centaur's API exposes position returns, not a price-history endpoint, so a
true BTC buy-and-hold curve may not be reconstructable. Fallback benchmark:
the equal-weight return of *all* tracked traders over the same window
(cross-sectional market proxy). Label whichever is used on the chart.
If `/v2/assets/stats` exposes a 30D/90D asset return, use it for a single
benchmark point annotation instead of a full curve.

### UI

`/edge/curve?t=<pod>` or a "Curve" tab on the pod page:

- SVG/Canvas step-line equity curve (basket vs benchmark), drawn with the
  existing design tokens (no chart lib dependency — the codebase hand-rolls
  visuals).
- Attribution bar table beside it.
- Shareable: `/api/og?type=edge-curve&ret=…&wr=…` PNG card.

### Effort: L (pagination + curve math + attribution) · Rubric: originality + docs/demo

---

## Spec 3 — Thesis layer ("the why", unused endpoints)

**Inspiration:** nobody featured used these — a differentiator.
**Endpoints live but untouched:** `GET /v2/theses`,
`GET /v2/assets/{id}/theses`, `GET /v2/theses/{id}` (with backers),
`GET /v2/signals/leaders-book`, `GET /v2/signals/specialist-ideas`,
`GET /v2/views`, `POST /v2/messages/query`.

### What it adds

- **Verdict drivers get citations.** Each Edge Verdict gains a "thesis"
  driver: "12 tracked traders back 'BTC ETF inflows continue'" linking to
  `/v2/assets/{id}/theses` top live thesis + backer count.
- **Specialist Ideas strip.** `GET /signals/specialist-ideas` is a
  high-conviction cluster signal (min win rate + min same-direction
  specialists params) — a fifth signal view alongside the existing four.
- **Leaders' Book panel.** `GET /signals/leaders-book` — what top-ranked
  traders currently hold in aggregate; complements smart-money-vs-crowd.
- **Thesis expander.** On spotlight, top 1–2 live theses for the asset with
  backer avatars (resolved via `traderStats`) and link to source messages.

### Effort: M · Rubric: Centaur-data-drives-it (deepest endpoint coverage), originality

---

## Spec 4 — No-key preview mode + standalone quickstart

**Inspiration:** CentaurCurve's preview mode — reviewers judge the product
before touching an API key. Directly repairs our "docs and demo" criterion.

- Ship `fixtures/edge-preview.json`: a captured real `/api/edge` payload
  (sanitized, ~200KB) committed to the repo.
- `/api/edge`: when `CENTAUR_API_KEY` is unset, return the fixture with
  `preview: true` instead of `configured: false` (keep the honest
  `configured:false` path behind a `?live=1` flag or env).
- UI: "PREVIEW DATA" badge when `preview:true`; all verdicts/badges/links
  work identically.
- `docs/CENTAUR_EDGE.md` gains a literal 10-minute quickstart: clone →
  `npm ci` → `npm run dev` → open `/edge` (no key needed for preview;
  `CENTAUR_API_KEY` env for live).

### Effort: S · Rubric: docs and demo (the criterion we half-failed)

---

## Spec 5 — MCP / agent surface (TRIAD's CLI+MCP play)

Fourcast already exposes `/api/mcp`. Add edge tools:

- `edge_verdict(asset)` → verdict + drivers + confidence
- `edge_receipts(assetId)` → source-linked calls with firstCall flags
- `edge_pod(traderIds)` → pod metrics (once Spec 1 lands)

Lets any MCP client ask "is there edge on BTC?" and get the one-answer
verdict — the shareable unit becomes an API, not just a page.

### Effort: M (depends on existing MCP tool registry) · Rubric: reach/creativity

---

## Spec 6 — Process fixes (not code)

- Record a 60–90s demo video on day one of any future challenge; the X post
  must contain the video, not just a link.
- Standalone repo mirror or a clearly-marked "run just this" path — judges
  shouldn't have to understand all of Fourcast to evaluate `/edge`.
- Start day one; the last 48h are for demo + submission mechanics only.

---

## Recommended order

| # | Spec | Effort | Why first |
|---|---|---|---|
| 1 | Preview mode + quickstart | S | Cheapest rubric points; unblocks everything else for reviewers |
| 2 | Thesis layer | M | Deepest unused API surface; strengthens verdicts we already ship |
| 3 | Trader Pods | L | The headline feature — the "copy a team" hook |
| 4 | Equity curve | L | The "what would it have made" payoff; builds on pod data |
| 5 | MCP surface | M | After pods exist, expose them to agents |
