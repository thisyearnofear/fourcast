# Social-trade data providers — alternatives to Centaur

Internal research doc (2026-12-23). Goal: reduce single-vendor risk on the
`/edge` Social Edge surface — Centaur is the only source today; if their API
degrades or terms change, the whole surface goes dark.

## The problem Centaur actually solves

Centaur's moat isn't trade data (that's on-chain) — it's the **extraction
layer**: turning public trader *posts* on X and Telegram into structured,
source-linked trade events, then scoring them at 1D/7D/30D. Any replacement
must cover three layers:

1. **Call extraction** — post text → {asset, direction, entry, source URL}
2. **Trader identity** — handle → profile, track record, audience
3. **Outcome scoring** — fixed-window returns on every call

## Alternatives surveyed

| Provider | What it covers | vs Centaur | Access |
|---|---|---|---|
| **Socialscan** (`docs.socialscan.sh/v3`) | Closest competitor. `GET /v3/calls` — calls from X, Telegram, news, GMGN/Axiom callouts, structured with entry/targets/stop, `priceNow`/`changePct`/`outcome` grading. `GET /v3/traders/{id}/pnl`, `/pnl/calendar`, `/pnl/tokens`, `/posts`, `/wallets` (verified wallets per trader). WS streams for posts/calls/trades. | Same extraction layer + *verified wallets* + PnL calendars — arguably deeper. Different asset model (token IDs like `tok_hyperliquid_BTC`). Stocks/ETFs/indices covered too. | REST + WS, one API key, shared balance with v2. Pricing not public — contact. |
| **Edgelist** (`edgelist.io`) | "The API for social trading." Verified trader wallets, PnL (24h/7d/30d), holdings, calls stream, leaderboards by net flow, token boards. | Wallet-anchored rather than post-anchored — stronger identity, weaker "what did they *say*" narrative. | REST + WS, API key. |
| **FOMO API** (`fomoapi.io`) | fomo.family traders only: both-chain wallets, realized PnL, live holdings, position history, theses (`/v2/thesis` — the *why* in trader's words), REST+WS. | Narrow universe (one platform) but adds a thesis layer Centaur lacks. | One API key, 6 chains. |
| **CabalSpy KOL API** (`cabalspy.xyz/kol-api`) | 6,000+ labeled KOL/Smart Money/Whale wallets on Solana/BNB/Base/ETH/Robinhood/Elysium. Wallet trades, holdings, PnL, leaderboards, cluster/bundle detection. | Wallet-level truth, no post extraction. KOL set overlaps but isn't identical to Centaur's curated posters. | REST+WS, 30+ endpoints. |
| **Kopyon** (`kopyon.com/api`) | Copy-trading leads + leaderboard traders from 12 exchanges/chains, open positions, one JSON schema, change stream. | Venue-anchored (exchange leaderboards), not social-post anchored. | REST + stream. |
| **StalkChain** (`stalkchain.com/api`) | FOMO-trader wallets/PnL/theses/holders via aggregated tools. | Narrow (FOMO only). | Pay-per-call credits. |
| **Nansen** | Smart-money labels, token god mode, wallet PnL — the institutional standard. | No social-post layer; wallet/flow intelligence. Priced for teams ($1k+/mo tiers historically). | API, sales-gated. |
| **Arkham / Helius / Covalent** | Wallet labeling (Arkham), Solana parsed transactions + wallet tracking (Helius), multi-chain portfolios (Covalent). | Infrastructure layer — useful as *enrichment*, not a Centaur replacement. Arkham has a free API tier; Helius free tier exists. | Mixed free/paid. |
| **Direct X/Telegram scraping** | DIY extraction via X API v2 filtered stream + Telegram MTProto. | Full control, highest cost: X API is expensive, Telegram needs account risk, and you'd rebuild Centaur's extraction+scoring. Not recommended except as last resort. | — |

## Recommended architecture: provider-agnostic signal layer

Don't replace Centaur — **abstract it**. `/edge` already degrades honestly;
make the degradation *redundant*.

```
services/socialSignals/
  index.js               — provider registry + getSignalsProvider()
  normalize.js           — canonical SignalEvent/TraderStat/Asset shapes
  centaur.js             — wraps services/centaurService.js (primary)
  socialscan.js          — GET /v3/calls, /v3/traders/{id}/pnl (env: SOCIALSCAN_API_KEY)
  preview.js             — committed fixture payload (no key needed)
```

**Canonical shapes** (what `/edge` consumes — Centaur fields renamed):

```ts
type SignalCall = {
  trader: { id, name, slug, avatarUrl, platform }
  assetId, assetSymbol
  direction: 'long'|'short'
  price, quoteSymbol, timeOfEvent, sourceUrl, sourcePlatform, text
  firstCall?: boolean, earlierCalls?: number   // computed post-hoc, provider-agnostic
};
type TraderStat = { traderId, d1, d7, d30: {winRatePercentage, averageReturnPercentage, positionsCount}, directionBias, tags };
type PositioningView = { kind: 'smartMoney'|'crowdFade'|'early'|'trending', assetId, direction, gap?, traderCount, meta };
```

**Fallback ladder:**

1. **Primary:** Centaur (richest view set today).
2. **Secondary (same shape):** Socialscan `/v3/calls` + `/v3/traders/*/pnl`
   when `SOCIALSCAN_API_KEY` is set — covers call extraction + scoring;
   positioning *views* (smart-money vs crowd etc.) are Centaur-computed and
   have no direct equivalent, so the verdict engine recomputes them from
   raw calls (see "view synthesis" below).
3. **Tertiary:** preview fixture (always available, clearly badged).

**View synthesis (the key insight):** Centaur's four `/signals/*` views are
*computed* endpoints — we don't need their exact formulas to be
provider-agnostic. From any provider's raw `SignalCall[]` stream we can
recompute approximations:

- **Trending** = net call count delta per asset over window.
- **Smart money vs crowd** = returns-weighted direction of top-quartile
  traders vs all traders.
- **Crowd fade** = assets where bottom-half win-rate traders crowd one
  side while top-half leans the other.
- **Early opportunities** = lightly-held assets (few distinct callers)
  already moving in the held direction.

This makes the verdict engine itself provider-agnostic — arguably *more*
robust, since we stop trusting a black-box view formula.

## What we'd still lose without Centaur

- The curated trader universe (Socialscan covers X+Telegram broadly —
  likely a superset, but scoring comparability needs validation).
- Centaur's fixed-window snapshot semantics (1D/7D/30D scored returns) —
  Socialscan's `changePct`/`outcome` grading is similar but windows differ;
  our `traderStats` normalization absorbs the difference.
- Equities/ETF coverage — Socialscan claims stocks/ETFs; needs verification
  against our asset universe.

## Suggested rollout

1. Land the abstraction + preview fixture (Spec 4) — zero external deps.
2. Add Socialscan client behind `SOCIALSCAN_API_KEY` — needs a key +
   paid plan decision from you.
3. View synthesis v1 (recompute trending + crowd-fade from raw calls)
   so verdicts survive a Centaur outage.
4. Evaluate Nansen/Arkham only if wallet-level enrichment becomes a
   product requirement — different layer, not a Centaur substitute.
