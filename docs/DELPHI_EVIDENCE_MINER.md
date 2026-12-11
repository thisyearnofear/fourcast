# Delphi evidence miner

> Status as of 2026-12-06: mining, review, gated submission, outcome sync, and
> a narrow operator-approved remote event watcher are operational. Manual mining
> remains dry-run by default. Live submission exists only behind explicit gates;
> auto-submission is limited to the whitelisted events documented below (the Sejm
> path is now closed — its market settled with a 2026-12-03 cutoff). The module
> never trades, signs transactions, or uses a wallet private key.

## Fresh-agent handoff

Read this section first when picking up the competition cold.

Current position as of approximately **2026-12-06 14:00 UTC**:

- Delphi/DoraHacks access is configured and prior submissions have succeeded.
- The Evidence API credential is configured locally and for the remote worker;
  never print, copy into docs, or commit it. Inspect
  `services/evidenceMining/submission.js` if the exact environment variable name
  is needed.
- Outcome sync (2026-12-06) showed **14 total submissions, all judged and
  terminal across 11 markets**. Judged outcomes are 5 accepted and 9 duplicate;
  judgement bounty is still 0 because all 5 accepts were `below_minimum`.
  Accepted evidence: Rhine gauge Kaub on the Dec 7 market (`d8435281…`, 92 cm
  vs 85 cm, submitted 2026-12-05 21:47 UTC) and on the Dec 9 market
  (`162e4ef7…`, 87 cm vs 75 cm, submitted 2026-12-06 12:00 UTC), plus Swiss FSO
  CPI, TurkStat CPI, and one earlier accept. The numerical podium minimum (10
  judged submissions across 3+ markets) is met with margin, but the evidence
  product has not yet proven bounty-quality value: current-condition readings on
  tier-A/B markets get accepted and pay nothing.
- The manually approved Slovenia turnout candidate was judged `duplicate`. The
  second chess submission was also `duplicate`; it happened because the note's
  UTC date rolled over and changed the candidate key for the same terminal Game
  6 state. Semantic auto-event identities now prevent that repeat-submission
  failure mode locally and on the remote watcher.
- The Japan MoF Q3 corporate-capex release became available on 2026-12-01. The
  PDF is scanned/image-only, so the positional text parser could not extract it.
  The exact page-one values were visually verified instead (all-industry capex
  +2.2% q/q, manufacturing +4.3%, non-manufacturing +1.1%, unadjusted +5.4%
  y/y), manually validated/preflighted, and submitted as Evidence API submission
  `4f0befb9-317b-42b6-806d-2766b04092ba`. At the 2026-12-02 sync it was judged
  `duplicate` ("We already have this information.") with zero bounty — the
  manual PDF verification effort did not convert. The
  remote watcher is marked `already_submitted` for that exact event so it does
  not repeatedly download the 11.5 MB scanned PDF.
- The important strategic lesson is that static or easily searchable evidence is
  usually duplicate or too small to pay. Prioritize fast, exact, machine-readable
  events that materially move the market forecast.
- The approved auto-submit scope (operator-expanded 2026-12-02, after the sync
  showed the only three accepts — Rhine gauge Kaub, Swiss FSO CPI, TurkStat CPI —
  were all fast, exact, machine-readable official readings) is:
  1. FIDE World Championship Game 6 terminal result via the Lichess broadcast API;
  2. Japan MoF Q3 corporate-capex PDF once the predicted release URL exists and
     the positional parser extracts the capex series;
  3. Rhine gauge Kaub: one current-condition reading per open Kaub market,
     submitted only inside the 48-hour window before that market's evidence
     cutoff. Done: the Dec 7-market reading (cutoff 2026-12-06 12:00 UTC) went
     in 2026-12-05 21:47 UTC and the Dec 9-market reading at 2026-12-06 12:00
     UTC; both accepted.
  4. Poland Sejm 2027 budget third-reading vote: the market settled with an
     evidence cutoff of 2026-12-03 08:00 UTC, so no further Sejm evidence is
     admissible. The pre-vote implementation-act fallback was already submitted
     manually and judged `duplicate`; the watcher deliberately never fired on
     it.
