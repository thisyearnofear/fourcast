# Fourcast Telegraph Miner

Telegraph miner whose Season II product is a **settlement/outcome reader**. For a named Polymarket or Kalshi market it reports whether the venue still has the market open, or which side the venue settled, and it leaves `verified: false`. When no market exists, a narrow public-record fallback answers only explicit winner/loser outcomes from source-linked Wikipedia evidence and now returns the exact evidence sentence it used. A fixture ask still falls through to TxLINE, then ESPN. A Solana Merkle proof is attached only when TxLINE actually publishes one (the free-tier proof endpoint returns 500; see TxLINE Setup).

The live Season II registration is **6309** on Ethereum Sepolia, registered 2026-12-01 in tx `0x06bd4189ea00013185a7b11b237500c76ff4c1bc6ac62009a2b68e9973c92955`. It pins `https://miner.sportwarren.com/telegraph-v2.yaml` at SHA-256 `0xaac0cd44b02d77d01f00a34abebf5d51e79775d1699ebc4d4f57728bf65b1b49` and declares only `EVENT_OUTCOME_RESOLUTION_GENERAL`. The earlier Base Sepolia registration 4878 is legacy because the live node watches the Ethereum Sepolia diamond. Live node state read 2026-12-22: active, approved 3/5 and routable; survey score `0.5523`, rank 6/37, but only **4 requests served** versus the leader's 229+ — low verified consumption is the current weakness.

> Season I scored this miner 0. Instrumentation, dual-shape `GAME_RESULT`, and the evaluator-track finding are in the same doc. Do not enter the evaluator track.

## Intents

| Intent | Description | Sources |
|--------|-------------|---------|
| `EVENT_OUTCOME_RESOLUTION` | Named Polymarket or Kalshi market: `open`, or the venue's settled side. Unnamed text tries a fixture, then Polymarket search, then explicit public-record winner evidence. | Gamma API, Kalshi public API, Wikipedia public record; fixtures via the sports path |
| `GAME_RESULT` | Final result of the most recent *completed* game | TxLINE (Merkle proof only when published), then ESPN |
| `SPORTS_SCORE` | Live or most recent score for a team/fixture/league | TxLINE, then ESPN |

Scored ids on the node end in `_GENERAL` (`EVENT_OUTCOME_RESOLUTION_GENERAL` and the two sports ids). The diamond accepts the bare names above and reverts on the `_GENERAL` strings. The handler advertises the `_GENERAL` ids. Both forms are accepted on `POST /query`.

## Season II changes (v1.1)

Season I scored this miner 0 on `GAME_RESULT`: the free TxLINE tier has no
history, so most asks came back "no completed match", and nothing told us.
v1.1 fixes the cause and instruments the rest.

- **Free finals.** When TxLINE has no live/final answer, the miner reads ESPN's
  public scoreboards (MLB, NFL, NCAAF, NBA, WNBA, NHL, EPL, MLS, La Liga,
  Bundesliga, Serie A, Ligue 1, UCL), looking back `ESPN_LOOKBACK_DAYS` (4).
  The `GAME_RESULT` miners that did score in Season I answered from free
  official feeds too.
- **Attributed answers.** `reason` is a sentence naming who beat whom, winner's
  score first: `Buffalo Bills beat Los Angeles Chargers 24-16 (final)`. The
  scalars (`score` home-away, `winner`, `answer.*`) are unchanged for on-chain use.
- **Absence is absence.** No `"Unknown"` team names, no `0-0` for a game that has
  not started, no `verified: true` without a proof. A miss is `label: no_result`,
  `answer: null`, and a `reason` saying what was searched. Team matching requires
  every word of the name, so "Manchester City" never matches Manchester United.
- **Two kinds of evidence, never merged.** Every answer carries
  `metadata.attestation` (Ed25519 over the settle fields, which proves this
  miner said it). Only TxLINE answers with a published proof carry
  `answer.proof` and `verified: true`, which proves the data. ESPN answers are
  signed but say `verified: false`.
- **Instruments.** `GET /api/asked` (last 50 requests: field, text, resolved
  intent, outcome, source, latency), `GET /health` (`degraded` when every called
  upstream is failing; still HTTP 200), `npm run survey` (live network standing).

