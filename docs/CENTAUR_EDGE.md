# Centaur Edge (`/edge`)

Social Edge is Fourcast's verified social-positioning surface, built on the
[Centaur](https://www.centaur.io) API for the Centaur Builder Challenge
(closes 2026-12-16 23:59 UTC).

## What it shows

Centaur turns public trader posts on X and Telegram into structured,
source-backed trade events, open positions, and aggregate stats. `/edge`
joins four Position Intelligence views — computed server-side by Centaur —
with the partner feed evidence and per-trader verified track records:

| View | Endpoint | Question it answers |
|---|---|---|
| Smart money vs crowd | `GET /v2/signals/smart-money` | Where top leaders + same-asset specialists position against the rest of eligible tracked traders |
| Crowd fade | `GET /v2/signals/crowd-fade` | Where positioning is crowded, and the opposite fade direction |
| Early opportunities | `GET /v2/signals/early-opportunities` | Lightly held assets already moving ≥5% in the held direction (7d window) |
| Trending | `GET /v2/signals/trending` | Assets where net open trader count is shifting fastest |

Supporting reads: `GET /v2/assets` (ID → ticker/name resolution),
`GET /v2/feed` (source-message groups with extracted events), and
`GET /v2/traders/stats` (1D/7D/30D verified performance per trader).

## Files

- `services/centaurService.js` — read-only client over `fetchWithBudget`
  (60s cache, `x-api-key` auth, graceful null on failure).
- `app/api/edge/route.js` — assembles views + asset resolution + per-asset
  feed evidence + trader stats into one payload. Sanitizes `source.text`
  (Telegram HTML subset / escaped entities) before it reaches the client.
- `app/edge/page.js` — the board: consensus table, three signal columns,
  expandable source-linked evidence per asset.

## Honesty notes

- Centaur data is **self-reported public trades** from a curated trader set —
  not complete records, not on-chain wallets. The page says so.
- Without `CENTAUR_API_KEY` the route returns `configured:false` and the
  page renders a setup card. No demo data is fabricated.
- Feed `source.text` is sanitized server-side; source links open the
  original X/Telegram post.