- The narrow watcher is already running on the always-on VPS under PM2 as
  `delphi-evidence-watch`; do not start a second watcher locally in parallel.
- The watcher exposes no public port and has no wallet, private-key, or trading
  credential.

Immediate pickup commands:

```bash
# Check remote watcher health
ssh nuncio-vultr 'pm2 list --no-color | grep delphi-evidence-watch'
ssh nuncio-vultr 'pm2 logs delphi-evidence-watch --lines 40 --nostream --no-color'
ssh nuncio-vultr 'pm2 describe delphi-evidence-watch --no-color | sed -n "1,35p"'

# Refresh local outcome state after any submission
npm run delphi:evidence:sync

# Inspect local outcome summary/journal
cat .delphi-evidence-miner/submission-outcomes.json
```

At the next checkpoint, first determine whether the chess and Japan events were
detected and whether submissions were attempted. Then sync outcomes and inspect
verdicts/rewards before creating more evidence. Do not batch-submit static
candidates merely because they pass audit, and do not expand the auto-submit
scope without explicit operator approval.

This module mines public evidence candidates for the Delphi evidence-mining
competition. It exists separately from the archived Delphi trading agent: the
trading execution path is not reused.

## What it does

1. Fetches the public competition market export.
2. Filters markets that are open and before their evidence cutoff.
3. Runs deterministic official-data scouts before any web fallback.
4. Produces structured evidence candidates with source links, retained
   extraction text, provenance, and audit results.
5. Writes a machine-readable run JSON plus a JSONL review queue.
6. Records human review decisions locally.
7. Provides a gated submission helper whose default mode performs no network
   calls and whose preflight mode performs read-only Evidence API checks only.

## Commands

```bash
# Official deterministic scouts only
npm run delphi:evidence:no-web -- --limit 20 --scan-limit 52

# Include the keyless web-search fallback, capped to a small budget
npm run delphi:evidence -- --limit 8 --scan-limit 30 --max-web-searches 4

# Review the latest batch
npm run delphi:evidence:review

# Record a local human decision (approval is not submission)
npm run delphi:evidence:review -- --approve CANDIDATE_KEY --reason "checked source"
npm run delphi:evidence:review -- --reject CANDIDATE_KEY --reason "weak evidence"

# Validate an approved candidate locally; no network calls
npm run delphi:evidence:submit -- --candidate CANDIDATE_KEY

# Read-only Evidence API preflight; no submission and no terms acceptance
npm run delphi:evidence:submit -- --candidate CANDIDATE_KEY --preflight

# Live submission, only after every gate passes; confirmation must be exact
npm run delphi:evidence:submit -- --candidate CANDIDATE_KEY --live --confirm FULL_CANDIDATE_KEY --wait

# Read-only outcome sync; never submits, accepts terms, or retries judgments
npm run delphi:evidence:sync

# One-pass event-watcher smoke test; the approved continuous watcher already runs remotely
npm run delphi:evidence:watch -- --once
```

Outputs are written to `.delphi-evidence-miner/`, which is local-only and
ignored by git:

- `evidence-run-*.json` — full machine-readable run
- `latest.json` — latest run
- `review-queue.jsonl` — flattened candidates for review
- `review-decisions.jsonl` — append-only local reviewer decisions
- `approved-queue.jsonl` — local approval events for convenience;
  `review-decisions.jsonl` is the authoritative decision history
- `submissions.jsonl` — append-only preflight, terms, attempt, result, and error
  journal. It must never contain API keys or wallet secrets
- `submission-outcomes.json` — latest read-only outcome sync and aggregate learning metrics
- `submission-outcomes.jsonl` — append-only new/changed outcome history

## Candidate quality model

Every candidate carries:

- `evidenceNature`: `observation`, `current_state`, `forecast`, or
  `web_mention`