## Part 2 / Cascade upgrade (v1.2, local)

The 2026-12-22 upgrade keeps one resolver as the source of truth and adds a
thin integration facade instead of a second semantic engine:

- `src/eventOutcomeService.js` is shared by `/event-outcome` and
  `/cascade-calibration`; the facade cannot paraphrase the proposition or relax
  fail-closed resolution behavior.
- Public-record answers now carry `evidence.quote` and `evidence.quote_verified`.
  `quote_verified` only means the normalized sentence appears verbatim in the
  retrieved source extract. It does **not** prove the underlying real-world
  claim.
- Venue answers carry market URL, resolution source and rules excerpt in the
  structured evidence object. A prediction-market record remains scoped to the
  named market; it must not be generalized to a broader event.
- `resolved_yes` is present only for yes/no outcomes. For unresolved outcomes it
  is omitted; downstream callers must not treat missing as false.
- `/cascade-calibration` labels yes/no outcomes as scoring-eligible Brier
  outcomes (`1`/`0`) and marks unresolved claims `scoring_eligible: false`.
  Unknown is excluded from calibration rather than converted into a failure or
  zero-confidence score.

**Deployment state (2026-12-22):** v1.2 is **live and pinned on-chain**.
`/cascade-calibration` answers correctly, `/event-outcome` evidence carries
verified quotes, and the hosted YAML hash is
`20cdde56951e0effea9919a2d57330eb77ec12bf0af4adfc0ae5fcbd239ec66e`.
Registration 6309 was updated in place via `updateMinerFor` meta-transaction —
tx `0xc0d5c09b263b420602539f0d8dd20453d5744c20e4f79a87fc956e63703a364a` —
with the owner signing EIP-712 typed data and the relay paying gas; zero bond
was charged because the intent list is unchanged. The node serves the prior
version until it re-indexes the update event. Health shows `degraded` only
because the TxLINE subscription lapsed on 2026-12-18; that affects the sports
fixture fallback, not outcome resolution or calibration.

The V2 manifest is `telegraph-v2.yaml`; legacy `telegraph.yaml` documents the retired Base Sepolia registration. Deploy is
`git pull` + `npm ci` + `pm2 restart`, plus `MINER_SIGNING_KEY` in `.env.agent`
(below).

## Endpoints

| Endpoint | Purpose |
|---|---|
| `GET /event-outcome` | Canonical Season II endpoint for `EVENT_OUTCOME_RESOLUTION_GENERAL`; accepts `?event=` and returns `outcome`, `resolved`, `resolved_yes`, `winner`, `resolved_at`, `sources`, `evidence` |
| `GET\|POST /cascade-calibration` | Cascade calibration facade over the same resolver; unresolved claims are excluded from Brier scoring rather than treated as failures |
| `POST /query` | Legacy signed envelope. Envelope `{intent, params}` or flat `{query}` / `{team}` |
| `GET /health` | `ok` / `degraded` + per-upstream last success/failure |
| `GET /status` | Sources, leagues, signing-key state |
| `GET /api/asked` | What the network actually asked, and how each ask ended |
| `GET /.well-known/fourcast-miner.json` | Signing public key, signed fields, how to verify |

`/api/asked` is public and unauthenticated by design (so judges and we can read
it without a key). It stores request text truncated to 200 chars, with no IP
addresses, in memory only.

## Tools

```bash
npm run survey                         # our rank/score per intent vs the live network
npm run survey -- --intent GAME_RESULT # one intent, top 5 miners + scorer bar
npm run survey -- --all                # every scored intent
npm run verify -- --team "Buffalo Bills" --intent GAME_RESULT   # ask + verify live
npm run verify -- --condition 0x9634720e2a79a983d1770a529475a712b440021fe3aa61fc3c4491e69ef0f120
npm run verify -- --market 520210      # named Polymarket market id
npm run verify -- --ticker KXFEDDECISION-26OCT                 # named Kalshi ticker
npm run verify -- --url http://localhost:8402 --query "Did the Bills win?"
npm run verify -- --file saved.json    # verify a response you kept
npm run keygen                         # new MINER_SIGNING_KEY (put in .env.agent, never git)
```

