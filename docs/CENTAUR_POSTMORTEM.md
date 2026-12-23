# Post-mortem: Centaur Builder Challenge (Dec 2–16, 2026)

**Internal doc. Not for publication.**

## What we shipped

**Social Edge** (`/edge`) — a verified-trader consensus board on the Centaur v2 API:
four Position Intelligence views (smart money vs crowd, crowd fade, early
opportunities, trending positioning) joined with source-linked trade evidence,
per-trader 1D/7D/30D track records, SHA-256 thesis receipts persisted to Turso,
shareable OG receipt cards, and automated 7D/30D outcome reconciliation.

Live at `fourcastapp.vercel.app/edge`. Submitted on time (registration, X demo
post tagging @centaur_io, DM with links). Did not place — not in top 3, runners-up,
or honourable mentions.

## Judging rubric (4 × 25%)

| Criterion | Our score | Notes |
|---|---|---|
| Centaur data drives it | ~pass | Used `/signals/*`, `/feed`, `/traders/stats`, `/assets`; wired into `/api/analyze`. But mostly re-rendered Centaur's own computed views. |
| Originality, creativity, reach | **fail** | "Social trading dashboard" was one of Centaur's own suggested example ideas — we built the example. No one-sentence hook, no shareable artifact, low-reach account, no demo video in the post. |
| Works end-to-end | pass | Live in production, real data, honest degradation without a key. |
| Docs and demo | partial | `CENTAUR_EDGE.md` is internal architecture docs; no standalone 10-min builder quickstart; no public demo video. |

## What the winners did better

| Build | Place | The hook | What it computes that Centaur doesn't |
|---|---|---|---|
| **Trellis** (@Timidan_x) | 1st, $4k | "Is the trader you follow actually first, or repeating someone else?" Put traders in a "pod" | First-call vs late-joiner timing per trader per asset |
| **Tawam** (@IamAlikeX) | 2nd | "Don't copy the leaderboard, copy a team" | Team selection under independence constraint (bet overlap <25%), first-call rate, win rate, quiet-account filter; practice + live Hyperliquid copy |
| **CentaurCurve** (@DMLDeFi) | 3rd | "Smart money equity curve simulator & attribution terminal" | Reconstructed equity curve of a trader basket vs BTC buy&hold, per-trader PnL attribution; preview mode works without API key |
| Long Story Short, **TRIAD**, Chiron, Recount, Metabook | honourable | — | TRIAD: single FOLLOW/FADE/NO EDGE verdict + `/v/<ticker>` shareable links + MCP server. FinX Draft (not featured but instructive): fantasy league, squad link unfurls on X |

### Patterns across every featured build

1. **A single legible question** answerable in one sentence. Judging rewards a
   crisp story; "see whose opinion is worth following" is a feature list.
2. **An answer, not a dashboard.** Winners compute something Centaur doesn't:
   timing (first vs late), selection (which team), curves (equity vs benchmark),
   verdicts (FOLLOW/FADE), scores (fantasy points).
3. **A shareable atomic unit.** Squad link that unfurls (FinX), `/v/<ticker>`
   verdict page (TRIAD), pod of traders (Trellis), PNG equity card (CentaurCurve).
4. **Standalone repo + 10-minute README + no-key preview mode.** CentaurCurve
   boots in preview mode so reviewers judge the product before touching an API
   key. Our README documents all of Fourcast; `/edge` can't be run alone.
5. **Demo video in the X post.** Every featured build had one; our post was
   text + link.
6. **Started early.** Our entire build landed in the final ~20 hours (first
   commit 03:12 UTC Dec 16, last 23:16 UTC — 43 min before close). No iteration,
   no polish pass, no second demo.

## Root cause

We optimized for engineering impressiveness (receipts, reconciliation, OG cards)
inside an existing product, while winners optimized for **one idea + a
60-second try + a shareable artifact**. The rubric paid 50% for the latter
(originality/reach + docs/demo).

## Lessons for next time

1. The idea is half the score. Pick a one-sentence question Centaur data can
   answer that Centaur doesn't already answer for you.
2. Ship standalone: own repo, own README, preview mode without a key.
3. Build the shareable unit first (link, card, badge), then the app around it.
4. Start day one; leave the last 48h for demo video + submission mechanics.
5. Use more of the API surface to compute, not just display.