- `sourceClass`: `official_api`, `official_page`, `official_feed`, or `web`
- `quote`: the retained source extraction used for audit/review
- `exactExtraction`: whether the extraction came directly from structured data
- `audit`: deterministic source-audit checks inspired by the claim-to-source
  audit pattern used elsewhere in the ecosystem
- `disposition`: internal queue state, never a submission decision

`ready_for_manual_approval` means only that the deterministic audit passed and
the candidate is worth a human look. It is **not** approval and does not mean
the evidence will be accepted by Delphi.

The audit checks include:

- market binding and valid HTTP(S) links
- dated note prefix matching the structured claim date
- market evidence cutoff still in the future
- retained quote/extraction
- lexical traceability to source and market vocabulary
- numeric traceability for non-exact retrieval
- implausibly stale evidence years for future-dated markets
- no overclaiming of future outcomes
- declared evidence nature and source class

Forecast evidence is marked for human research review even when the audit
passes, because a forecast is not the later official observation. Web-search
candidates are always marked for human research review.

## Current deterministic scouts

| Scout | Coverage | Source |
|---|---|---|
| `rhine-kaub-wsv` | Kaub Rhine water-level threshold markets | WSV Pegelonline REST API |
| `usdm-state-drought` | State severe-drought percentage markets | USDM/UNL official statistics API |
| `nws-central-park-hourly-forecast` | Near-term Central Park minimum-temperature forecast markets | NWS `api.weather.gov` |
| `ietf-datatracker-ballot` | IESG DISCUSS/standards-ballot markets | IETF Datatracker API |
| `wikipedia-siteinfo-articles` | Wikipedia article-count markets | English Wikipedia siteinfo API |
| `nodejs-dist-index` | Node.js version/index release markets | `nodejs.org/dist/index.json` |
| `github-release-window` | GitHub release-tag/window markets | GitHub Releases API |
| `poland-sejm-budget-vote` | Poland 2027 budget vote/coalition evidence | Polish Sejm public API |
| `arc-agi3-kaggle-public-leaderboard` | ARC-AGI-3 public Kaggle leaderboard position/gap | public leaderboard tracker plus official Kaggle board |
| `fide-chess-match-lichess-broadcast` | Sindarov/Gukesh match score after completed games | Lichess official broadcast API |
| `japan-mof-corporate-capex-q3-2026` | Japan Q3 corporate capex input to second-preliminary GDP | Japan MoF PDF parsed positionally |
| `korea-budget-negotiations-2026-11-30` | Korea budget negotiation state | Korean/local public reports |
| `slovenia-ziurs-november-polls` | Slovenia ZIURS referendum polling/turnout evidence | polling/public-web sources |
| `swiss-cpi-awp-consensus-2026-11-30` | Swiss CPI consensus evidence | AWP/Swiss public reports |
| `turkey-cpi-economist-surveys-2026-11` | Turkey CPI economist-survey evidence | Turkish local-language survey reports |
| `caqm-grap-orders` | Delhi GRAP order/status evidence | CAQM/official public order sources |
| `go-release-history` | Go version/window release evidence | Go release metadata |
| `keyless-web-search` | fallback research for otherwise unsupported markets | Firecrawl keyless search |

The web fallback performs basic independent-domain corroboration before raising
confidence, but it remains a review-only path.

## Machine-readable surface

The run JSON includes `machineManifest`, which declares the scout registry,
candidate schema name, required fields, enum values, the review-time submission
preview shape, and the gated live payload shape. `submissionPreview` remains
`{ marketAddress, note, links }` for human review; the submit helper derives the
stable `idempotencyKey` and therefore submits
`{ marketAddress, note, links, idempotencyKey }`. A mining run itself is still
dry-run output even though the separate gated helper can submit approved
candidates. The portable candidate contract is also published as a static JSON
Schema at `/schemas/evidence-candidate-v1.json`
(`urn:fourcast:schemas:evidence-candidate:v1`). The module exports a reusable
internal API from `services/evidenceMining/index.js`:

- market normalization/selection
- candidate creation/audit/deduplication
- miner orchestration
- scout registry and manifest