`verify` checks the attestation against the key at `/.well-known` (not the key
inside the response), checks that the displayed values are the signed values,
and for TxLINE answers checks the proof shape and compares the root with the
Solana daily-root account. Each check is reported separately. A check that
can't run is shown as `--`, never as a pass.

Read `npm run survey` before any registration change. On 2026-12-22 it showed
`EVENT_OUTCOME_RESOLUTION_GENERAL` best `0.9650` (`takar-outcome`) and Fourcast
`0.5523`, rank 6/37, with only 4 requests served. The sports intents remain
secondary to the Season II outcome-resolution product.

## Position

A score feed reports the game. A resolution proposer bonds an outcome on UMA and waits out a challenge. This miner does the third job: it reads a venue's own record.

- **Named market.** `condition_id`, `market_id`, `slug`, `market_url`, or a Kalshi `ticker` / `event_ticker` / `series_ticker`. Kalshi has no public text search; the handler returns `kalshi_needs_ticker` instead of guessing.
- **Five statuses a contract can switch on.** `classifyOutcome` in `services/markets/outcomeSettlement.js` reads the venue's own terminal record:

  | `answer.status` | Meaning | Contract action |
  |---|---|---|
  | `resolved` | One unambiguous winner: exactly one price is 1 and the rest 0 (N-outcome included), or Kalshi `result` is `yes`/`no`. | **Release.** |
  | `open` | Still trading. | Hold — the escrow has not matured. |
  | `pending_resolution` | Closed or halted, venue not final: UMA `proposed`/`disputed`, Kalshi determined-not-settled, or a terminal state we cannot read. | Hold — poll again later. |
  | `void` | Venue finalized a split or cancellation (UMA-resolved 0.5/0.5; Kalshi non-yes/no result). | Release only when the escrow's own terms say split. |
  | *(absent)* | `answer` is `null` with `metadata.error` `absent` / `ambiguous_market` / `kalshi_needs_ticker`. | Hold — no market read happened. |

  A `slug` or `event_ticker` that matches several markets returns `ambiguous_market` with the candidate list — name one (`condition_id`, `market_id`, or `ticker`); the reader never picks a winner among siblings. Every answer carries `market.uma_resolution_status`, `market.url`, `market.resolution_source`, and a `rules_excerpt` of the venue's own terms. The venue's rules stay the venue's: this miner reports how the venue settled overtime, postponement, or a tie, and does not bond, dispute, or vote on UMA.

- **`verified: false` on every market answer.** A platform settlement is evidence, not a Merkle proof. The Ed25519 attestation proves this miner said it; `market.url` is the venue record a reviewer can open. For public-record outcomes, `evidence.quote_verified` is narrower still: it proves only that the exact quoted sentence appeared in the retrieved extract.
- **Sports is the fixture fallback**, not the headline. `GAME_RESULT` and `SPORTS_SCORE` stay served. They are absent from all fifteen Season II mission buy lists. `verified: true` still means a real TxLINE Merkle root and nothing else.

```bash
# Replayable: a Mission 14 escrow asks "has this market released?"
curl -X POST https://miner.sportwarren.com/query \
  -H "Content-Type: application/json" \
  -d '{"intent":"EVENT_OUTCOME_RESOLUTION","params":{"condition_id":"0x9634720e2a79a983d1770a529475a712b440021fe3aa61fc3c4491e69ef0f120"}}'

# Independently check the signed answer and the signed settle fields:
npm run verify -- --condition 0x9634720e2a79a983d1770a529475a712b440021fe3aa61fc3c4491e69ef0f120
```

**Release rule:** `answer != null && answer.status === 'resolved'` — `answer.winner` is the settled side. Hold on `open` and `pending_resolution`. `void` releases only when the escrow's own terms say split. `verified` is never the release bit; the miner's signature on the response proves this miner said it, and `answer.market.url` is the evidence.

## Query Interface

