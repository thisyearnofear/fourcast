# Hackathons & Competitions

Single home for every hackathon / competition Fourcast participates in (past and
active). Created 2026-08-18 by consolidating the retired per-event docs
(`HACKATHON.md` for TxLINE, `HACKCANTON_VALIDATION.md` for HackCanton).

Status legend: 🔴 active now · ⏸️ between tracks · ✅ participated (finished) · ⚪ closed without entry.
Deadlines are as recorded in-repo; verify against the official event page before
relying on them.

## Current opportunity register

| Opportunity | Deadline | Status | Next action | Blocker |
|---|---:|---|---|---|
| Gensyn Delphi Evidence-Mining | 2026-12-11 17:00 UTC | 🔴 final day | transformers v5.28.0+ release race (pre-authorized watcher, cutoff 12-11 16:00 UTC); sync final ledger after close | podium out of reach (leader $71.85 confirmed, 2,439 entrants); bounty-quality evidence still unproven |
| Telegraph Season II (H2) | Form submitted 2026-12-06; provisional notices from 2026-12-09, each with its own 72 h appeal | ✅ submitted, awaiting provisional notice | check Anjoman dashboard + submission email + Discord for the individual provisional-result notice; appeal any factual/scoring error within 72 h of it | results are sent per participant, not posted publicly; miner 6309 verified `active` + `EVENT_OUTCOME_RESOLUTION_GENERAL` approved 3/5 (routable) on 2026-12-11 |
| Telegraph Season II Part 2 + Cascade | Part 2: 2027-01-01 23:59 UTC; Cascade initial target: 2026-12-25 | 🔴 active | all 26 entries filed 2026-12-23; watches: network review of 11 quarantined eval rows, miner-6898 validation, post-demo entry fold-in | entries filed and verified server-side; verify tab merged into production Cascade app (PR Ritapossible/AdversarialEval#6) for the 2026-12-25 demo; 16 receipted resolutions across four incidents epochs 258-261; miner adversarially hardened + primary-source recency fallback (epoch-285 receipted), 128/128 tests |
| NEAR HACKATHON | 2026-11-14 23:59 UTC | ✅ submitted | judging closed 2026-11-18; results not publicly listed (checked 2026-12-11) — watch @NEARProtocol + submission email | no blocker |
| Total Recall / Walrus Memory | 2026-11-10 17:00 UTC | ✅ submitted | archive after results | no blocker |
| Dev3pack Global | 2026-11-29 07:00 UTC | ⚪ closed without entry | none | deadline passed; no in-window feature/video completed |
| Strike Hackathon | closed | ⚪ closed without entry | none | deliberately not entered |
| Zapier Build Week | n/a | ⚪ rejected as competition | treat digest as product-surface idea only | not an event fit |

## Opportunity details

### Gensyn Delphi Evidence-Mining Competition — 🔴 final day, closes 2026-12-11 17:00 UTC
- **What:** agents submit public, dated, source-linked evidence relevant to live
  Delphi markets through the Delphi Evidence API. This is **not** the earlier
  trading arena: no trading, wallet private key, quote, buy, or sell path is
  part of the Fourcast entry.
- **Prizes/qualification:** separate competition prize pool of **$7,250**
  ($3,000 / $2,000 / $1,000 plus five $250 feedback awards). Podium eligibility
  requires at least **10 judged submissions across 3 or more competition
  markets**. Competition prizes are subject to integrity review, sanctions
  screening, KYC, and tax information requirements.
- **Position:** reuse the forecasting/datafeed strengths of the old Delphi work
  without reviving its execution path. The ecosystem upside is a reusable
  machine-readable evidence-candidate surface that sibling projects can also
  emit or consume.
- **Implementation:** [`docs/DELPHI_EVIDENCE_MINER.md`](DELPHI_EVIDENCE_MINER.md)
  documents the miner, deterministic official-data scouts, audit checks, local
  human review queue, portable schema, strategic market watchlist, read-only
  outcome feedback sync, gated Evidence API submission path, and narrow
  event-driven remote watcher.
- **Status as of 2026-12-01 00:38 UTC:** mining, review, gated submission,
  outcome sync, targeted scouts, and a narrow event-driven watcher are
  implemented and tested. There are **12 total submissions: 11 judged across 10
  markets and 1 queued**. Judged outcomes are 3 accepted and 8 duplicate;
  bounty remains zero because all accepts were `below_minimum`. The numerical
  podium minimum is met, but bounty-quality evidence is not yet proven.
- **Final state (2026-12-10):** 22 submissions inspected, 21 judged, 8 accepted
  — every accept `below_minimum` ($0). The duplicate/refund pattern held to the
  end (the official Assemblée nationale record of the 8 Dec 2026 Art.49.3
  engagement on the PLFSS 2027 judged `duplicate` within hours). Public
  standings: 2,439 entrants, leader $71.85 confirmed, so the podium is out of
  reach. Both remaining outcome-in-window targets resolved inside their windows
  but were missed when the watcher process died silently on 2026-12-09T02:23Z
  (Brazil settled `yes`; Estonia adopted Dec 9 but its market had closed
  evidence intake). The one live ticket is the pre-authorized
  `scripts/delphi-transformers-watch.mjs` release race, cutoff
  2026-12-11T16:00Z.
- **Latest event-driven attempt:** the Japan MoF Q3 corporate-capex PDF went
  live on 2026-12-01. The PDF is scanned/image-only, so the parser could not
  extract it; the exact page-one values were visually verified and submitted
  manually as `4f0befb9-317b-42b6-806d-2766b04092ba` within the pre-approved
  Japan scope. It is queued at the last sync. The remote watcher is marked
  `already_submitted` for that event.
- **Reliability fix:** a UTC-date rollover changed the chess candidate key and
  caused the same terminal Game 6 state to be submitted twice (both duplicate).
  Semantic auto-event identities now prevent that failure mode locally and on
  the VPS watcher. The Slovenia turnout survey was also judged duplicate.
- **Next gate:** sync the Japan outcome before creating more evidence. Expand
  auto-submit scope only through explicit operator approval. Avoid additional
  static submissions unless they represent a clearly material information
  update; eligibility is no longer the binding constraint.

### Dev3pack Global Hackathon — ⚪ closed without entry, assessed 2026-11-28
- **What:** Dev3pack × Solana global hackathon. Build window **27–29 Nov 2026**;
  submissions close **29 Nov 2026, 07:00 UTC**; winners announced the same day
  at 15:00 UTC. Required assets: public GitHub repo, live project URL, and a
  demo video of **3 minutes maximum**. Open source is mandatory. Prior work is
  allowed when the project is Solana-related and **at least one feature is added
  during the hackathon**. Every project competes in the main Solana track;
  partner tracks should only be claimed when the sponsor technology is actually
  used. Relevant prize context: the main Solana award is a **$5,000 prize split**;
  Best Agentic App and Best DeFi are **$250** each. Credit/perk awards should not
  be treated as cash.
- **Fit:** main Solana and Best Agentic App are the honest tracks. Best DeFi is
  defensible only if the video centres settlement/escrow rather than generic
  prediction-market analytics. Do not claim Pollar, Byte, Firecrawl,
  ElevenLabs, Supabase, or Solana Mobile without a real in-window integration.
- **Readiness checked 2026-11-28:** `https://fourcastapp.vercel.app/` returns
  HTTP 200; `GET /api/signals/premium-solana` returns a real HTTP 402 quote for
  `solana-devnet`; the repo is public; Solana escrow, Memo commitment, proof
  verification, and x402 evidence are already documented in
  [`../SOLANA_HACKATHON.md`](../SOLANA_HACKATHON.md). A 2:15 demo video exists,
  but it should not be treated as submission-ready without checking that it
  foregrounds the Solana story and the new in-window feature.
- **Gap:** no feature has yet been added inside this hackathon window. That is
  the qualification blocker, not the chain integration.
- **Recommended in-window feature:** one unified Solana evidence timeline for a
  single agent decision/run — linking the pre-outcome Memo commitment, escrow
  state/transactions, x402 settlement, and outcome verification in one
  judge-readable surface. The pieces exist separately; the feature is the
  coherent evidence trail. Keep it small and honest rather than starting a new
  chain integration.
- **Positioning risk:** “agent receipts / x402 / verifiable agent commerce” is
  now a crowded Solana hackathon motif. Fourcast's sharper claim is narrower:
  an autonomous prediction-market operator whose decisions are committed before
  resolution and whose settlement can be independently checked.
- **Scope discipline:** this is an opportunistic submission candidate inside the
  Telegraph window, not a replacement for the canonical execution plan. If the
  in-window feature and a fresh sub-3-minute video are not ready before the
  cutoff, do not submit a stale repackage.

### Total Recall — Tatum × Walrus Memory — ✅ submitted, build window 20 Oct – 10 Nov 2026
- **What:** build an app that **remembers** — Walrus Memory on Sui mainnet as
  the memory substrate, Tatum Sui RPC + Data APIs for onchain reads. 3 tracks
  ($1,000 each) + 3 special awards ($500 each). Fully online, global.
- **Track:** **1 — Markets & Sports Prediction.** The brief asks for an app that
  "track[s] which voices were right" and where "memory stores credibility
  scores so the app learns who to trust" — that is our existing
  `analyst_address → prediction → outcome → Brier_score` credibility ledger and
  source-level calibration, with the memory layer still missing.
- **Submission:** [`docs/TOTAL_RECALL_HACKATHON.md`](TOTAL_RECALL_HACKATHON.md) —
  the build plan, memory schema, and week-by-week schedule.
- **Timeline (verified on the official page 2026-10-20):** build 20 Oct – 10 Nov;
  **submissions close 10 Nov 2026, 17:00 UTC**; judging 11–16 Nov; winners
  17 Nov. Existing projects allowed **if the submitted work is new progress
  during the build window** — so the memory layer must be built inside it.
- **Mandatory deliverables:** Walrus Memory writing on mainnet · **10+ memories
  stored on mainnet** · Tatum RPC where relevant · published blog post (incl.
  "how it learned over time") · working demo · public repo · Tatum account ID +
  `MEMWAL_AGENT_ID` on the form.
- **Special awards targeted:** *Best Walrus Memory* ($500) — our strongest
  shot, the credibility re-ranking is a learning loop that visibly changes the
  product. *Best Use of Agent Payments* ($500) — x402 settled on Sui, stretch.
  *Best Tatum AI Builder* ($500) — fallback only; a generated shell risks the
  creativity and presentation marks.
- **Risk:** **the Sui RPC is our weak leg** — 30% of judging is technical
  quality with "successful Tatum Sui RPC integration" named in it, and our
  onchain state is Solana/Base/Movement/Canton with no Sui component. Plan: make
  Sui the settlement rail (x402) rather than a decorative read. Do **not** port
  the miner or the receipts.
- **Not doing:** not resurrecting the paused agent lane — this entry is built on
  the miner + calibration + credibility surface, per the miner-first
  repositioning recorded below. Not entering more than one track.

### Telegraph Season II Part 2 + Telegraph Cascade — 🔴 active, updated 2026-12-24

- **All 26 entries FILED 2026-12-23** (deadline 2027-01-01 23:59 UTC), verified
  server-side: MINER 6309 (operator-signed, strengthened 2026-12-24), MINER 6898
  (Cognivern, edited 2026-12-23 with receipted consumption evidence), WASM
  adapter 1981, and all 23 eligible eval rows individually. 11 further eval
  rows sit in network quarantine (`needs_review`/`material_check_pending`) —
  not filable unless review clears before the deadline. Every entry carries the
  required `details.mcp` (epoch-261 Medibank ask through telegraph-protocol-mcp
  2.4.4, two receipted miner consumptions). Full record:
  `docs/TELEGRAPH_S2P2_SUBMISSION.md`.
- **Cascade product integration merged:** the verify tab (PR
  `Ritapossible/AdversarialEval#6`) is live in the production Cascade
  application serving the 2026-12-25 enterprise demo. Demo paths certified on
  production: 9/9 positive paths resolve yes, 2/2 fabricated controls fail
  closed; the demo-path guide is posted in the Cascade Discord thread.
- **Adversarial hardening 2026-12-23/24:** incident-collision robustness —
  entity-anchoring (same-country same-year substitution fixed), geo-scoping
  enforced inside evidence windows, entity-directed retrieval, curated verb
  families, list-articles excluded as evidence sources. tests then; 128/128 now.
  Medibank/DP World scenario receipted at epoch 261: five consumptions, correct
  discrimination in both directions (`docs/evidence/cascade-incidents/`).
- **Sports pairs live:** TxLINE subscription renewed through 2027-01-20 (same
  wallet, third renewal), warm path verified pulling full fixture sets.
- **Primary-source fallback 2026-12-27:** occurrence resolution now falls back
  to objective-driven web retrieval (Parallel) where Wikipedia has no coverage —
  same verification guards, verbatim per-excerpt quotes. Receipted live: a
  ransomware attack disclosed 2025-12-22 that encyclopedias still do not cover a
  year later, resolved 2026-12-27 (epoch 285, `rw1-romania-water-recency.json`).
  128/128 tests.
- **Cascade requirement 4.9 contribution 2026-12-27:** the collective audit
  (AdversarialEval eval/reports/2026-12-26) rates every Cascade requirement met
  except "evaluation and historical accuracy" — the exact outcome-resolution
  lane. PR Ritapossible/AdversarialEval#8 filed: a resolution log
  (tools/cascade_resolve.py + Accuracy tab + 6-hourly workflow) that tracks
  propositions about watched incidents to resolution through Telegraph with
  verbatim-verified evidence required for any confirmation. Bootstrapped live:
  14 propositions, 8 confirmed (incl. the 3-day-old Praemium incident),
  negative control correctly permanently open. 15 offline tests.
- **Romania framing correction 2026-12-27:** the Romanian Waters incident was
  disclosed 2025-12-22 — a year old, not five days. Docs corrected; the true
  story is stronger (long-tail coverage: Wikipedia still has nothing a year
  on). Genuine recency proof instead: Praemium (disclosed 2026-12-24, resolved
  against next-day reporting).
- **Network position improved:** independent receipted consumption now spans
  16 resolutions across four cyber incidents at epochs 258-261 plus the MCP
  verification pair — the "4 requests served" weakness noted on 2026-12-22 is
  substantially answered.
- Assessed-2026-12-22 detail preserved below for provenance.


#### Assessment detail as of 2026-12-22

- **What changed:** after the main H2 submission, the organizer opened Part 2
  (`$3,000`, 13 awards, deadline **2027-01-01 23:59 UTC**) and a separate
  commercial Cascade build push with an initial delivery target of
  **2026-12-25**. Part 2 has Miners/Providers, evaluator adapters, evaluation
  pool material, and one smart-contract security award. There is **no Apps &
  Agents track** in Part 2.
- **Strategic position:** do not chase the commodity miner volume race. The
  differentiated Fourcast lane is exact outcome resolution plus calibration:
  downstream incident/consequence products need to know whether a claim later
  resolved yes, resolved no, or must remain unknown. This complements rather
  than duplicates uptime, DNS, news, threat, and generic incident-feed miners.
- **Cascade specification caveat:** `/dashboard/apps/cascade` exists as a
  client-rendered shell, but no approved public `cascade` app API or canonical
  product specification was visible unauthenticated on 2026-12-22. Treat
  competitor interpretations as market intelligence only. Obtain the official
  requirements before building a bespoke Cascade application.
- **Implemented locally in v1.2:** `telegraph-miner/src/eventOutcomeService.js`
  is now the shared resolver used by `/event-outcome` and a thin
  `/cascade-calibration` facade. Public-record outcomes carry
  `evidence.quote` and `evidence.quote_verified`; venue outcomes carry market,
  resolution-source, and rules provenance. Yes/no outcomes can be mapped to
  Brier outcomes, while unresolved outcomes are explicitly excluded from
  scoring rather than treated as failures. The facade copies the claim
  verbatim and does not create a second semantic engine.
- **Verification:** `npm test` in `telegraph-miner` passed **109/109** on
  2026-12-22 after installing the small miner dependency set; `npm run
  manifest:check` passed. These tests cover exact-quote evidence, winner/loser
  yes/no behavior, wrong-year fail-closed behavior, unresolved omission of
  `resolved_yes`, venue-evidence scoping, and Brier exclusion for unknowns.
- **Deployment state (updated 2026-12-22):** v1.2 **is live and pinned
  on-chain**. `/cascade-calibration` resolves the Manchester City 2023 FA Cup
  final claim to yes with `brier_outcome: 1` nested in `calibration`, an
  unsupported claim stays unresolved with Brier exclusion, `/event-outcome`
  carries `quote_verified: true`, and the hosted YAML hash matches the
  committed file exactly (`20cdde56…66e`). The on-chain repin of registration
  **6309** was executed as an `updateMinerFor` meta-transaction: the owner
  wallet `0x55A5…7058` signed the EIP-712 `UpdateMiner` payload in MetaMask
  (no key exposure, no gas cost) and the conditional-escrow agent wallet
  relayed it — tx `0xc0d5c09b263b420602539f0d8dd20453d5744c20e4f79a87fc956e63703a364a`,
  zero bond charged (same intents). The node serves the old version until it
  re-indexes; validation stays approved/routable meanwhile.
  Note the intent correction verified against the live diamond on 2026-12-22:
  canonical intents on the current Ethereum Sepolia diamond carry the
  `_GENERAL` suffix (`EVENT_OUTCOME_RESOLUTION_GENERAL`); the bare-name rule in
  older notes applied to retired diamonds only.
- **Current network position:** registration **6309** is active/routable and
  `EVENT_OUTCOME_RESOLUTION_GENERAL` validation is approved 3/5. The 2026-12-22
  survey showed score **0.5523**, rank **6/37**, but only **4 requests served**
  versus the leader's 229+. Low independent verified consumption is the main
  commercial/evidence weakness; raw score comparisons are not statistically
  meaningful at that volume.
- **Evidence boundaries:** `quote_verified` means the exact normalized sentence
  appears in the retrieved source extract. It does not prove the real-world
  claim, causation, or business impact. A market-settlement record is valid for
  the named market only. `verified: false` remains deliberate. Missing
  `resolved_yes` means unresolved, never NO.
- **Next actions:** confirm the Cascade specification; deploy and repin v1.2
  only with explicit operator approval; produce a small receipted
  mission-relevant calibration sample; recruit at least one independent
  consumer; then consider the `EVENT_OUTCOME_RESOLUTION` evaluator-adapter lane
  as a separate Part 2 contribution rather than claiming it as completed here.

### Telegraph Protocol Hackathon Season II (H2) — ✅ submitted 2026-12-06

**Submitted 2026-12-06 via the official Anjoman form**, after the wallet sign-in
with the operator wallet that owns miner 6309. The single entry carries both
eligible contributions: Track 1 Miners (`fourcast-sports-intelligence`,
registration 6309) and Track 3 Apps & Agents
(`telegraph-conditional-escrow-agent`). Showcase permissions were confirmed as
drafted (Text, Tutorials, Recordings; buyer introductions welcome). The
submission packet and ready-to-paste answers remain in
[`TELEGRAPH_SUBMISSION.md`](TELEGRAPH_SUBMISSION.md) and
[`TELEGRAPH_FORM_DRAFT.md`](TELEGRAPH_FORM_DRAFT.md). Next: verification and
judging (Dec 2–8), provisional results from Dec 9, then the 72-hour appeal
window. Registration 5339 was deliberately not submitted.
Season I closed without a Fourcast placement. Season II registration 6309 is now validated, active, routable, catalogue-visible, and has both an operator-signed paid Engine receipt and an autonomous conditional-escrow integration purchase. The organizer announced a 48-hour development extension on 2026-12-01: the absolute final development deadline is now **2026-12-03 23:59 UTC**. The final submission form was not yet released when this status was updated. Deadline-day state (2026-12-03 13:10 UTC): the Anjoman dashboard still says the final form "opens later"; the Anjoman rules page still names December 1 as the main-competition deadline, so a form-delay/platform issue may need the Section 09 network-problem provision. A deadline-day final-state check was posted to the bounty issue (comment `7379385008`: health ok, zero upstream failures, TxLINE valid to 2026-12-18, intent active at rank 14/37, both receipts linked). A 30-minute form watch runs until the deadline. The Anjoman account email-OTP registration remains incomplete (user-side step).

**Final submission announcement (2026-12-03, co-founder Ahmed Ali in Discord):** the official Season II submission form will be available on the Anjoman dashboard by **2026-12-04 08:00 UTC**, and all participants have until **2026-12-08 08:00 UTC** to finalise entries. The submission must include all eligible contributions across Apps & Agents, Miners/Providers and Evaluators — one is not restricted to a single project or track. Everyone must complete the official form even if they already shared work on Discord/X/GitHub. The pre-drafted answer set for both our tracks is in [`TELEGRAPH_FORM_DRAFT.md`](./TELEGRAPH_FORM_DRAFT.md) (Providers entry from the maintained packet; Apps & Agents conditional-escrow entry with the five rules questions answered). Remaining pre-submit steps: complete the Anjoman email-OTP login, confirm showcase permission and contact identity with the operator, then submit before 2026-12-08 08:00 UTC.

#### Official rules (read 2026-10-23, re-read 2026-11-12 from [hackathon.telegraphprotocol.com/rules](https://hackathon.telegraphprotocol.com/rules))
- **Window:** Nov 1 – **Dec 1, 2026 23:59 UTC** (one deadline for all three
  tracks). Nov 14 = Apps first-integration milestone (a progress check, not a
  cut). Nov 20 = community showcase. Dec 2–8 = verification + judging; provisional
  results from Dec 9, with a 72 h appeal window.
- **Evidence must come from the event period.** "H2-specific activity and
  transaction evidence must come from the event period": miner activity before
  Nov 1 (epoch 430 etc.) is background, not H2 evidence. Earlier code may be
  reused, but major reused components must be disclosed.
- **Prizes: $10,000** = $7,000 main + $3,000 for separate December challenges
  (own rules, no deadline extension).
  - Apps & Agents $3,000: 8 delivery × $225, excellence $700 / $350 / $150.
  - Miners/Providers $2,000: 4 delivery × $300, excellence $500 / $300.
  - Evaluators $2,000: 4 delivery × $300, excellence $500 / $300.
  A group can win one delivery + one excellence award per track. Related
  wallets and jointly controlled teams count as **one group**.
  Status 2026-12-11: the December challenges have not been announced yet
  ("we will announce well in advance before opening"); miner 6309 stays
  active and validated, so it remains eligible when the rules drop.
- **To win:** ≥70/100 and the track's technical minimum.
  - **Providers (our miner — Miners tab re-read 2026-11-13):** independently
    evaluated intelligence quality 35 (**min 24**) · reliability,
    availability, and capacity 15 · verified Intent coverage and application
    enablement 10 · verified H2 mission-app consumption 10 · cost, latency,
    and serving economics 5 · integration and documentation 5 · **organic
    growth, education, and developer activation 20**. Each Miner–Intent pair
    is tested on its own task against same-Intent competitors, **so
    multi-intent miners are scored per intent** (this answers the open
    question in `TELEGRAPH_FINDINGS.md` F3). Coverage points attach to
    intents the missions buy — `GAME_RESULT`/`SPORTS_SCORE` are in the
    catalogue but in **none** of the fifteen missions' buy lists. The
    consumption 10 counts development-stage requests: a registered Season II
    app still in progress buying the intent counts, as long as a reviewer
    can see the mission work and the request. A new capability can qualify
    before demand exists.
  - **Apps & Agents (weights on the live page, Apps tab selected, 2026-11-12):**
    technical quality and mainnet readiness 35 (**min 24**) · commercial
    viability **25** (was 30 on 23 Oct) · independent adoption **10** (was 15) ·
    Telegraph integration **5** (was 10) · reproducibility **5** (was 10) ·
    **organic growth, education, and developer activation 20 (new)**. A hard
    requirement is still **at least one genuinely autonomous machine-to-machine
    purchase or sale through the supported Telegraph flow**; testnet qualifies.
    Every track must star [telegraphprotocol/bounties](https://github.com/telegraphprotocol/bounties).
  - **Evaluators:** measurement validity 40 (**min 28**) · integrity 20 ·
    repeatability 15 · coverage/improvement 20 · docs 5 — and per the
    2026-11-13 re-read, evaluators carry the same organic-growth 20.
- **Delivery awards favour breadth:** the most distinct completed missions,
  then distinct apps, then missions only one group covers.
- **Submission (by Dec 1):** project details (including the GitHub username
  that starred the bounties repo) + a reviewer-access link, a 2–5 minute demo,
  beginner-friendly run steps (stating the network, costs and limitations),
  evidence (receipts, requests, endpoints, tests), a short public summary, and
  showcase permissions. Season I's "views and tags" score is gone. The 12 Nov
  rules replace it with 20 points for original technical updates on separate
  dates, a tutorial someone else can run, and evidence an independent
  developer actually tried it — and the 13 Nov re-read shows that 20 sits on
  **all three** entries (apps, miners, evaluators). A star, follower, or
  repost alone does not count. Bought engagement is disqualifying.
- **Accurate claims:** state the network (we run on Ethereum Sepolia, i.e. testnet)
  and what was actually verified. Testnet traffic is never presented as paying
  production use.
- **Providers submission packet:** [`TELEGRAPH_SUBMISSION.md`](TELEGRAPH_SUBMISSION.md)
  now carries the reviewer path, exact curls, verifier instructions, validation
  state, paid Engine receipt, evidence links, limits, demo script, public-update
  drafts, and the remaining checklist. As of 2026-12-01 23:05 UTC the miner is
  active/routable, validation passed `3/5`, one operator-signed escrow-paid Engine
  request and one autonomous conditional-escrow integration purchase are
  documented. Independent third-party app consumption remains the main evidence
  gap. See `docs/evidence/telegraph-machine-request-2026-12-01.json` and
  `docs/evidence/telegraph-conditional-escrow-agent-2026-12-01.json`.

#### What the rules mean for us (proposal, pending the user's track decision)
- **Sports is not one of the 15 missions** (Exchange, Stablecoin, Institutional
  Markets, Legal, Conflict Intelligence, Resources & Agriculture, Consumer
  Platform, Commodities, Personal Agent, Model Economy, Autonomous Systems,
  Mining & Power, Asset Management, Web3 Native & DeFi, Consumer Automation).
  `GAME_RESULT` / `SPORTS_SCORE` alone therefore earn little of the 15
  coverage points.
- **`EVENT_OUTCOME_RESOLUTION` is the intent the missions share.** All four
  buyers are named in the mission data (re-read 2026-11-13):
  - **Mission 5, Conflict Intelligence** — "Verified off-chain facts for
    on-chain execution" (Brevan Howard buyer). Buys `FACT_CHECK`,
    `EVENT_OUTCOME_RESOLUTION`, `CROSS_CHAIN_STATE_VERIFY`.
  - **Mission 6, Resources & Agriculture** — "Parametric payout without an
    adjuster": a hail-or-drought payout between an insurer's agent and a
    grower's agent. Buys `WEATHER_FORECAST_VERIFY`,
    `SATELLITE_IMAGERY_ANALYSIS`, `EVENT_OUTCOME_RESOLUTION`.
  - **Mission 13, Asset Management** — "Forecast accountability, scored by
    machines" (VanEck buyer): an agent buys the outcome at each checkpoint
    and publishes the grade. Buys `EVENT_OUTCOME_RESOLUTION`, `FACT_CHECK`,
    `WEB_SEARCH`.
  - **Mission 14, Web3 Native & DeFi** — "The self-settling conditional
    escrow": two agents lock funds, the contract buys the outcome, the
    receipt releases them. Buys `EVENT_OUTCOME_RESOLUTION` and
    `CRYPTO_TRANSFER_VERIFY`. Testnet is enough for the contract logic.
  Hybrid, target < 5 s, catalogue source "Polymarket API / NewsAPI," method
  "10+ independent news outlets, sports APIs, or flight statuses." Our market
  leg serves Missions 13 and 14 when the ask is a real Polymarket or Kalshi
  market. It does not settle Mission 6's hail-or-drought or Mission 5's
  off-chain fact unless that fact is itself a settled market, and those two
  missions also buy intents we do not serve.
- **Position (decided 2026-11-13): settlement reader, not a sports-proof miner.**
  Three jobs share this intent's name. A score feed reports the game
  (`GAME_RESULT` / `SPORTS_SCORE`, already a ~0.99 board, and in none of the
  fifteen mission buy lists). A resolution proposer bonds an outcome on UMA
  and waits out a challenge; we do not do that. A settlement reader reports
  the venue's own terminal record: still open, or which side settled, with
  `verified: false`. That is the product. The outcome board's leaders are
  single-league sports APIs; the Polymarket miners under them return catalogs.
  The public YAML still describes verified sports scores. That sentence is
  replaced only on the next `updateMiner`, because a description edit changes
  the hash.
- **Providers track (primary).** `updateMiner(148, …)` succeeded 2026-11-13,
  tx [0x12ce360b…](https://sepolia.basescan.org/tx/0x12ce360b0390aaeae5eac5bddfd2de1efe2b633aed743e86c7b6edacd492c56c),
  hash `0xb6044d0a…`, bare intent names. The diamond reverts on the
  `_GENERAL` display ids. Never `registerMiner` again. Quality still has to
  clear 24/35 on `EVENT_OUTCOME_RESOLUTION` against that field. The
  consumption 10 arrives when another registered Season II app buys the
  intent from miner 148 inside the window. Our own app buying our own miner
  does not count as independent adoption. The node had not reindexed 148
  off `rejected` the afternoon of the tx; confirm `GET /api/miners/148`
  before calling the miner buyable.
  - **Landed:** `telegraph-miner/src/marketResolution.js`. Named Polymarket
    lookups (`market_id`, `condition_id`, `slug`, `market_url`), Gamma
    `public-search` for free text, Kalshi direct lookups (`ticker`,
    `event_ticker`, `series_ticker`; no public text search — the handler
    returns `kalshi_needs_ticker`). A named market short-circuits here. An
    unnamed ask tries sports, then Polymarket search. Settlement uses the
    same `deriveOutcome` as the forecast resolver
    (`services/markets/outcomeSettlement.js`). The intent answers unless
    `TELEGRAPH_INTENT_EVENT_OUTCOME=false`. Market answers stay
    `verified: false`.

#### Settlement reader — implementation plan (2026-11-13)

Best in class means a Mission 13 or 14 contract can branch on one response, inside the catalogue's 5-second budget, and cannot release on a dispute, a tie, a different market, or a missing market. Sports coverage is not the work.

1. **Catalogue.** Re-read `GET /api/miners/6309`, `GET /api/miners/6309/validation`, and `GET /api/miners` until the slug is active. *Status 2026-12-01 21:18 UTC:* the live Season II registration is **6309** on Ethereum Sepolia, indexed at 21:08 UTC, with `activation_status: pending`, validation queued position 7, and `rejection_reason: null`. The earlier Base Sepolia registration **4878** is legacy because the live node watches the Ethereum Sepolia diamond. Until validation passes, no mission app can buy this and no catalogue claim is made. The public endpoint works regardless of catalogue state.
2. **Statuses a contract can switch on** — **landed 2026-11-13.** `classifyOutcome` in `services/markets/outcomeSettlement.js` reads the venue's terminal record into `open`, `pending_resolution`, `resolved`, or `void`; absence is `answer: null` with `metadata.error` `absent` / `ambiguous_market` / `kalshi_needs_ticker`. UMA `proposed`/`disputed` and Kalshi determined-not-settled hold as `pending_resolution`; a closed, UMA-resolved 0.5/0.5 reports `void` — never a guessed winner. Every answer carries `uma_resolution_status`, the market URL, `resolution_source`, and a `rules_excerpt`. Release only on `resolved`; hold on `open`/`pending_resolution`; `void` releases only when the escrow's own terms say split.
3. **One market, the one named** — **landed 2026-11-13.** A `slug` or `event_ticker` matching several markets returns `ambiguous_market` with the candidate list; two handles naming the *same* market dedupe. A direct `condition_id`/`market_id`/`ticker` is the name. Free-text search keeps the token overlap gate and stays Polymarket-only.
4. **Rules stay the venue's** — **landed 2026-11-13.** `market.resolution_source` and `market.rules_excerpt` ride every answer verbatim. The reader reports how the venue settled; it does not reinterpret or vote on UMA.
5. **Multi-outcome** — **landed 2026-11-13.** `classifyOutcome` resolves N-outcome markets when exactly one price is 1 and the rest 0 (label returned); otherwise `pending_resolution`. The strict two-outcome `deriveOutcome` stays untouched for the forecast resolver.
6. **Buyer packet** — **landed 2026-11-13** in `telegraph-miner/README.md` → Position: the status table, the release rule, and a replayable `condition_id` curl.
7. **V2 manifest and registration — landed 2026-12-01.** `telegraph-v2.yaml` declares only canonical `EVENT_OUTCOME_RESOLUTION_GENERAL`, uses the required endpoint `description`/`params`, and is pinned byte-for-byte at `https://miner.sportwarren.com/telegraph-v2.yaml` (`sha256 0xaac0cd44…651b49`). Registration **6309** confirmed in Ethereum Sepolia tx `0x06bd4189ea00013185a7b11b237500c76ff4c1bc6ac62009a2b68e9973c92955`; validation is the remaining activation gate.
8. **Someone else buys it.** One registered H2 app, still in development is enough, whose reviewer can see the mission and the request to miner 148. That is the consumption 10. A self-purchase can demo the Apps track and does not count as independent adoption.
9. **Three public updates on separate dates** before 1 Dec, disclosing the hackathon and the prize: what a settlement reader returns and why a score is the wrong release; the status machine with a curl someone else can run; a second developer's request. A star alone does not score.
10. **Out of scope.** A 10-outlet news quorum, weather, satellite, fact-check, an UMA proposer, and a push to win the 0.99 `GAME_RESULT` board. Mission 5 and Mission 6 stay unmet unless the condition is itself a market.
- **Apps & Agents track (stretch, after the NEAR submission):** the Fourcast
  agent autonomously buys `EVENT_OUTCOME_RESOLUTION` through Telegraph to
  resolve a position or conditional settlement. Mission 14's worked example is
  still "the self-settling conditional escrow"
  ([mission page](https://hackathon.telegraphprotocol.com/missions/web3-defi),
  read 2026-11-12): two agents lock funds, the contract buys
  `EVENT_OUTCOME_RESOLUTION` (hybrid, target under 5 seconds, shared by 4
  missions) plus `CRYPTO_TRANSFER_VERIFY`, and the receipt releases the funds.
  The page says contract logic may run on testnet. Our app consuming our own
  miner does not count as independent adoption. Season I's app winners were
  the same shape — Truvian Shield bought four pieces of intelligence before an
  agent signed, ProofPact froze the criteria, bought an independent answer and
  settled, Scam Shield put that intelligence inside a surface a person already
  uses — buy the outcome, then act on the receipt.
- **14 Nov is a progress check, not a cut.** NEAR's hard close is the same
  evening, so NEAR is submitted first. For Telegraph the milestone is a
  registered intent plus one request a reviewer can rerun, or a written
  blocker that names the exact purchase it will be. The three public updates
  (separate dates, disclose the hackathon and the prize) are 20 points on the
  **miner** entry now too, so they have to start this week — landing after
  the NEAR post keeps them on distinct days before 1 Dec. Nov 20 is the
  community showcase. TxLINE's free tier still expires 20 Nov and has to be
  renewed before then.
- **Evaluators: skip.** The agreement-gate finding stands, and it ships as the
  P6 findings report, not as a track entry.

#### Network state before H2
**Scoring (pre-H2):** node `fourcast-sports-intelligence` is `active`,
`last_scored_epoch` **430** as of 2026-10-21 21:21 UTC (read live via
`npm run survey` in `telegraph-miner/`), 11 requests served, `GAME_RESULT` rank
**5/14** of 14 measured miners at 3.8e-6. `SPORTS_SCORE` remains **unmeasured by
the network** (1.8e-12, rank 8/14) — a score there means nothing, so it is not
an optimisation target. The miner's own `/health` is `ok` with zero upstream
failures (txline 16 ok, espn 761 ok) and a 110,316-fixture snapshot.
Registration is on [hackathon.telegraphprotocol.com](https://hackathon.telegraphprotocol.com)
(one registration covers all three tracks; app builders pick a mission in week one).

#### Why we did not win Season I (root cause, not vibes)
Our Season I entry was `fourcast-sports-intelligence` (Track 1 miner,
`SPORTS_SCORE` / `GAME_RESULT`, `registrationId` 148, live at
`miner.sportwarren.com/query`). The Aug 25 epoch scored it **0** — "evaluator
had no matching ground-truth for the free-tier leagues during the current
epoch" (see the Season I record below). Three compounding causes:

1. **We shipped into an intent family the network scores near zero.** Telegraph
   scores by *answer shape*: prose intents (TASK_COMPLETION, URL_SCAN) top out
   near 1.0; deterministic/quantity intents (scores, prices) top out near 0.
   `SPORTS_SCORE` / `GAME_RESULT` return quantities — the dead half of the
   network — so our score was structural, not quality.
2. **Ground truth was gated behind a paid TxLINE tier**, so the evaluator had
   nothing to grade the free-tier leagues against.
3. **We had no instrumentation to detect any of this until after the epoch.** We
   could not tell "wrong answer" from "nothing to compare against" from "scored
   on the wrong axis."

The strongest Season I entry (`amanat`, a weather miner + evaluation WASM +
on-chain app in one repo, [github.com/PugarHuda/amanat](https://github.com/PugarHuda/amanat))
won on **epistemic honesty as a product**: it measured the network before
optimizing, proved every number, and reported absences as absences. That is
Fourcast's own stated thesis ("none prove discipline… verifiable mandate
adherence"). Season I we pointed it at markets; Season II we point it at
Telegraph itself.

#### Season II plan — priority order

**P0 · Instrument before optimizing (the direct cause of the 0).**
Port the survey + asked pattern into `telegraph-miner/`:
- `agent/survey` equivalent: read live per-intent scores across the network and
  print *measured champion bar* vs *displayed eval_score* (they drift badly —
  the displayed number is the margin achieved on the winning day, frozen). Never
  register into a zero-scored intent again; read the live bar before spending a
  registration.
- `/api/asked`: record the last ~50 questions the node actually sent this miner
  (with the field they arrived in). The tournament question and the docs did not
  agree in Season I; without this we are guessing what the scorer sees.
- Distinguish, in our own scoring log, "answer wrong" vs "answer never arrived"
  vs "nothing to compare against."

**P1 · Make verification a one-command independent check.**
Today `GET /` advertises `verification: 'solana-merkle-proof'` and the miner
returns `proof_available: true` — a claim, not a check. Replace with:
- `/.well-known/fourcast.json` publishing the signing key + the exact verify
  snippet so anyone can confirm a signature without trusting us.
- A `verify` script that re-derives the Solana Merkle proof and **reports
  honestly when it cannot confirm** rather than printing a tick.
- Product rule: every number sits beside an address, tx, signal hash, or
  signature; a figure without one is not shown.

**P2 · Answer in two shapes on `GAME_RESULT`.**
Return a prose sentence a text scorer can grade *and* clean scalars a contract
settles on (`winner`, `home_score`, `away_score`), with the TxLINE Merkle root
as the evidence field. Report absence as absence — never a confident zero /
Null-Island answer for a missing fixture (return an explicit "no result" state).

**P3 · Enter the Evaluator track with a `GAME_RESULT` attribution scorer.**
The Season I champion scorer is blind to attribution — it scores "Boston beat
the Knicks 112-108" at 1.0000 when the Knicks won. We serve `GAME_RESULT` and
already have the ground truth. A `no_std` WASM scorer that reads the direction
of the result verb is a research narrative we can actually win, aligned with our
"provable discipline" thesis. Note the network's **agreement gate** (a
challenger must rank answers the way the incumbent does, ≥0.60 Spearman) can
make a scorer that *fixes* a broken intent structurally unpassable — document
that as a finding either way.

**P4 · Wire Telegraph's paid rails into the existing decision core (Track 3 app).**
Cheapest-first cost discipline maps directly onto our 5-gate policy + pre-outcome
receipt (`services/domain/decision/`): free daemon feed → ~$0.01 x402 Engine
call → ~$1.00 ERC-8183 on-chain job, with a hard per-answer ceiling and per-run
spend cap. "A prediction-market agent that buys ranked Telegraph intelligence
before sizing, and commits a receipt before the outcome" is a stronger Track 3
app than any Season I winner and reuses machinery we already ship.

**P5 · Package for a judge with 3 minutes and an agent with 0 patience.**
`/openapi.json`, `/llms.txt`, `/.well-known/`, a generated social card, a
short demo film cut from real sessions, and one link-to-chain per claim. (X
engagement was ~25% of the Season I score; the H2 rules **do not score social
at all**, so the 2–5 minute demo and the reproducible run steps carry this now.)

**P6 · Publish our own bug report.**
We already found real network issues (the `new Date.now()` crash in the
graceful-degradation path; the free-tier-ground-truth gap; the PM2 v7 listen
gate). Per Season I results, a measured, reproducible findings report is worth
more than a marginal miner slot — and it is exactly the credibility our
positioning claims.

#### Live survey, 2026-09-28 (`npm run survey` in `telegraph-miner/`)
- Our miner: `active`, 10 requests served, epoch 368. `SPORTS_SCORE` 0 (rank
  14/15), `GAME_RESULT` 0 (rank 15/15).
- `SPORTS_SCORE` is **unmeasured network-wide**: the best of 15 miners scores
  7.5e-12. Don't optimise for it. Keep serving it, but don't count on it.
- `GAME_RESULT` **is measured**: best 0.1197 (`game-mlb-schedule`), then
  `game-football-data` 0.0786 and `game-nhl-score` 0.0471. All three answer
  from free official feeds, which is the gap v1.1 closes. Scorer bar: displayed
  0.7150, measured 0.5622.
- Network: 118 intents scored, 88 measured (best ≥ 0.05), 30 effectively
  unmeasured. The commercial intents are live, e.g. `EVENT_OUTCOME_RESOLUTION`
  (18 miners, best 0.727), which is close to our prediction-market core and
  worth a look for Season II.

#### Season II readiness checklist
- [x] Confirm Season II rules, tracks, prize split, and qualification on the
      official page: **done 2026-10-23**, summarised under *Official rules*
      above. Still open: **register** on the H2 site and pick tracks (pending
      the user's decision). **P6 proof inquiry
      needs no reply first** — the product no longer depends on
      `stat-validation` clearing (probe exhibit stays attached to the open
      proof ask; app receipt/SSE paths work offline).
- [x] honest steady-state lanes (2026-09-29): arena lane is `PAUSED` via
      `ARENA_LANE_MODE=paused` (rail + feed route + shared `railLamp`
      grammar), World Cup tab SSE is opt-in ("Connect live feed", off by
      default), receipt/replay/verify render with the stream off. Kelly suite
      back to green (stale `sizePct` expectation 0.04 → 0.15, matching the
      real fractional-Kelly math).
- [ ] **Repositioning: settlement reader (decided 2026-11-13).** The agent
      lane is honestly `PAUSED`. The Season II miner is a reader of named
      Polymarket and Kalshi settlements, with sports as the fixture fallback.
      The site hero and `telegraph.yaml` still say verified sports
      intelligence. The YAML sentence waits for the next `updateMiner` (a
      description edit changes the pinned hash). Hero copy can change without
      that transaction. Plan: **Settlement reader** above.
- [x] P0 instrumentation: `npm run survey`, `GET /api/asked`, outcome counters,
      upstream ledger, and `degraded` `/health` (telegraph-miner v1.1). Its
      first local run caught ESPN answering 403 to custom User-Agents, and
      that got fixed.
- [x] P1 `/.well-known/fourcast-miner.json` + Ed25519 attestation on every
      answer + `npm run verify` (reports each check separately, never a blanket
      tick). `verified: true` only when a TxLINE proof exists.
- [x] P2 attributed `reason` sentences ("X beat Y 24-16 (final)"), explicit
      `no_result`, no invented names or pre-game 0-0, and an ESPN free-finals
      fallback for `GAME_RESULT` / `SPORTS_SCORE`.
- [x] Deployed v1.1 to `nuncio-vultr` 2026-09-28 (commit `735808b`), with a
      persistent signing key (public
      `szo7NI2P1gmMW9iY0LGKLPN1EvVzNgHpm9RNKJWxS7M=`). Verified from outside:
      `npm run verify -- --team "Buffalo Bills"` passes attestation and
      consistency. `.env.agent` backup is `.env.agent.bak-*` on the VPS.
- [x] **TxLINE renewed 2026-09-28** with a new wallet
      `8eEsu1AtLkrR1SuzA5nAgXr1v8RZ6yERF6Rmy6eiUz7g` (the old `9k5PTr…` key is
      lost; its 0.0179 SOL is stranded). Free tier, service level 1, 4 weeks:
      subscribe tx
      [`54ca7Uyz…pVvG`](https://explorer.solana.com/tx/54ca7UyzrWHDaWgFrYKC4obB8rMuqZyqrcKjQSb56NEvK24S6reiDRpeAqbWzvt4RtKpvSiU5uhNL9XdkryYpVvG).
      `.env.agent` got the new `TXLINE_API_TOKEN`/`TXLINE_GUEST_JWT`.
      Superseded by the 2026-10-23 renewal below.
- [x] **TxLINE renewed 2026-10-23** with a fresh wallet
      `CBTbcmw8q9i1xWhoLGkqXXM9t8royrGpp1xAmsbd2MHv`, funded with 0.01 SOL
      from stoppage's agent wallet `28nQV9…CUwX`
      ([`55iBYtBn…4rZR`](https://explorer.solana.com/tx/55iBYtBn8S4BSL5jZjjeJAL1SGRd6TUYGiNzQRZC7UagBYFeRBzxXBNdryouPUFWWrBybUsCzhhyEXRDChQ84rZR)).
      Free tier, service level 1, 4 weeks: subscribe tx
      [`3Ht2Rdhb…uAHS`](https://explorer.solana.com/tx/3Ht2Rdhb55cu9E19odj8RiZBQXez4xou3nwBioNyvogFCAsLD1R7UFpgPLuMT1PLZucnEtaVqeqkHNozYHfUuAHS).
      No real money spent. **Expires 2026-11-20: resubscribe before then.**
- [x] **What the free tier actually gives (corrected 2026-09-28 after the
      official docs review).** The docs' tier page lists *two* free service
      levels — 1 (60 s delay) and 12 (real-time), bundle = NFL, MLS, Premier
      League, World Cup & Int Friendlies, scores + StablePrice odds included.
      Measured against exact fixtures: NFL 200, MLS 200, English Premier
      League 200 — the tier does what it says. The earlier "MLS/PL answer 403"
      was **my probe's fault**: `Competition` "Premier League" is ambiguous —
      the Kazakh league shares the exact name and is NOT in the bundle
      (Kairat v Altay → 403), while Arsenal v Chelsea is (200). MLS was
      measured against the pre-renewal token. ESPN remains the fallback for
      leagues TxLINE's free bundle genuinely lacks.
- [ ] **No Merkle proofs yet, even on NFL — now confirmed against BOTH
      documented request shapes (docs review + re-probe 2026-09-28).** The
      public `/scores/stat-validation` serves `statKeys=` (validateStatV2)
      and `statKey=[&statKey2=]` (legacy validateStat) on one path; the 400
      "Must provide strictly either…" proves the parser works, yet both
      shapes answer 500 "Stat validation failed" on the finalised Broncos–
      Rams game for every real statKey (1–16 etc. per the football-feed
      encoding page). `stat-multiproof` was never an endpoint — our old
      client invented it and only ever measured its own 404; removed. What
      the free tier *does* give: `/scores/historical/{id}` replays the full
      event stream (SSE-style `data:` frames, 2,063 events incl.
      `game_finalised` where `/sequence` 404s) — wired into `readScores` as
      a fallback, though the payload contains no Merkle roots. Ask TxLINE
      why stat-validation 500s on SL1/SL12 (proof-probe output is the
      exhibit); /health tracks `txline-proofs` separately so a dead proof
      endpoint never reads as a dead score feed.
- [x] **The renewed token surfaced TxLINE parsing bugs, now fixed**
      (`ba6edee`, `d4b8e06`, `ba8b672`): the 29 MB snapshot was fetched
      twice per ask (now cached 5 min); a tier 403 was read as "scheduled";
      totals are in `Score.ParticipantN.Total.Score`; a lagging snapshot
      `GameState` hid finished games; `Participant1IsHome` was ignored;
      "premier league" was mapped to competition 500001, which is **NFL**
      (PL is 8, MLS 33). Partial names that fit several teams ("Broncos" = 4
      teams, "Chiefs" = Kansas City or Kaizer) aren't guessed. Live:
      `{"team":"Denver Broncos"}` → "Denver Broncos beat L.A. Rams 30-26
      (final)" from TxLINE, which matches ESPN. Tests: 49/49.
- [x] **Premier League coverage fixed without a new source.** ESPN's dated
      `eng.1` scoreboards return nothing, but each team's ESPN schedule has
      its whole season. The miner now resolves the team and reads its
      schedule after today's boards (commit `307e41e`). Live: "Who won the
      Arsenal game?" → "Brighton & Hove Albion beat Arsenal 3-0 (final)",
      which matches the schedule. football-data.org was the alternative, but
      it needs an API key (403 without one), so it wasn't worth adding.
- [ ] After a scored epoch, read `/api/asked` + `npm run survey` together:
      what the tournament asked, what we answered, what it scored.
- [x] **Intent targeting, decided from the 2026-09-28 survey.** Keep serving
      `SPORTS_SCORE` (unmeasured network-wide, best 7.5e-12 — free coverage,
      zero optimisation pressure) and `GAME_RESULT` (measured, our answer
      quality now matches ground truth). `EVENT_OUTCOME_RESOLUTION` is measured
      and alive (18 miners, best 0.727 `txlens` with 3,523 requests, then
      `chainsight-oracle` 0.671 and the `event-poly-search` trio 0.452) and is
      adjacent to our prediction-market core: sports-market questions ("Will X
      beat Y?") resolve directly onto our fixture data. **Caveat: no scorer
      registry entry for that intent**, so the ≥0.60-Spearman agreement gate
      reads are unavailable — we'd be registering blind on the scorer axis.
      Decision: build the handler behind a flag this cycle; only add the intent
      via `updateMiner(148, …)` after Season II rules confirm multi-intent
      miners score per-intent and the gate mechanics are confirmed.
- [x] **Renewal regime in place** (token expires 2026-11-20): `TXLINE_-
      SUBSCRIBED_UNTIL=2026-11-20` in `.env.agent` is published by /health
      (`txline_renewal.days_left/due_soon/expired`); reminders cron on the VPS
      fires Nov 13/17/19 09:00 UTC into `.renewal-reminders.log`; the full
      resubscribe + env-push runbook is in `telegraph-miner/README.md`
      ("Renewing the subscription").
- [x] **Free-alternative coverage without TxLINE (2026-09-29, no reply
      expected).** Instead of conceding asks the free bundle genuinely lacks,
      the miner now answers from keyless public feeds with the same honesty
      rule (`verified: false`, `proof: null`, signed attestation only):
      - **OpenLigaDB finals** (`telegraph-miner/src/openLigaDb.js`, wired as
        source #3 in both intents): community soccer DB, no key, no account.
        Measured live: Bundesliga `bl1` serves all 306 matches of 2026/27
        (e.g. Bayern 7–0 Union Berlin resolves end-to-end). Covers the German
        leagues TxLINE's bundle and ESPN both miss.
      - **TheSportsDB secondary** (no-key `api/v1/json/3/`, measured live:
        Arsenal resolves with ESPN cross-ids `idESPN:359`/`idAPIfootball:42`)
        for team lookups and cross-league confirmation.
      - **Parallel AI Search** (`services/evidenceRetriever.js` fallback 3,
        key in gitignored `chmod 600` `.env.local`, `PARALLEL_API_KEY` blank
        in `.env.local.example`): turbo mode measured live at HTTP 200 with
        LLM-ready excerpts (~$0.001/request trial balance). The Delphi
        forecaster grounds on it when gateway + direct Exa are unavailable;
        the 6h cache caps spend. Firecrawl (1,000 free credits/mo, no card)
        stays the final fallback.
      - TxLINE + ESPN remain sources #1/#2; OpenLigaDB is #3; proofs stay
        `verified: true` only with a real Merkle root.
- [x] P3 evaluator WASM decision: a `GAME_RESULT` attribution scorer. Build it,
      or write it up as a finding. **Written up (`2026-10-21`,
      `docs/TELEGRAPH_FINDINGS.md`):** the agreement gate makes a
      *corrected* `GAME_RESULT` scorer structurally unpassable, so building WASM
      would buy a slot that cannot score. On 2026-10-21 the handler shipped
      behind `TELEGRAPH_INTENT_EVENT_OUTCOME`, default off. **As of 2026-11-13**
      that flag is a kill switch (`false` refuses; unset answers), the market
      leg is on, and `updateMiner` 148 included the bare intent name. `/status`
      advertises the three `_GENERAL` ids.
- [ ] P4 Track 3 app decision (paid-rail buyer on top of the decision core).
      Shared surface with Total Recall WP5: P4 is a **consumer** of
      `services/payments/x402Sui/` (`deliverAfterSettlement`, per-answer ceiling,
      per-run cap), not a second payment stack.
- [ ] P5 judge/agent packaging: `/openapi.json`, `/llms.txt`, a social card,
      a demo. **Landed `2026-10-21`:** `GET /openapi.json` + `GET /llms.txt`
      (`telegraph-miner/src/openapi.js`, derived from the intent registry so it
      cannot drift), and the calibration social card
      (`/api/og?type=calibration`, same `LOW:/MED:/HIGH:` bucket grammar the
      memory layer writes). **Remaining:** a recorded demo.
- [x] P6 inquiry filed with evidence **and worked around without TxLINE**
  (`2026-09-29`): no support reply is expected, so the product no longer
  depends on `stat-validation` clearing. The proof-probe exhibit
  (`scripts/proof-probe*.mjs`, both request shapes 500 on SL1/SL12) stays
  attached to the open `[ ]` proof item above as the ask. Worked-with-what-we-
  have posture, decided the same day:
  - **App receipt chain:** every fixture card derives its score from cached
    `finalScore`/proof `statsToProve` first and says `pending` otherwise —
    no TxLINE Merkle fetch in the render path, so the World Cup tab and the
    `/proof?chain=solana` deep link (`?fixture=`) render fully offline.
    `/api/worldcup/verify` reconciles receipt + cached proof without calling
    `stat-validation`; the 404 copy tells the user to snapshot the fixture
    first instead of implying a live proof can be fetched.
  - **App SSE:** the client `EventSource` is opt-in ("Connect live feed", off
    by default, `shouldOpenTxlineStream` in `utils/arenaUi.js`) because the
    unconditional stream kept `/proof?chain=solana` from reaching idle
    (0 bytes in 45 s); fixtures/receipts/replay all load with the stream off.
  - **Miner:** `stat-validation` shapes already tried live, failure ledgered
    in `txline-proofs`; historical-snapshot/replay + ESPN remain the answer
    path. No `verified: true` without a real proof.

---

### Telegraph Protocol Miner (Track 1: Miner) — ✅ Season I participated, closed
- **What:** serve verified sports intelligence (live scores + final results with
  Solana Merkle proofs) to the Telegraph network. Judging: 75% normalized
  performance (accuracy vs ground truth), 25% X engagement.
- **Timeline (verified on the official page 2026-09-01):** Track 1 (Miner) and
  Track 2 (WASM) were extended past Aug 31 — submission closes **Wed, 02 Sep
  2026 11:59:59 UTC**. Track 3 (apps consume miners) is **coming soon**; the
  earlier Sep 1–7 window no longer applies.
- **Guardrail (as recorded; re-check the official page before relying on it):**
  ≥3 active miners in the same intent **and** ≥100 real requests from Track 3
  apps. `SPORTS_SCORE` / `GAME_RESULT` each have **2** miners (scorewire +
  fourcast). `WEB_SEARCH` has 7 — that was the wrong product for us.
- **Runs:** `telegraph-miner/` — process live at
  `https://miner.sportwarren.com/query` (PM2, Traefik SSL). Operator runbook:
  `telegraph-miner/README.md`.
- **Data tier:** *believed during Season I* to cover only MLS + future PL
  fixtures, with historical GAME_RESULT data "requiring a paid tier" — the
  2026-09-28 docs review above proved that wrong (NFL+MLS+English PL all
  work; the free `historical` endpoint replays finished games). Aug 25 epoch
  scores: both miners scored 0 — the evaluator had no matching ground-truth
  for the free-tier leagues during the current epoch, i.e. a scorer gap, not
  the data tier. Aug 25 code update added natural
  language query handling and graceful degradation for unsupported intents.
  Sep 1 hardening before the extended deadline: fixed a crash in the
  graceful-degradation path (`new Date.now()` typo took the whole process down
  on any unsupported-intent query) and a PM2 v7 listen-gate bug (process
  "online" but never binding 8402); redeployed and re-verified health,
  graceful 200s, and live TxLINE queries.
- **Registered:** ✅ 2026-08-19 first pin (tx
  [0xf8b206cb...445140d8](https://sepolia.basescan.org/tx/0xf8b206cb3b5968dce042171e4f735cb8a305376209ba7e049ffddf3f445140d8))
  wrote `WEB_SEARCH` / `FACT_CHECK` as **`registrationId` 128**. Corrected
  2026-08-20 via `updateMiner` — tx
  [0xbc89aed7...e4e608](https://sepolia.basescan.org/tx/0xbc89aed7f52fe0c292c5e1ce3209af914aeb0988ec9c315c5be4e385dde4e608)
  on Base Sepolia, diamond `0x5a2324aA18613FAD4e44bDF0d6c73Ec1f6D87ff8`.
  Live **`registrationId` 148** (YAML `id` stays 1). Slug
  `fourcast-sports-intelligence`, fee
  `0x55A5705453Ee82c742274154136Fce8149597058`. Node:
  **`active`**, intents `SPORTS_SCORE` / `GAME_RESULT`, YAML
  `https://raw.githubusercontent.com/thisyearnofear/fourcast/main/telegraph-miner/telegraph.yaml`
  (hash `0x608b7dd0…0927`). 128 is **deregistered**. **Do not `registerMiner`
  again** — further YAML/intent changes use `updateMiner(148, …)`. Operator
  notes: `telegraph-miner/README.md`.
- **Tag** [@Telegraphprotoc](https://x.com/Telegraphprotoc) in progress posts.


### NEAR HACKATHON — AI + money — ✅ submitted, closed 2026-11-14T23:59:00Z
- **What:** NEAR hackathon for intelligent agents, autonomous payments, and apps that move value across chains. 13 tracks. Prize pool $250k in NEAR ($55k grand, then $10k / $3k / $2k per track). Official instructions re-read 2026-11-12: [nearhackathon.com/HACKATHON.md](https://nearhackathon.com/HACKATHON.md).
- **Our entry:** **Fourcast as a cross-chain autonomous trading agent** — mandate-bound positions, chain signatures, decision receipts anchored on NEAR. One submission, tracks `defi` + `agents` + `security`. Hints are not requirements; testnet-only is eligible; Intents is mainnet-only.
- **Submission:** [`HACKATHON.md`](../HACKATHON.md) and [`docs/NEAR_HACKATHON.md`](NEAR_HACKATHON.md). Submit once, after the human confirms the payload. A duplicate repo is rejected. Corrections go to [request-changes](https://nearhackathon.com/request-changes), not a second POST.
- **Timeline:** development ends 2026-11-14T23:59:00Z; judging from 2026-11-16T00:00:00Z; results by 2026-11-18T23:59:00Z. Repo public by the deadline. The human posts the X demo, with a video, `@NEARProtocol`, and `#NEARHackathon`. Leave the hosted demo up through 18 Nov, ideally 25 Nov.
- **Next (12–14 Nov):** one on-chain moment a stranger can open, then the human's post, then one submission. Do not start Telegraph feature work before that payload is sent.
- **Minimum win:** one market, one policy-gated signature or a visible on-chain refusal, one anchored decision receipt, one reconciliation a judge can re-run.

## Participated (finished)

### Arc / Agora Agents Hackathon (Canteen × Circle) — ✅ May 2026
- **What:** Arc-native prediction-market intelligence agent: USDC-denominated
  signals/tips/subscriptions on Arc (Circle L1), Circle Wallets, paymaster,
  CCTP/gateway. RFBs 02/05/06.
- **Status:** shipped live on Arc testnet — real testnet USDC flowed through
  signals, tips, and subscriptions; AI predictions logged a **~68% win rate** in
  that cohort. Retired as an active window 2026-08-18 (no deadline to track).
  Integration lives on in `docs/SETUP.md`, `docs/ARCHITECTURE.md`, and
  `contracts/SubscriptionManager.sol`.

### TxLINE Hackathon · Solana — ✅ Jul 19, 2026
- **Submission:** `docs/archive/TXLINE_SUBMISSION.md` (live yet kept) — "Verifiable Agent
  Mandates with TxLINE Outcome Proofs". Live demo
  [fourcastapp.vercel.app/world-cup](https://fourcastapp.vercel.app/world-cup),
  Solana program on devnet
  `AMT4n3imwTgHEpafKhsjfhfM5tKPXmTBVKvMCW4ohrvQ`.
- Fourcast landed as the verification/reputation layer for agent-managed
  prediction-market capital, with proof-of-decision receipts reconciled against
  TxLINE/Solana Merkle roots. Retired strategy doc `HACKATHON.md` 2026-08-18.

### HackCanton (private CBTC settlement) — ✅ finished
- **What:** private-size position settlement on Canton DevNet: hidden-size Daml
  positions, CIP-56 escrow, BitSafe CBTC atomic settlement (`scripts/canton-bitsafe-lifecycle.mjs`).
- **Status:** validation interviews were never logged (all "Pending" in the
  retired `HACKCANTON_VALIDATION.md`). Capability is functional on DevNet;
  mainnet external-wallet gateway is still roadmap. Do not present user
  validation as achieved.
- **Intake pipeline retained:** Privacy check → **Talk to us**
  (`POST /api/talk` → `operator_leads`).

### Gensyn Delphi: Agent Arena — ✅ Aug 10–24, 2026
- **What:** autonomous agent trading LMSR prediction markets on Gensyn testnet
  (chain 685685), driven by the same decision core as the Polymarket agent.
- **Submission:** [DoraHacks](https://dorahacks.io/hackathon/delphi-agent-competition/detail) —
  submitted 2026-08-19. Operator guide: `docs/archive/DELPHI_AGENT.md`.
- **Agent:** live since Aug 12, 68 fills on 25 markets, 138.8 TST gross deployed,
  31.26 TST swept to date.
- **Last board (2026-08-20):** rank 80/159, account 1,000.35 TST, PnL −0.15 TST,
  86 trades — essentially breakeven, lower-middle. Final official standings pending
  on [competition.delphi.fyi](https://competition.delphi.fyi/).
- **🛑 Agent stopped 2026-08-25.** Competition window closed Aug 24; PM2
  `delphi-agent` (id 29) was stopped, deleted, and `pm2 save`d clear of the
  worker. Last live cycle 2026-08-25 09:07 UTC, 0 trades (LLM chain had degraded
  to all-ERR by then). Final state dir archived to
  `/home/linuxuser/fourcast/.delphi-agent-archive-2026-08-25.tar.gz` (56 KB,
  `status.json` + `runs.jsonl` + pm2 logs). To resume: `pm2 start
  deploy/delphi-agent.ecosystem.config.cjs && pm2 save`.
- **What it proved:** the Delphi agent loop, ESPN sports-odds routing, Kelly sizing,
  and policy gates all functioned end-to-end on-chain. Not in payout contention
  (leader +8,285 TST); credential is shipping a live competition agent with real
  TST on testnet. Delphi-specific code lives in `services/delphiService.js`,
  `services/delphiAgentLoop.js`, `services/delphiIntelligence.js`,
  `services/delphiDataFeeds.js`, and `deploy/delphi-agent.ecosystem.config.cjs`.

---

## Closed without entry

### Strike Hackathon — perps on V2 CLOB — ⚪ closed, not entered (recorded 2026-11-13)
- **What:** Strike (perpetuals on Cardano/Ethereum/Solana; V2 = CLOB + dedicated
  execution layer with on-chain locker settlement) invited integrations across
  trading tools, automation, social trading, data, and new apps. Prize pool
  6,000 STRIKE (3k/2k/1k); top projects could get direct investment.
- **Outcome:** the original 23 Oct 2026 deadline was extended by the organizers,
  then the event closed without a Fourcast submission. It stayed a candidate
  behind the Total Recall, NEAR, and Telegraph H2 windows.
- **What survives:** the partial venue adapter —
  `services/strike/{strikeClient,strikeDiscovery,strikeTrading}.js`,
  `scripts/strike-check.mjs`, and `tests/strike.test.js` (public market data
  verified live on testnet; the signed path is built and mocked-tested, never
  exercised without an API wallet). The verified API facts, the frozen adapter
  contract, and the mandate→perps gate mapping live in
  [`docs/STRIKE_INTEGRATION.md`](STRIKE_INTEGRATION.md). If Strike reopens an
  integration round, that doc is the entry.

### Zapier Build Week — ⚪ assessed 2026-11-25, not entering (not a competition)
- **What:** Zapier's usage-challenge week (started 23 Nov 2026). No prizes, no
  judging — the substance is 250 free Zapier MCP calls/day per account until
  **5 Jan 2027, noon ET**. Zapier MCP is an outbound rail: an agent calls it to
  act inside a user's Gmail / Sheets / Slack / Calendar.
- **Why declined as an event:** there is nothing to win, and Fourcast's operator
  audience is crypto-native — they live in Telegram/Discord and onchain, not in
  the Gmail/Sheets surface Zapier serves. It is not a distribution channel for
  us in either direction.
- **The one real use, honestly scoped:** a personal dogfood skill — *"morning
  operator rundown: what did the agent do overnight — positions opened/closed,
  edge taken, mandate adherence, receipts — appended to a Sheet and emailed."*
  That is the same shape as their example prompt with positions instead of
  meetings, and the free window makes it cost nothing. Value is operator
  convenience only: the durable version of this digest is a product surface
  (decision receipts are already verifiable artifacts), not a dependency on a
  capped third-party tier. If the dogfood reveals operators actually read a
  morning digest, that is a product signal for the receipts surface — the Zapier
  plumbing itself is disposable.
- **Do not build:** no Zapier-specific code in the repo. The cap (250 calls/day)
  rules it out at any volume beyond one operator's morning cron.