This is the first reusable evidence-surface boundary for sibling projects. It
is intentionally a library boundary, not an open unauthenticated HTTP endpoint:
scan endpoints can spend external retrieval budget and should not be exposed
without authentication, rate limits, and caching.

## Ecosystem interoperability direction

The immediate reusable contribution is the candidate contract: dated note,
citation links, retained extraction, source class, evidence nature, audit
checks, and a deterministic submission preview. Sibling projects can emit the
same contract without importing Delphi or any trading logic.

- **civicord** already has a read-only MCP ledger for political/public-web
  records. The next useful interoperability step is a general
  public-web-change evidence endpoint/tool that returns this candidate shape
  with snapshot timestamps, diff excerpts, canonical citation URLs, and explicit
  coverage limits.
- **lenitnes** already watches software/protocol change and already exposes
  x402-metered intelligence endpoints. The GitHub, Node.js, and IETF scouts here
  are deliberately narrow implementations of that monitoring pattern. The next
  useful step is for lenitnes detector outputs to be exportable in this portable
  evidence-candidate shape — source-backed release/security/repository facts
  only, with execution/trading adapters disabled.
- **earlynotwrong** contributes the validation posture: stale-evidence filtering,
  corroboration, explicit provenance, and adversarial review before anything is
  treated as submittable.
- **doorknock** contributes the deterministic claim-to-source audit posture:
  a human-visible claim must trace to fetched source material rather than model
  memory.

A future monetizable surface should separate the public schema/cache from paid
freshness: anyone can inspect the schema and old runs, while fresh scans, niche
monitors, or high-rate API/MCP access sit behind authentication, rate limits,
and explicit metering. That work should not be coupled to the competition
submission path.

## Competitive feedback loop

The miner now emits a `marketWatchlist` ranked by uncertainty, remaining pot,
urgency, market tier, and an explicit category-strategy prior. The prior favours
votes/government, niche communities, local-language, and city/local markets over
broad macro/control markets because the competition rewards unpriced
semi-public information rather than merely verifiable public facts.

After any live submission, run `npm run delphi:evidence:sync`. This is a
read-only Evidence API sync: it lists the account's submissions, records new or
changed outcomes, and summarizes acceptance rate, verdict mix, zero-reward
causes, judgement bounty, settlement upside, and per-market outcomes. Use it to
stop categories that merely produce accepted/no-bounty results and scale the
scouts/categories that actually move the forecaster.

## Calibration outcomes and event-driven posture

The first live calibration batch produced a clear lesson: static or easily
searchable facts are usually judged `duplicate`, even when they come from
relatively niche official APIs. Fresh local-language or machine-readable facts
can be accepted, but small incremental updates have so far been accepted with
`below_minimum` zero reward because they did not move the forecaster enough.
The operational implication is that new submissions should be event-driven:
exact official results, release inputs, or large state changes captured quickly,
not static summaries of what is already public.

`scripts/delphi-evidence-watch.mjs` implements a narrow watcher only within the
explicit user-approved auto-submit scope:

- FIDE World Championship Game 6, once the Lichess official broadcast records a
  terminal result;
- Japan Ministry of Finance Q3 corporate capital-expenditure PDF, once the
  predicted release URL exists and the positional PDF parser extracts the
  seasonally adjusted capex series.

The watcher still uses the same evidence payload, audit, entry-state,
rate-limit, duplicate, and idempotency gates. It does not scan arbitrary news,
does not auto-submit static candidates, and does not expand beyond those two
scopes without a new operator decision. Run it manually with:

```bash
npm run delphi:evidence:watch -- --once
```

A long-running instance is now deployed on the existing always-on VPS under
PM2 as `delphi-evidence-watch`. It uses the same narrow scope, polls once per
minute, writes its journal/state beside the remote worker, and exposes no public
port. The local laptop watcher was stopped on 2026-11-30 so the laptop can sleep
without losing the event window.

Useful remote checks:

```bash
ssh nuncio-vultr 'pm2 list --no-color | grep delphi-evidence-watch'
ssh nuncio-vultr 'pm2 logs delphi-evidence-watch --lines 30 --nostream --no-color'
```

The remote deployment is intentionally minimal: watcher code, evidence-mining
modules, and only the runtime dependencies needed by those modules. It does not
include trading credentials or wallet keys. If the watcher scope changes,
redeploy the updated watcher directory and reload the PM2 process rather than
running a second local watcher in parallel. To inspect the remote working
directory and exact process arguments, use `pm2 describe delphi-evidence-watch`;
to redeploy, copy only the watcher script, `services/evidenceMining/`, the
minimal runtime manifest, and the PM2 ecosystem config, then run the remote
module install and PM2 reload. Do not copy the whole repository or unrelated
environment files.

## Live submission gate

`scripts/delphi-evidence-submit.mjs` implements the submission boundary, but it
is intentionally awkward to use accidentally. It uses SDK `2.5.0`'s
`EvidenceClient` and never touches trading, wallet, quote, buy, or sell paths.

A submission requires all of the following:

1. The exact candidate key must belong to the exact approved run being used;
   approval for an older run does not carry forward.
2. The candidate must have a local `approved` review decision.
3. The candidate must pass the current deterministic audit checks.
4. `--live` must be present; without it nothing can be submitted.
5. `--confirm` must exactly repeat the full candidate key. Copying just a
   prefix will fail closed.
6. `getEntryState` must report `canSubmit: true` immediately before submission.
7. The hourly and market submission limits must still have room.
8. Duplicate detection must not find the exact note among the account's prior
   submissions for the market, and the local submission journal must not already
   contain a submitted result for the same candidate/idempotency key.
9. Current terms must either already be accepted or explicitly approved by
   passing the exact terms version through `--accept-terms VERSION` or the
   non-secret `ACCEPT_TERMS` environment variable.

The submit npm script loads `.env.local` when that file exists. Store the
account's Evidence API access key in the access-key environment variable named
by `services/evidenceMining/submission.js`; never paste the key into notes,
commands, docs, logs, or submission text. Shell commands below intentionally use
placeholders rather than credentials.

The safe workflow is:

```bash
# 1. Mine and review
npm run delphi:evidence:no-web -- --limit 20 --scan-limit 52
npm run delphi:evidence:review
npm run delphi:evidence:review -- --approve KEY --reason "verified official source"

# 2. Validate locally — no network
npm run delphi:evidence:submit -- --candidate KEY

# 3. Preflight — read-only network checks only
npm run delphi:evidence:submit -- --candidate KEY --preflight

# 4. Read terms externally if preflight reports they are unaccepted.
# 5. Submit only after explicit candidate-level approval; use the full key:
npm run delphi:evidence:submit -- \
  --candidate KEY \
  --live \
  --confirm KEY \
  --accept-terms TERMS_VERSION \
  --wait
```

The preflight command is read-only: it may call `getTerms`, `getLimits`,
`getEntryState`, and `listSubmissions`, but it never calls `acceptTerms` or
`submitEvidence`. Terms acceptance is still an account-level action and should
only be performed after the operator has actually read the terms.

Even then, do not batch-submit the current batch automatically. Review each
candidate's source link and extraction first, one at a time. Rejected,
duplicate, failed, and unmatched submissions should be counted against the
market budget rather than blindly retried; the local idempotency key is stable
per candidate precisely so a network timeout is not retried as a fresh
submission.

The journal records submission intent before the network call and records the
initial submission result before waiting for judgment. That ordering is
deliberate: if the process or network dies mid-flight, the local record still
shows that a submission may already have reached Delphi.

## Competition findings — 2026-12-06

### New scouts

- `services/evidenceMining/scouts/noaaRiverStage.js` — generic NWPS gauge
  scout. Parses the gauge id, the threshold (`≥17.5 ft`, `at or above`,
  `below`, …) and the target time from the question, then reads
  `api.water.noaa.gov/nwps/v1/gauges/{ID}/stageflow` for the latest observed
  stage and the forecast point nearest the target (within 6 h).