```bash
# Natural language (auto-detects SPORTS_SCORE vs GAME_RESULT)
curl -X POST http://localhost:8402/query \
  -H "Content-Type: application/json" \
  -d '{"query": "who won Manchester City this weekend"}'

# Structured intent
curl -X POST http://localhost:8402/query \
  -H "Content-Type: application/json" \
  -d '{"intent": "SPORTS_SCORE", "params": {"team": "Liverpool"}}'

# Graceful degradation — unparseable queries return 200, not 500
curl -X POST http://localhost:8402/query \
  -H "Content-Type: application/json" \
  -d '{"intent": "WEB_SEARCH", "query": "what can you offer"}'
```

## Quick Start

```bash
cd telegraph-miner
cp .env.example .env
# Add your TXLINE_API_TOKEN (from TxLINE subscription activation)
npm install
npm run dev
```

Test locally:

```bash
# Get live scores
curl -X POST http://localhost:8402/query \
  -H "Content-Type: application/json" \
  -d '{"intent": "SPORTS_SCORE", "params": {"team": "Inter Miami"}}'

# Get final result with proof
curl -X POST http://localhost:8402/query \
  -H "Content-Type: application/json" \
  -d '{"intent": "GAME_RESULT", "params": {"fixture_id": "123456"}}'

# Health check
curl http://localhost:8402/health

# Full status
curl http://localhost:8402/status
```

## Deploy (VPS — same host as other Fourcast workers)

The miner runs on `nuncio-vultr` alongside the fourcast-agent and delphi-agent
workers, managed by PM2. Unlike the other workers (headless, no port), this one
exposes port 8402 for incoming Telegraph network requests.

### First deploy

```bash
ssh nuncio-vultr
cd /home/linuxuser/fourcast
git pull --ff-only

# Install miner deps
cd telegraph-miner && npm ci && cd ..

# Create logs dir
mkdir -p telegraph-miner/logs

# Start under PM2
pm2 start deploy/telegraph-miner.ecosystem.config.cjs
pm2 save
pm2 logs telegraph-miner --lines 20
```

### Update

```bash
ssh nuncio-vultr
cd /home/linuxuser/fourcast
git pull --ff-only
cd telegraph-miner && npm ci && cd ..
# once: persistent signing key, so attestations verify across restarts
grep -q '^MINER_SIGNING_KEY=' .env.agent || node telegraph-miner/scripts/keygen.mjs >> .env.agent
pm2 restart deploy/telegraph-miner.ecosystem.config.cjs --update-env   # re-reads .env.agent

# Verify it actually bound the port (don't trust "online" alone):
curl -s http://localhost:8402/health
curl -s https://miner.sportwarren.com/.well-known/fourcast-miner.json   # persistent: true
```

**PM2 v7 gotcha (bit us 2026-09-01):** PM2 forks apps through
`ProcessContainerFork.js`, so inside the app `process.argv[1]` is PM2's
container, not this script. `src/server.js` gates `app.listen()` on being the
entrypoint using `process.env.pm_exec_path` (PM2 sets it to the real script
path) — if you swap that check back to `argv[1]`, the process will show
`online` in pm2 forever while binding nothing. If pm2 says online but
`/health` refuses connections, check the listen gate first, then
`pm2 delete telegraph-miner && pm2 start deploy/telegraph-miner.ecosystem.config.cjs`.

### Expose publicly (nginx)

The miner needs a public HTTPS endpoint for Telegraph to reach it. Add to
the VPS nginx config:

```nginx
server {
    listen 443 ssl;
    server_name miner.sportwarren.com;

    ssl_certificate     /etc/letsencrypt/live/miner.sportwarren.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/miner.sportwarren.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:8402;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Then: `sudo certbot --nginx -d miner.sportwarren.com && sudo nginx -t && sudo systemctl reload nginx`

### Docker (alternative)

```bash
docker build -t fourcast-telegraph-miner .
docker run -d --restart=unless-stopped -p 8402:8402 \
  --env-file /home/linuxuser/fourcast/.env.agent \
  --name telegraph-miner \
  fourcast-telegraph-miner
