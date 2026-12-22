# Telegraph Season II — Providers submission packet

**Status:** submitted 2026-12-06 at https://fourcastapp.vercel.app via the
Anjoman form — single entry: Track 1 miner `fourcast-sports-intelligence`
(registration `6309`) + Track 3 app `telegraph-conditional-escrow-agent`.
Judging runs through Dec 8; provisional results from Dec 9 with a 72 h appeal.

**Track:** Miners / Providers
**Entry:** `fourcast-sports-intelligence`
**Product:** settlement reader for named Polymarket and Kalshi markets
**Network:** Ethereum Sepolia testnet, chain id `11155111`
**Live miner:** `https://miner.sportwarren.com`
**Canonical intent endpoint:** `GET /event-outcome?event=…`
**Season II diamond:** `0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b`
**Registration:** contract registration **6309**, mined in [`0x06bd4189ea00013185a7b11b237500c76ff4c1bc6ac62009a2b68e9973c92955`](https://sepolia.etherscan.io/tx/0x06bd4189ea00013185a7b11b237500c76ff4c1bc6ac62009a2b68e9973c92955)
**Pinned manifest:** `https://miner.sportwarren.com/telegraph-v2.yaml`
**Manifest SHA-256:** `0xaac0cd44b02d77d01f00a34abebf5d51e79775d1699ebc4d4f57728bf65b1b49`
**Declared intent:** `EVENT_OUTCOME_RESOLUTION_GENERAL` only
**Validation:** approved on first attempt, `3/5` graded questions passed, decided `2026-12-01T22:49:27Z`; miner is active and routable
**Paid network evidence:** escrow-funded Engine request completed at `2026-12-01T23:02:37Z`; receipt `0x20e49a5a0ff2fbaeeca638dcd7f544615c931f103a8cf1f21ff230ea20ad306d`

## Short public summary

Fourcast's Telegraph miner answers the question a conditional contract actually needs answered: **has this named prediction market settled, and if so, which side did the venue record as final?**

It does not scrape a narrative headline, infer a winner, vote on UMA, or treat a sports score as a market resolution. It reads the venue's own market record and returns a contract-switchable status:

- `resolved` — release to the named winner;
- `open` — hold;
- `pending_resolution` — hold and poll later;
- `void` — follow the escrow's own split/cancellation terms;
- unresolved/no answer — no reliable market read happened.

The miner fails closed. Ambiguous slugs, mismatched dates, mismatched numeric thresholds, unsupported markets, and missing venue evidence return `unresolved` or a signed absence rather than a substituted market.

## Why this is different

Season II missions 13 and 14 need outcome resolution as an input to machine action. A sports feed can report a match, but it cannot safely release an escrow whose terms are a Polymarket or Kalshi market. This miner reads the settlement object named by the contract:

- direct Polymarket `condition_id`, `market_id`, `slug`, or `market_url` through the legacy `/query` envelope;
- direct Kalshi `ticker`, `event_ticker`, or `series_ticker` through the legacy `/query` envelope;
- canonical Season II natural-language event resolution through `GET /event-outcome`;
- venue resolution status and rules excerpt carried verbatim where available;
- multi-outcome markets resolved only when exactly one terminal price is `1` and the rest are `0`;
- ambiguous slugs refused instead of guessed;
- proposed/disputed UMA states held as `pending_resolution`;
- strict date, month, year and numeric-threshold matching, so a nearby market in the same family is not substituted.

## Reviewer path

### 1. Canonical Season II endpoint — settled Polymarket market

```bash
curl -sS 'https://miner.sportwarren.com/event-outcome?event=Was%20Ethereum%20above%202%2C275%20on%20April%2021%2C%202026%20at%203PM%20ET%3F'
```

Expected shape:

```json
{
  "event": "Was Ethereum above 2,275 on April 21, 2026 at 3PM ET?",
  "outcome": "yes",
  "resolved": true,
  "resolved_yes": true,
  "winner": "Yes",
  "settlement_status": "resolved",
  "sources": ["https://polymarket.com/event/ethereum-above-on-april-21-2026-3pm-et"],
  "verified": false
}
```

The exact text is intentionally natural language. The miner condenses search terms for the venue search API, then applies strict exact-token/date/threshold checks before accepting a candidate.

### 2. Canonical endpoint — unresolved/unsupported event fails closed

```bash
curl -sS 'https://miner.sportwarren.com/event-outcome?event=Will%20the%20moon%20turn%20into%20cheese%20in%202028%3F'
```

Expected shape: HTTP 200 with `outcome:"unresolved"`, `resolved:false`, no `resolved_yes`, empty or absent sources, and a fail-closed summary. This is deliberate: the absence of evidence is not evidence for `no`.

### 3. Direct named market through the signed legacy envelope

```bash
curl -sS -X POST https://miner.sportwarren.com/query \
  -H "Content-Type: application/json" \
  -d '{"intent":"EVENT_OUTCOME_RESOLUTION","params":{"condition_id":"0x9634720e2a79a983d1770a529475a712b440021fe3aa61fc3c4491e69ef0f120"}}'
```

Expected shape:

- `label: "resolved"`
- `winner: "Yes"`
- `answer.status: "resolved"`
- `answer.market.platform: "polymarket"`
- `answer.market.condition_id` matches the request
- `answer.market.uma_resolution_status: "resolved"`
- `answer.market.url` points at the venue record
- `answer.market.rules_excerpt` carries the venue's rules excerpt
- `answer.verified: false`
- `metadata.attestation.algorithm: "ed25519"`

### 4. Verify what the signed legacy envelope says

```bash
git clone https://github.com/thisyearnofear/fourcast.git
cd fourcast/telegraph-miner
npm ci
npm run verify -- --condition 0x9634720e2a79a983d1770a529475a712b440021fe3aa61fc3c4491e69ef0f120
```

Expected result:

- `PASS attestation` — signature verifies under the key published at `/.well-known/fourcast-miner.json`;
- `PASS consistency` — displayed settle fields are the signed fields;
- `-- proof` — not applicable for a Polymarket settlement read, because no Merkle proof exists.

That last line is intentional. The verifier does not convert platform evidence into a false proof claim.

### 5. Test the signed absence case

```bash
curl -sS -X POST https://miner.sportwarren.com/query \
  -H "Content-Type: application/json" \
  -d '{"intent":"EVENT_OUTCOME_RESOLUTION","params":{"condition_id":"0x0000000000000000000000000000000000000000000000000000000000000000"}}'
```

Expected shape:

- HTTP 200;
- `label: "no_result"`;
- `answer: null`;
- `metadata.error: "absent"`;
- still signed through the legacy envelope.

A missing market is a signed absence, not a guessed winner and not a server error.

### 6. Inspect service state

```bash
curl -sS https://miner.sportwarren.com/health
curl -sS https://miner.sportwarren.com/status
curl -sS https://miner.sportwarren.com/.well-known/fourcast-miner.json
curl -sS https://miner.sportwarren.com/openapi.json
curl -sS https://miner.sportwarren.com/telegraph-v2.yaml
```

## Contract release rule

```text
release only when:
  outcome is yes/no
  and resolved == true
  and settlement_status == "resolved"

winner:
  winner / resolved_yes

hold when:
  outcome == "unresolved"
  or settlement_status is open/pending_resolution/absent/lookup_error

void:
  follow the escrow's own split/cancellation terms
```

`verified` is not the release bit. For platform settlement reads it is expected to be `false`; the release evidence is the venue URL plus the miner's response. A venue API read is evidence, not an independently anchored Merkle proof.

## On-chain Season II evidence

All transactions are Ethereum Sepolia testnet transactions from `0x55A5705453Ee82c742274154136Fce8149597058`:

1. test-USDC mint: [`0xab632cf1c8d6714c421e11086791846b689c6156ca9449be14ed2f65cd2d9a12`](https://sepolia.etherscan.io/tx/0xab632cf1c8d6714c421e11086791846b689c6156ca9449be14ed2f65cd2d9a12)
2. diamond bond approval: [`0xec5071b03e8195c4ad107e05bcdd26cd50a10a5b35cb067c0f64bd6673089697`](https://sepolia.etherscan.io/tx/0xec5071b03e8195c4ad107e05bcdd26cd50a10a5b35cb067c0f64bd6673089697)
3. miner registration: [`0x06bd4189ea00013185a7b11b237500c76ff4c1bc6ac62009a2b68e9973c92955`](https://sepolia.etherscan.io/tx/0x06bd4189ea00013185a7b11b237500c76ff4c1bc6ac62009a2b68e9973c92955), block `12252609`, status success, emitting `MinerRegistered` for registration id **6309**
4. escrow funding deposit: [`0x03ecb38dd35b2fe7a20f03e67891c1a79d3b6c00a8bfc46fcf7b3d6dee73de16`](https://sepolia.etherscan.io/tx/0x03ecb38dd35b2fe7a20f03e67891c1a79d3b6c00a8bfc46fcf7b3d6dee73de16), depositing `100000` uUSDC (0.10 test USDC) into the Season II escrow ledger

The earlier Base Sepolia registration 4878 was real but is now legacy: Telegraph's live Season II node watches the Ethereum Sepolia diamond, not the retired Base Sepolia deployment.

## Machine-to-machine Telegraph consumption evidence

A paid Engine request was completed through the live network at `2026-12-01T23:02:37Z` using escrow payment. This was not a direct free curl: it was sent to the Telegraph Engine, routed to the live miner, and returned an `X-PAYMENT-RESPONSE` receipt.

- Engine path: `POST https://devnode.telegraphprotocol.com/engine/v1/ask/1`
- Engine miner id: `1` (the direct-ask id in the live intent miner list)
- Contract registration id in the payment receipt: `6309`
- Request: `GET /event-outcome` with `event = "Did Real Madrid win the 2024 UEFA Champions League final?"`
- Result: HTTP `200`, `outcome: yes`, `resolved: true`, `winner: Real Madrid`
- Cost: `0.01` test USDC
- Duration: `1408 ms`
- Signal hash: `0xd8e3dc188bb6500a8a826d9c16206b622ca25b672dbdf7a28c207e90da3a1ff6`
- Receipt hash: `0x20e49a5a0ff2fbaeeca638dcd7f544615c931f103a8cf1f21ff230ea20ad306d`
- Receipt fields: rail `escrow`, payer `0x55a5705453ee82c742274154136fce8149597058`, miner `6309`, intent `EVENT_OUTCOME_RESOLUTION_GENERAL`, amount `10000` uUSDC, epoch `97`, settlement `epoch`
- Ledger immediately after the request: deposited `100000`, available `90000`, unbilled/charged-this-block `10000` uUSDC
- Redacted machine-readable evidence artifact: `docs/evidence/telegraph-machine-request-2026-12-01.json`

### Autonomous conditional-escrow integration evidence

A second paid request at `2026-12-01T23:14:51Z` was made by the executable conditional-escrow decision agent in `scripts/telegraph-conditional-escrow-agent.mjs`, using its own hot Ethereum Sepolia agent wallet rather than an interactive wallet signature. This is the stronger machine-to-machine evidence path for Mission 14-style conditional settlement:

- agent wallet: `0x8a1b6F62769318c4303a10B195C6f7073DEe4d2e`
- agent escrow funding tx: [`0x18d7979ec0e516e70e31856f353d8b127638d9aad4c6a31c80c5029a175dcc7e`](https://sepolia.etherscan.io/tx/0x18d7979ec0e516e70e31856f353d8b127638d9aad4c6a31c80c5029a175dcc7e), `depositUSDCFor(agent, 200000)` = 0.20 test USDC
- request: `GET /event-outcome` with `event = "Did Manchester City win the 2023 UEFA Champions League final?"`
- result: HTTP `200`, `outcome: yes`, `resolved: true`, `winner: Manchester City`
- decision: `release_to_beneficiary` because the affirmative release condition resolved true
- cost: `0.01` test USDC; duration `1534 ms`
- signal hash: `0xdb74b878afc352b1eddcbefe1ee02c549799e8f5f746c585843237cb42882a2c`
- receipt hash: `0xcdbd9ae5812a76d36f00a4d936a3c0e91061f2dfd90b510f5a4a8bb847037865`
- receipt fields: rail `escrow`, payer `0x8a1b6f62769318c4303a10b195c6f7073dee4d2e`, miner `6309`, intent `EVENT_OUTCOME_RESOLUTION_GENERAL`, amount `10000` uUSDC, epoch `97`
- machine-readable evidence artifact: `docs/evidence/telegraph-conditional-escrow-agent-2026-12-01.json`

This is an executable integration and an autonomous purchase, but it is **not** independent third-party adoption: the same team controls the consumer and provider. It demonstrates the Mission 14 decision boundary only; no production escrow funds are released.

Reviewer reproduction shape:

```bash
node scripts/telegraph-conditional-escrow-agent.mjs \
  --key-file <local-testnet-key-file> \
  --event 'Did Manchester City win the 2023 UEFA Champions League final?' \
  --beneficiary <beneficiary-address> \
  --refund-to <refund-address> \
  --out /tmp/conditional-escrow-evidence.json
```

The key file is operator-local testnet signing material and is intentionally not committed. The agent first accepts the Engine's HTTP 402 escrow challenge, signs the exact authorization locally, retries with `X-PAYMENT`, then emits `hold`, `release_to_beneficiary`, or `refund` only from the paid outcome. It never fabricates a release for `unresolved` outcomes.

Epoch `97` had not yet been anchored when first queried, so `GET /v1/blocks/97/deliveries/<receipt_hash>` initially returned `no block recorded for this epoch`. That endpoint should be checked later for final ledger inclusion; the receipt above is the immediate signed payment evidence.

### Receipted consumption batch — positive, negative and non-event resolutions (2026-12-22)

Four further paid consumptions through the Engine escrow path, all miner `6309`, intent `EVENT_OUTCOME_RESOLUTION_GENERAL`, `0.01` test USDC each, executed by the autonomous conditional-escrow agent wallet:

| event | outcome | winner | signal hash (prefix) | artifact |
| --- | --- | --- | --- | --- |
| Did Spain win the UEFA Euro 2024 final? | yes | Spain | `0xb2f0832f85` | `docs/evidence/telegraph-consumption-euro2024-2026-12-22.json` |
| Did Novak Djokovic win the Wimbledon 2024 men's singles final? | **no** | Carlos Alcaraz (actual winner named) | `0x715fdc1506` | `docs/evidence/telegraph-consumption-wimbledon-neg-2026-12-22.json` |
| Did Argentina win the 2024 Copa América final? | yes | Argentina | `0x6492e6ded2` | `docs/evidence/telegraph-consumption-copa2024-2026-12-22.json` |
| Did the 2024 FIFA World Cup final take place? | **unresolved** (no such event — correct fail-closed) | — | `0xd5686ba43c` | `docs/evidence/telegraph-consumption-nonevent-2026-12-22.json` |

The batch demonstrates the resolution envelope end-to-end: affirmative resolution with verified evidence, negative resolution naming the actual winner rather than bare denial, and refusal to fabricate an outcome for an event that never happened.

## Evaluator adapter (Season II Part 2)

The trained `EVENT_OUTCOME_RESOLUTION` evaluator adapter — registration 1971,
keccak `0x7bbd6f86…cbe01` — is documented with full training/validation evidence in
[docs/TELEGRAPH_ADAPTER.md](TELEGRAPH_ADAPTER.md).

## Validation and catalogue status

As of `2026-12-01T22:49:27Z`, node validation is complete:

- `activation_status: active`
- `EVENT_OUTCOME_RESOLUTION_GENERAL` state `approved`
- `answered: 5`, `graded: 5`, `passed: 3`
- validator reason: `passed 3 of 5 graded questions; needed 3`
- `routable: true`

The slug `fourcast-sports-intelligence` is visible in the node miner catalogue and in the live `EVENT_OUTCOME_RESOLUTION_GENERAL` miner list. The direct-ask id is `1`; the on-chain registration id is `6309`.

## Costs and limitations

- The miner itself is free to query directly for review.
- Telegraph network usage is on **Ethereum Sepolia testnet**; no production payment claim is made.
- Polymarket and Kalshi settlement reads are venue evidence, not independently anchored Merkle proofs, so `verified` remains `false`.
- Kalshi has no public text search in this integration; unnamed Kalshi questions return `kalshi_needs_ticker` rather than guessing.
- TxLINE sports answers can carry `verified: true` only when TxLINE publishes a real Merkle proof. The current free tier does not publish those proofs through the documented proof endpoint, so sports fallback answers are normally signed but unverified.
- The canonical `/event-outcome` endpoint first reports prediction-market settlement evidence. If no market exists, it can answer only explicit winner/loser public events from source-linked Wikipedia evidence; ambiguous or missing evidence remains `unresolved`. It does not claim to resolve all real-world events.
- Validation passed on the first attempt (`3/5`, exactly the required threshold), but two of five validator questions were still not passes. Recall should be improved before mainnet-style use.

## 60-second demo script

1. **Ask** — run the canonical Ethereum-settlement curl. Point at `outcome`, `resolved_yes`, `winner`, the Polymarket source URL, and `verified:false`.
2. **Fail safely** — run the unsupported-event curl. Point at `unresolved` and the absence of `resolved_yes`.
3. **Verify** — run the legacy signed-envelope verifier. Point at `PASS attestation` and `PASS consistency`.
4. **Close** — “This is not a score feed and not an UMA proposer. It is a settlement reader: a contract can branch on the status without trusting a scraped narrative, and missing evidence fails closed.”


## Final submission-form copy

Use this as the concise form answer set; keep the honest caveats rather than deleting them.

### Project details

- **Track:** Miners / Providers
- **Project:** `fourcast-sports-intelligence`
- **Intent:** `EVENT_OUTCOME_RESOLUTION_GENERAL`
- **Working/reviewer link:** `https://miner.sportwarren.com`
- **Canonical endpoint:** `https://miner.sportwarren.com/event-outcome?event=Was%20Ethereum%20above%202%2C275%20on%20April%2021%2C%202026%20at%203PM%20ET%3F`
- **Repository:** `https://github.com/thisyearnofear/fourcast`
- **GitHub username that starred the bounties repository:** `sneldao` (star applied through the authenticated GitHub account on 2026-12-01)
- **Network:** Ethereum Sepolia testnet, chain id `11155111`; no production payment claim
- **Registration:** contract registration `6309`, tx `0x06bd4189ea00013185a7b11b237500c76ff4c1bc6ac62009a2b68e9973c92955`

### Short public summary

Fourcast's Telegraph miner is a settlement/outcome reader for machine contracts. For named Polymarket and Kalshi markets it reads the venue's own terminal state and returns a contract-switchable status: `resolved`, `open`, `pending_resolution`, `void`, or absent. When no market exists, a narrow public-record fallback can resolve only explicit winner/loser public events from source-linked evidence. Missing or ambiguous evidence remains `unresolved`; it never becomes a fabricated `no`. The service is live for reviewers on Ethereum Sepolia as registration 6309 and exposes exact curls, signed-response verification, and strict failure cases in the public repository.

### How to run it

1. Open `https://github.com/thisyearnofear/fourcast/tree/main/telegraph-miner`.
2. Run the canonical curl in `docs/TELEGRAPH_SUBMISSION.md`; no key or payment is needed for direct review.
3. Run the signed-envelope verifier:

   ```bash
   git clone https://github.com/thisyearnofear/fourcast.git
   cd fourcast/telegraph-miner
   npm ci
   npm run verify -- --condition 0x9634720e2a79a983d1770a529475a712b440021fe3aa61fc3c4491e69ef0f120
   ```

4. Expected result: `PASS attestation`, `PASS consistency`, and proof marked not applicable for a Polymarket settlement read.
5. Costs/limits: direct review is free; Telegraph traffic is Ethereum Sepolia testnet. Platform settlement reads are evidence, not Merkle proofs, so `verified:false` is intentional. Kalshi free text requires a ticker because the venue has no public text search. Validation has passed, one operator-signed paid Engine request is documented, and one autonomous conditional-escrow integration request is documented. Independent third-party app consumption is still not claimed.

### Demo video

- YouTube (unlisted, 2m54, 1920×1080): `https://youtu.be/PcVv2br6hxE`
- MP4 (repo, 2m54, 1920×1080): `https://raw.githubusercontent.com/thisyearnofear/fourcast/main/videos/telegraph-miner-demo/telegraph-miner-demo.mp4`
- Project source: `https://github.com/thisyearnofear/fourcast/tree/main/videos/telegraph-miner-demo`

The video was refreshed on 2026-12-04: ElevenLabs v4 narration (voice `Yu`), a gentle ElevenLabs
music bed, and the scene timeline re-timed to the new narration (174 s). It accurately presents
validation as approved `3/5`, the miner as active/routable/catalogue-visible, and the paid Engine
receipt as completed.

### Evidence links

- Registration tx: `https://sepolia.etherscan.io/tx/0x06bd4189ea00013185a7b11b237500c76ff4c1bc6ac62009a2b68e9973c92955`
- Manifest: `https://miner.sportwarren.com/telegraph-v2.yaml`
- Miner state: `https://devnode.telegraphprotocol.com/api/miners/6309`
- Validation state: `https://devnode.telegraphprotocol.com/api/miners/6309/validation`
- Canonical market read: the curl above
- Public-record read: `https://miner.sportwarren.com/event-outcome?event=Did%20Carlos%20Alcaraz%20win%20the%202024%20Wimbledon%20men%20singles%20title%3F`
- Fail-closed read: `https://miner.sportwarren.com/event-outcome?event=Will%20the%20moon%20turn%20into%20cheese%20in%202028%3F`
- Submission packet: `https://github.com/thisyearnofear/fourcast/blob/main/docs/TELEGRAPH_SUBMISSION.md`
- Miner README/tutorial: `https://github.com/thisyearnofear/fourcast/blob/main/telegraph-miner/README.md`

### Public technical-update evidence available at submission time

These are public, dated, technical artifacts rather than engagement claims:

- 2026-11-13 — settlement-reader implementation: `https://github.com/thisyearnofear/fourcast/commit/6b51083`
- 2026-11-28 — closed Polymarket market lookup fix: `https://github.com/thisyearnofear/fourcast/commit/71d3546`
- 2026-12-01 — final registration and submission packet: `https://github.com/thisyearnofear/fourcast/commit/3c8dece`
- 2026-12-01 — broad public-event evidence fallback: `https://github.com/thisyearnofear/fourcast/commit/5d2c350`
- 2026-12-01 — strict wrong-market substitution fix: `https://github.com/thisyearnofear/fourcast/commit/9d16730`
- 2026-12-01 — public final outcome coverage: `https://github.com/thisyearnofear/fourcast/commit/352a875`
- 2026-12-01 — validation/payment progress update: <https://github.com/telegraphprotocol/bounties/issues/202#issuecomment-7328768026>
- 2026-12-01 — autonomous conditional-escrow integration update: <https://github.com/telegraphprotocol/bounties/issues/202#issuecomment-7329176908>
- 2026-12-01 — autonomous conditional-escrow evidence implementation: `https://github.com/thisyearnofear/fourcast/commit/8496b50`

Do **not** claim the full organic-growth rubric unless the user separately supplies external posts/tutorials or independent developer evidence. The honest position is that the tutorial, public endpoint, and dated technical artifacts exist; independent consumption and broad distribution remain unproven.

### Live endpoint spot-check — 2026-12-01 22:23 UTC

The deployed canonical endpoint, not just local tests, returned:

- Alcaraz 2024 Wimbledon men's singles → `outcome: yes`, `resolved: true`, Wikipedia source URL, `verified:false`.
- Kamala Harris 2024 presidential election → `outcome: no` from the matching Polymarket record, demonstrating that market evidence takes precedence.
- Moon/cheese 2028 → `outcome: unresolved`, `resolved:false`, empty sources, `settlement_status: absent`.

### Honest gaps to disclose if still true at submission time

- Node validation passed (`3/5`) and the miner is active/routable; the two non-passing validator answers still indicate recall limitations.
- One paid machine-to-machine Engine request is documented, but no independent Season II mission app consumption is claimed. An executable conditional-escrow integration has now autonomously purchased the outcome, but it is team-controlled and therefore not independent adoption.
- Direct endpoint access is public and free for review; no production usage or revenue is claimed.
- The final official submission form was not yet released when this packet was updated; the organizer-announced development deadline extension is to 2026-12-03 23:59 UTC.

### Showcase permission draft

Proposed default, subject to user confirmation in the form: Telegraph may share the repository, documentation, public endpoint examples, submission text, and demo video publicly; buyer introductions are welcome. No private keys, credentials, or sensitive operational details are included.

## Submission readiness checklist

- [x] Live public endpoint answers a settled Polymarket market.
- [x] Canonical V2 endpoint exposes `event`, `outcome`, `resolved`, `resolved_yes`, `winner`, `resolved_at`, `sources`, and `summary`.
- [x] Strict candidate matching prevents wrong date/threshold substitution.
- [x] Signed absence path tested live through the legacy envelope.
- [x] Attestation verifies against the published key.
- [x] Signed-field consistency verifier passes live.
- [x] Miner tests pass locally (`103/103` on 2026-12-01); the conditional-escrow agent unit tests pass (`4/4`).
- [x] Season II registration transaction exists on Ethereum Sepolia.
- [x] Manifest hash matches the served V2 YAML byte-for-byte.
- [x] Catalogue entry visible to Telegraph mission apps.
- [x] Node validation state inspected: approved `3/5`, active and routable.
- [x] One operator-signed machine-to-machine Telegraph purchase/request documented.
- [x] One autonomous conditional-escrow integration purchase documented.
- [ ] One independent Season II app buy/request documented.
- [ ] Required public technical updates posted on separate dates.
- [x] Final 2–5 minute video rendered and committed: `videos/telegraph-miner-demo/telegraph-miner-demo.mp4` (2m34s), refreshed with validation and paid-receipt evidence.
- [ ] Final submission form completed; the official form was not yet released when this packet was updated.