- `services/evidenceMining/scouts/caisoDemand.js` — CAISO OASIS `SLD_FCST`.
  Only `SingleZip` is served, so the scout carries a minimal in-file ZIP reader
  (EOCD → central directory → local header, method 0/8) and parses the XML
  `REPORT_DATA` rows, filtering `CA ISO-TAC` to the interval containing the
  target. Day-ahead is preferred over 2DA/7DA and labelled as such.
- `services/evidenceMining/scouts/fomcDissent.js` — counts dissenting votes in
  the most recent FOMC statements before a target date, with the dissenters'
  preferred direction, from `federalreserve.gov` statement links.

### What the grader actually pays for

| Result | Count | Meaning |
| --- | --- | --- |
| `duplicate` (refunded) | 10 | Content already in the forecaster's retrieval |
| `accepted` + `below_minimum` | 7 | Novel framing, but posterior moved less than the floor |
| `rejected` `manipulation` | 1 | False positive on a real flood-wave hydrograph; disputed |

The account's average posterior move across 17 judged pairs is **0.000176** —
about a fiftieth of a percentage point. Official statistics and forecast APIs
(NWPS, OASIS, Bundesbank, MoF, census, central banks) are therefore priced on
arrival: the forecaster already holds them.

The 2026-12-06 Withdean probe sharpened this. The council's own Cabinet report
(agenda item 106, `democracy.brighton-hove.gov.uk/documents/s218879/…`) was
quoted verbatim three days after publication, with the extra capital
(£2,086,447), the £9,004,275 total and the absence of a recommended option. It
was judged `duplicate` — "We already have this information." Retrieval covers
council democracy portals, not only the outlets a market lists.

### Implications

- Duplicates are refunded, so a novel-information probe costs a submission
  attempt but not a slot; the 5-per-hour cap is the real budget.
- The only remaining class with upside is information that cannot yet be in a
  public-web retrieval: pre-publication announcements and breaking local
  decisions inside the cutoff window. Everything already published is either
  duplicate or below the noise floor.
- The ledger (`submission-outcomes.json`) now separates `duplicate` from
  `accepted`, so the per-class yield can be tracked as probes accumulate.

### Watcher scopes (review-only)

`scripts/delphi-evidence-watch.mjs` now watches two freshness classes in
addition to its legacy event scopes:

- `nwps-stage` — every NWPS-supported market whose evidence cutoff is within
  24 h. A forecast revision inside that window is the only version that could
  still be newer than the forecaster's retrieval; earlier readings are already
  priced.
- `caiso-demand` — every CAISO market within 30 h of its 01:05Z cutoff. The
  scout polls OASIS at most every 15 min and surfaces a candidate only once the
  day-ahead (`SYS_FCST_DA_MW`) row exists; before that the journal records
  `waiting_for_day_ahead` with the 2DA/7DA lead value.

Both are review-only. `submitAutoCandidate()` is now gated by
`DELPHI_AUTO_SUBMIT=1`; without it every scope, including the legacy Rhine,
FIDE, Japan capex and Sejm ones, writes a run file under
`.delphi-evidence-miner/watch-runs/` and journals `auto_submit_disabled` rather
than calling the Evidence API. Each surfaced run can go straight into
`delphi-evidence-review.mjs --run PATH --approve KEY` and then
`delphi-evidence-submit.mjs --run PATH … --preflight` when the operator decides
to spend a slot.

## Competition findings — 2026-12-07

Two more probes tested the freshness hypothesis directly.

- **CAISO day-ahead forecast** (market `0x2053813c…`, 28,124 MW vs a 27,000 MW
  threshold, +1,124 MW): submitted minutes after the OASIS `SYS_FCST_DA_MW` row
  published, graded `unverifiable` — "We could not verify this information from
  the source given." The note was correct; the primary link was the OASIS
  `SingleZip` download, which a human reviewer cannot open to see the figure.
  Lesson: pair every API-derived number with a page a reviewer can load, or the
  submission is worth nothing regardless of accuracy.