```

## Current registration status

Live Season II network: **Ethereum Sepolia** (`11155111`). The active diamond is `0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b`; the Base Sepolia diamond used by registrations 128/148/4877/4878 is legacy.

| Layer | Current state |
|---|---|
| Registration | **6309**, emitted by `MinerRegistered` in [`0x06bd4189ea00013185a7b11b237500c76ff4c1bc6ac62009a2b68e9973c92955`](https://sepolia.etherscan.io/tx/0x06bd4189ea00013185a7b11b237500c76ff4c1bc6ac62009a2b68e9973c92955), block 12252609 |
| YAML | `https://miner.sportwarren.com/telegraph-v2.yaml` |
| YAML SHA-256 | `0xaac0cd44b02d77d01f00a34abebf5d51e79775d1699ebc4d4f57728bf65b1b49` |
| Intent | `EVENT_OUTCOME_RESOLUTION_GENERAL` only |
| Wallet / fee | `0x55A5705453Ee82c742274154136Fce8149597058` |
| Node state 2026-12-22 | `activation_status: active`; `EVENT_OUTCOME_RESOLUTION_GENERAL` approved 3/5 and routable; survey score 0.5523, rank 6/37, 4 requests served |

Registration funding used test USDC only: mint tx `0xab632cf1c8d6714c421e11086791846b689c6156ca9449be14ed2f65cd2d9a12`, approval tx `0xec5071b03e8195c4ad107e05bcdd26cd50a10a5b35cb067c0f64bd6673089697`.

The node validates new registrations before activation. Read the live state rather than relying on this document:

```bash
curl -sS https://devnode.telegraphprotocol.com/api/miners/6309
curl -sS https://devnode.telegraphprotocol.com/api/miners/6309/validation
```

## How Telegraph actually calls this miner

Telegraph is a **passthrough proxy**, not an envelope protocol.

- **Direct:** `POST /engine/v1/ask/{id}` with `{method, endpoint, payload}` — `payload` is forwarded verbatim to `base_url` + `endpoints[].external_path`.
- **Auto-routed:** `POST /engine/v1/ask` with `{query, context?}`. An LLM classifies the query into a canonical intent, picks a miner that declared it, and **builds a body**. `input_schema` is documentation for that router; the node does **not** enforce it.

So `/query` with `{intent, params, request_id}` is **our** contract. Keep it. The auto-router may still send a flatter body (`{query}`, `{team}`, …). After the intent fix, `/query` should accept that shape too, or sports asks will 400 even on the right intents.

Canonical intents are an on-chain closed set. Declaring one that is not canonical makes `registerMiner` / `updateMiner` **revert**. Live list:

```bash
curl -sS https://devnode.telegraphprotocol.com/engine/v1/intents
curl -sS https://devnode.telegraphprotocol.com/api/miners \
  | python3 -c "import json,sys; m=next(x for x in json.load(sys.stdin) if x.get('slug')=='fourcast-sports-intelligence'); print(m['id'], m['supported_intents'], m.get('scores'))"
```