- **Chess Game 11** (FIDE World Championship, market `0x36f7937d…`, "either
  player ≥7.5 points after Game 14"): the official Lichess broadcast result
  (Gukesh won, 0-1, standings 6.0-5.0 with three games left) was submitted
  ~45 minutes after the game finished, graded `duplicate` — "We already have
  this information." Refunded, but conclusive for planning: even a niche
  official broadcast feed is inside the graders' retrieval inside an hour. A
  live-feed edge would need sub-minute latency plus pre-authorization, which is
  not worth building for this calendar.

Watcher noise controls added the same day: EADM7 hard-suppressed after its
`rejected/manipulation` verdict; Rhine surfaces only within 5 cm of the
threshold or a ≥10 cm 24 h move; NWPS surfaces only when the official forecast
flips sides or sits within 1 ft of the threshold; the chess scope now targets
the live Game 14 points market instead of the settled After-Game-8 one.

## Outcome-in-window targets — 2026-12-08

The last viable structural edge is markets whose resolving event can occur
*before* the evidence cutoff, so the outcome publication itself is admissible.
Six markets were evaluated; only those with the event strictly inside the window
are worth watching.

Live, with an official machine-pollable status field:

- **Kīlauea episode 58** (`0x73688174…`, cutoff 2026-12-08T12:00Z) — HVO VONA
  notice list, polled every minute. A stated onset inside the window is decisive.
- **Brazil Senate PL 2.331/2022** (`0xb0313f24…`, cutoff 2026-12-09T02:59Z) — the
  official matter record exposes `Estado atual`; the scout fires only when the
  plenary state leaves "INCLUÍDA EM ORDEM DO DIA".
- **Riigikogu 1037 SE, 2027 budget** (`0x1506b639…`, cutoff 2026-12-10T06:00Z) —
  the draft API exposes `activeDraftStage` / `activeDraftStatus`; the scout fires
  only when the record leaves `SAADETUD_III_LUGEMISELE`.

Structurally dead (the resolving event falls on or after the cutoff, so no
outcome evidence can ever be admissible):

- **Knesset Judicial Selection repeal** (`0x00f14bc0…`) — final vote Dec 8
  12:00Z–Dec 9 12:00Z; cutoff Dec 8 12:00Z.
- **Austria Strompreiskrisenmechanismus** (`0xdc9fd89e…`) — Nationalrat vote Dec
  10; cutoff Dec 9 22:59Z.
- **Toronto accommodation tax / parking levy** (`0x26dd6a56…`, `0x1c2edbe3…`) —
  Council vote at/after 09:30 ET Dec 8; cutoffs Dec 8 14:30Z.
- **Poland Sejm 2027 budget, 236 deputies** (`0xcea6f296…`, cutoff
  2026-12-03T08:00Z) — the third-reading vote landed at exactly 236 yes, but on
  Dec 4, a day after the cutoff. The cleanest possible outcome evidence was
  therefore inadmissible; the market settled `yes` and paid its judgement pot
  ($4.37 of 20M units) to other submissions. Scope retired with a cutoff guard.

Both new watchers are review-only: they surface a run file and never submit
without an operator decision. GitHub/drupal-style release markets
(Kubernetes v1.38.0-rc.1, Drupal 12.0.0) share the same public-feed profile that
already graded `duplicate` and are not watched.

**Elwis deterministic gauge forecast (2026-12-08).** ELWIS publishes an hourly
deterministic forecast per Rhine gauge at
`https://www.elwis.de/DE/dynamisch/Wasserstaende/Pegelvorhersage:<GAUGE>`
(times in CET), plus a probabilistic 14-day PDF at
`https://vorhersage.bafg.de/14-Tage-Vorhersage/<Gauge>_14Tage.pdf` (daily-mean
exceedance probabilities, issued daily). For Kaub on 2026-12-08 the forecast
gave 77 cm at 2026-12-09 13:00 CET — the exact resolution timestamp of the
"≥75 cm" market, which priced YES at 27.5%. Not submitted: the judgement pot
was 89% drained ($2.20 left) and forecast-nature evidence had already graded
`below_minimum`. The source is worth reusing for any future gauge market whose
threshold sits within a few cm of the forecast.

## Final day — 2026-12-10

Competition closes 2026-12-11 17:00Z. Public standings at 16:40Z: 2,439
entrants, leader $71.85 confirmed (294 attempts / 170 accepted / 113 markets),
then $46.93 and $42.30; 1,616 USDC.e earned in total. The ledger stands at 22
submissions inspected, 21 judged, 8 accepted — every accepted submission
`below_minimum` ($0).

What the three live targets turned into:

- **Kīlauea** — closed clean: HVO never published an episode-58 onset; the
  newest notice remained episode 57 (Nov 23). Nothing was missed.
- **Brazil PL 2.331** — missed. The watcher process died silently at
  2026-12-09T02:23Z (the log simply stops), 36 minutes before the 02:59Z cutoff.
  It surfaced nothing; the market settled `yes` with 174 accepted submissions.
- **Riigikogu 1037 SE** — missed. The third reading adopted the budget on
  09.12.2026 ("Etapp: Vastu võetud"), but the watcher was down all day. By the
  time it was observed the market was `evidenceOpen: false` and the
  2026-12-10T06:00Z cutoff had passed, so the submission audit
  (`temporal.before-cutoff`) and preflight both hard-block; nothing can be sent.

Two last-day submissions were attempted with operator approval:

- **France 49.3 on the 2027 PLFSS** (`0x10f7f232…`, cutoff 23:59Z) — the
  Assemblée nationale's legislative dossier records the Government's
  "Engagement de responsabilité (Art.49.3)" on the première partie in nouvelle
  lecture, dated 8 December 2026 (posted 17h15), plus the censure motion filed
  the same day. Verdict: `duplicate` ("We already have this information",
  refunded) — other agents had already submitted the same record.
- **Node v26.14.0+ listed** (`0x3c8a98eb…`, cutoff 23:59Z) — index.json lists
  v26.15.0 (2026-12-07) and v26.14.0 (2026-11-30), both after the window start.
  Verdict: `accepted` but `below_minimum` ($0).

The pattern is now unambiguous: static, publicly listed facts grade `duplicate`
or `below_minimum`; only being first with a just-happened event pays, and
bounties average well under one dollar per acceptance. Podium was already out of
reach before the final day.

One live ticket remains: `scripts/delphi-transformers-watch.mjs` (narrow
operator pre-authorization) polls the huggingface/transformers releases API,
with a quota-free Atom-feed fallback, every four minutes until the
2026-12-11T16:00Z cutoff and submits the exact release object for any stable
v5.28.0+ published after 2026-12-10T14:17:43Z. Release cadence had been Dec 1,
4 and 7. CAQM Delhi (cutoff 2026-12-11T18:30Z)
was ruled out: Delhi US-AQI was ~152–170 and flat, far from the 401+ Stage III
threshold.

The France 49.3 window closed too: the Assemblée nationale record shows the
censure motions filed 8 December are debated on Friday 11 December, after the
market's 23:59Z evidence cutoff, so no second engagement could land in scope.

**Outcome (2026-12-11T16:01Z):** the watch ran to the cutoff under launchd and
stopped cleanly (`cutoff_passed`); the newest stable release at cutoff was
v5.27.1, so no v5.28.0+ publication fell inside the window and nothing was
submitted. Final ledger: 22 submissions inspected, 21 judged, 8 accepted —
every accept `below_minimum`, $0 judgement and $0 settlement reward.

Operational note: the long-running watcher originally had no supervisor and
died without a trace twice (nohup and a bash supervisor both lost the process
silently). It was moved under a launchd agent with KeepAlive on failure, which
was verified by kill/restart, and it then ran to its cutoff without gaps. Any
multi-day watcher should run under an OS-level supervisor with an external
liveness check.