`SPORTS_SCORE` and `GAME_RESULT` **are** canonical (Tier A — WASM exact match). Schema reference: [yaml-config.md](https://github.com/telegraphprotocol/telegraph-docs/blob/main/miners/yaml-config.md). The guide site is a JS SPA; read the GitHub docs repo.

`protocol` is only `bittensor` or `generic`. Root YAML, `endpoints[]`, `auth`, and `semantics.signal_mapping` are closed sets (`additionalProperties: false`). `input_schema` / `output_schema` are **top-level**, never inside `endpoints[]`. `signal_mapping` accepts only `confidence_field`, `label_field`, `reason_field` — and those must be **scalars**, not the whole `answer` object.

On-chain integers support `multiplier` (e.g. `source_path: risk_score, multiplier: 10000`). `on_chain.request` body is a **map** (`field: { source: strings.N }`), not a list of `{field, source}`.

## Update the registration (operator)

The v1.2 code and manifest are local until deployed. Do **not** run the
on-chain update merely because git contains the new file: the registration pins
`https://miner.sportwarren.com/telegraph-v2.yaml`, so the VPS must serve the
new bytes first. Sequence:

1. Deploy the miner with the normal VPS update flow above.
2. Verify the live process before touching the registration:

   ```bash
   curl -fsS https://miner.sportwarren.com/health
   curl -fsS 'https://miner.sportwarren.com/cascade-calibration?claim=Did%20Manchester%20City%20win%20the%202023%20FA%20Cup%20final%3F'
   curl -fsS https://miner.sportwarren.com/telegraph-v2.yaml | shasum -a 256
   ```

   The calibration route must exist and unresolved/resolved behavior must match
   `/event-outcome` for the same proposition. If the hosted YAML hash is still
   `aac0cd44…1b49`, the old file is live; stop.
3. Compute the hash from the live URL and call `updateMiner` for registration
   **6309** on the active Ethereum Sepolia diamond. Do **not** use a Register
   button (`registerMiner` duplicates the miner), do not reuse the legacy Base
   Sepolia diamond or registration 4878, and never paste the key into chat.
   Registration 6309 is owned by the operator wallet `0x55A5…7058`; only that
   wallet (or an `updateMinerFor` meta-transaction it signs) can update it.

   ```bash
   export DIAMOND="0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b"
   export RPC="<ethereum-sepolia-rpc>"
   export YAML_URL="https://miner.sportwarren.com/telegraph-v2.yaml"
   export YAML_HASH="0x$(curl -fsSL "$YAML_URL" | shasum -a 256 | awk '{print $1}')"
   export FEE_ADDRESS="0x55A5705453Ee82c742274154136Fce8149597058"
   export MIN_PRICE=10000   # 0.01 USDC (6 decimals)

   # Intent strings on the current Ethereum Sepolia diamond carry the _GENERAL
   # suffix: `isCanonicalIntent("EVENT_OUTCOME_RESOLUTION_GENERAL")` is true and
   # the bare name is false (verified 2026-12-22; registration 6309 itself
   # declares the suffixed string). The bare-name rule was correct on retired
   # diamonds only — passing it now reverts the whole update.
   cast send "$DIAMOND" \
     "updateMiner(uint256,string,bytes32,address,uint256,string[])" \
     6309 \
     "$YAML_URL" \
     "$YAML_HASH" \
     "$FEE_ADDRESS" \
     "$MIN_PRICE" \
     '["EVENT_OUTCOME_RESOLUTION_GENERAL"]' \
     --gas-limit 800000 \
     --rpc-url "$RPC" \
     --private-key "$MINER_PRIVATE_KEY"
   ```

4. After confirmation, read the live node rather than trusting this document.
   On the current diamond the update happens **in place** — the id stays 6309
   (`MinerUpdated(id, id, miner)`; the bare-name era note about re-minted ids
   applied to retired diamonds). Update `docs/HACKATHONS.md` with the
   transaction and pinned hash.

   ```bash
   curl -sS https://devnode.telegraphprotocol.com/api/miners/6309
   curl -sS https://devnode.telegraphprotocol.com/api/miners/6309/validation
   curl -sS https://devnode.telegraphprotocol.com/api/miners \
     | python3 -c "import json,sys; print([m for m in json.load(sys.stdin) if 'fourcast' in (m.get('slug') or '')])"
   ```

## TxLINE Setup

If you don't have a TxLINE API token yet:

```bash
# From the fourcast root:
node scripts/txline-generate-wallet.mjs
# Fund with devnet SOL, then:
node scripts/txline-subscribe-and-activate.mjs
```

The free tier (service levels 1 and 12 — both free, 60 s delay vs real-time)
covers NFL, MLS, the English Premier League, World Cup & Int Friendlies,
scores and StablePrice odds included (tier docs + measured 2026-09-28).
Finished games stay readable via `/scores/historical/{fixtureId}` (an
SSE-style `data:`-frame replay; `readScores` falls back to it when the
snapshot/sequence window has closed). Caution: `Competition` "Premier
League" is ambiguous — the Kazakh league shares the exact name and is NOT in
the bundle (403 "Bundle access denied"); match on country/competition id,
not the name. The Merkle proof endpoints are the one part that does not
serve the free tier yet: both documented `stat-validation` shapes answer 500
(see `docs/HACKATHONS.md`; exhibit: `scripts/proof-probe*.mjs`).

### Renewing the subscription (every 4 weeks — do not let it lapse)

When the subscription lapses, every TxLINE call starts failing and the miner
silently drops to ESPN-only (no `verified: true` answers anywhere). The miner
reports the deadline: `GET /health` → `txline_renewal.days_left` /
`due_soon` / `expired` (set from `TXLINE_SUBSCRIBED_UNTIL` in the env).

```bash
# On the machine holding the wallet (fourcast root, .env.local has
# TXLINE_SOLANA_SECRET_KEY for the funded wallet):
node scripts/txline-subscribe-and-activate.mjs            # subscribe tx + activate
# It writes fresh TXLINE_API_TOKEN / TXLINE_GUEST_JWT into .env.local.
# Push them to the miner (values stay off the command line):
scp .env.local nuncio-vultr:/tmp/renew.env && ssh nuncio-vultr '
  cd /home/linuxuser/fourcast &&
  python3 - <<PYEOF
import re
new = dict(l.strip().split("=",1) for l in open("/tmp/renew.env") if "=" in l)
lines = open(".env.agent").read().splitlines(True)
keys = ("TXLINE_API_TOKEN","TXLINE_GUEST_JWT","TXLINE_SUBSCRIBED_UNTIL")
out, seen = [], set()
for l in lines:
    k = l.split("=",1)[0]
    if k in keys and k in new:
        out.append(f"{k}={new[k]}\n"); seen.add(k)
    else: out.append(l)
for k in keys:
    if k not in seen and k in new: out.append(f"{k}={new[k]}\n")
open(".env.agent","w").writelines(out)
PYEOF
  rm /tmp/renew.env
  pm2 restart deploy/telegraph-miner.ecosystem.config.cjs --update-env'
```

Set `TXLINE_SUBSCRIBED_UNTIL=<subscription end date>` in `.env.agent` when
renewing so /health keeps counting down. Restart through the ecosystem file
as shown: a bare `pm2 restart telegraph-miner --update-env` reuses pm2's stored
env and never re-reads `.env.agent`. A renewal reminder is scheduled on
the VPS (`crontab -l` on `nuncio-vultr`). The current wallet and its subscription
tx are recorded in `docs/HACKATHONS.md`.

## Architecture

```
Telegraph Network (validators, apps, routing)
     │  passthrough: payload forwarded verbatim to /query
     │  (auto-router may send a flatter body than {intent, params})
     ▼
┌──────────────────────────────────────────┐
│  nuncio-vultr VPS                        │
│  nginx (443) → 127.0.0.1:8402           │
├──────────────────────────────────────────┤
│  telegraph-miner (PM2)                   │
│  ├── Express server, port 8402           │
│  ├── Intent: SPORTS_SCORE                │
│  ├── Intent: GAME_RESULT                 │
│  └── fallback: ESPN public scoreboards   │
├──────────────────────────────────────────┤
│  Also running on same host:              │
│  ├── fourcast-agent (PM2) — headless     │
│  └── delphi-agent (PM2) — headless       │
└───────────┬──────────────────────────────┘
            │
            ▼
┌─────────────────────────┐
│  TxLINE API             │
│  txline.txodds.com/api  │
│  ├── /fixtures/snapshot │
│  ├── /scores/snapshot   │
│  ├── /odds/snapshot     │
│  └── /scores/stat-valid │
└───────────┬─────────────┘
            │
            ▼
┌─────────────────────────┐
│  Solana (verification)  │
│  Merkle root on-chain   │
│  txoracle program       │
└─────────────────────────┘
```

## Hackathon Notes

- **Track 1 (Miner)** — this is our submission. Status and the on-chain mismatch: `docs/HACKATHONS.md`.
- **Judging**: 75% Normalized Performance (accuracy vs ground truth), 25% X engagement. Sports intents are Tier A WASM exact match; `WEB_SEARCH` / `FACT_CHECK` are Tier B LLM-judge. We are now on the sports intents + the market leg (contract registration **4878**).
- **Guardrail** (as recorded in-repo; confirm on the official page): need 3+ active miners in the same intent + 100 real requests from Track 3 apps. Joining the sports intents currently makes that 2 miners, not 3. Scoring 0 on a crowded wrong intent is worse than being correctly routed in a thin category.
- **Timeline**: Season I closed 2026-09-02. **Season II is live and scoring** — our miner `active`, last scored epoch 370 (2026-09-29); status tracked in `docs/HACKATHONS.md`
- Tag [@Telegraphprotoc](https://x.com/Telegraphprotoc) in all progress posts
