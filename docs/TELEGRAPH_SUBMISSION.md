# Telegraph Season II — Providers submission packet

**Track:** Miners / Providers
**Entry:** `fourcast-sports-intelligence`
**Product:** settlement reader for named Polymarket and Kalshi markets
**Network:** Base Sepolia (testnet)
**Live endpoint:** `https://miner.sportwarren.com`
**Registration:** contract registration **4878**, created by `updateMiner` in tx [`0xcd4a558e8cfa28bc1e25c210a63e17cdac53347ac0ee1f6ec1891da0e5251fdd`](https://sepolia.basescan.org/tx/0xcd4a558e8cfa28bc1e25c210a63e17cdac53347ac0ee1f6ec1891da0e5251fdd)
**Pinned manifest:** `0x13a53a8fcbceb04e83b29101d0b6b83d3177dc1d29453d5f9c71ce8a717db753` — the SHA-256 of the raw `telegraph-miner/telegraph.yaml` URL on `main`

## Short public summary

Fourcast's Telegraph miner answers the question a conditional contract actually needs answered: **has this named prediction market settled, and if so, which side did the venue record as final?**

It does not scrape a news headline, infer a winner, vote on UMA, or treat a sports score as a market resolution. It reads the venue's own market record and returns a contract-switchable status:

- `resolved` — release to the named winner;
- `open` — hold;
- `pending_resolution` — hold and poll later;
- `void` — follow the escrow's own split/cancellation terms;
- `answer: null` — no reliable market read happened.

Every response is Ed25519-signed. The signature proves this miner stood behind the response; it is deliberately separate from `verified`, which remains `false` for platform settlement reads because they are not Merkle proofs.

## Why this is different

Season II missions 13 and 14 need outcome resolution as an input to machine action. A sports feed can report a match, but it cannot safely release an escrow whose terms are a Polymarket or Kalshi market. This miner reads the settlement object named by the contract:

- direct Polymarket `condition_id`, `market_id`, `slug`, or `market_url`;
- direct Kalshi `ticker`, `event_ticker`, or `series_ticker`;
- venue resolution status and rules excerpt carried verbatim;
- multi-outcome markets resolved only when exactly one terminal price is `1` and the rest are `0`;
- ambiguous slugs refused instead of guessed;
- proposed/disputed UMA states held as `pending_resolution`.

## Reviewer path

### 1. Ask about a settled Polymarket market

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

### 2. Verify what the miner signed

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

### 3. Test the failure case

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
- still signed.

A missing market is a signed absence, not a guessed winner and not a server error.

### 4. Inspect service state

```bash
curl -sS https://miner.sportwarren.com/health
curl -sS https://miner.sportwarren.com/status
curl -sS https://miner.sportwarren.com/.well-known/fourcast-miner.json
curl -sS https://miner.sportwarren.com/openapi.json
```

## Contract release rule

```text
release only when:
  answer != null && answer.status == "resolved"

winner:
  answer.winner

hold when:
  answer.status == "open" || answer.status == "pending_resolution" || answer == null

void:
  follow the escrow's own split/cancellation terms
```

`verified` is not the release bit. For market settlement reads it is expected to be `false`; the release evidence is the venue URL plus the miner's signed response.

## Evidence

- Live endpoint: `https://miner.sportwarren.com/query`
- Health: `https://miner.sportwarren.com/health`
- Status: `https://miner.sportwarren.com/status`
- Signing key and verification instructions: `https://miner.sportwarren.com/.well-known/fourcast-miner.json`
- OpenAPI: `https://miner.sportwarren.com/openapi.json`
- Repo: `https://github.com/thisyearnofear/fourcast`
- Miner README: `telegraph-miner/README.md`
- Settlement classifier tests: `telegraph-miner/test/marketResolution.test.js`
- HTTP/signing/fallback tests: `telegraph-miner/test/season2.test.js`
- Registration tx: [`0xcd4a558e…1fdd`](https://sepolia.basescan.org/tx/0xcd4a558e8cfa28bc1e25c210a63e17cdac53347ac0ee1f6ec1891da0e5251fdd)
- Manifest URL: `https://raw.githubusercontent.com/thisyearnofear/fourcast/main/telegraph-miner/telegraph.yaml`

## Costs and limitations

- The miner itself is free to query directly for review.
- Telegraph network usage is on **Base Sepolia testnet**; no production payment claim is made.
- Polymarket and Kalshi settlement reads are venue evidence, not independently anchored Merkle proofs, so `verified` remains `false`.
- Kalshi has no public text search in this integration; unnamed Kalshi questions return `kalshi_needs_ticker` rather than guessing.
- TxLINE sports answers can carry `verified: true` only when TxLINE publishes a real Merkle proof. The current free tier does not publish those proofs through the documented proof endpoint, so sports fallback answers are normally signed but unverified.
- As of 2026-12-01 00:49 UTC the miner is live and directly queryable, but the slug is still absent from the Telegraph node catalogue (2,231 rows). Contract registration 4878 is on-chain and the manifest hash matches the served YAML; one fresh registration update is the documented reindex nudge and requires the registering wallet holder's signature.

## 60-second demo script

1. **Ask** — run the settled-market curl above. Point at `resolved`, `winner`, the market URL, UMA status, and rules excerpt.
2. **Verify** — run `npm run verify -- --condition …`. Point at `PASS attestation` and `PASS consistency`.
3. **Fail safely** — run the zero condition-id curl. Point at signed `answer:null`, `metadata.error:"absent"`.
4. **Close** — “This is not a score feed and not an UMA proposer. It is a settlement reader: a contract can branch on the status without trusting a scraped narrative.”

## Public-update drafts

These are drafts only; they count for the hackathon's organic-growth criterion only if actually posted on separate dates with the required disclosure.

### Draft 1 — product

> Building Fourcast's settlement reader for Telegraph Season II (prize competition disclosure): given a named Polymarket or Kalshi market, it returns `open`, `pending_resolution`, `resolved`, or `void` — never a guessed winner. A conditional escrow needs the venue's settlement record, not a sports score. Live test endpoint and replayable curl: <link>

### Draft 2 — verification

> Technical update for Telegraph Season II (prize competition disclosure): every Fourcast miner answer is Ed25519-signed, and the verifier now checks that the displayed settle fields are exactly the signed fields. Platform settlement evidence stays `verified:false` — a signature proves who said it, not that the venue record is a Merkle proof.

### Draft 3 — failure behavior

> Telegraph Season II update (prize competition disclosure): the safest answer is often a signed absence. If a named market is missing or ambiguous, Fourcast returns `answer:null` plus a structured error instead of picking a winner. Conditional settlement should fail closed.

## Submission readiness checklist

- [x] Live public endpoint answers a settled Polymarket market.
- [x] Signed absence path tested live.
- [x] Attestation verifies against the published key.
- [x] Signed-field consistency verifier passes live.
- [x] Unit tests pass locally (`91/91` on 2026-11-30).
- [x] Registration update transaction exists on Base Sepolia.
- [x] Manifest hash matches the raw YAML on `main`.
- [ ] Catalogue entry visible to Telegraph mission apps.
- [ ] One independent Season II app buy/request documented.
- [ ] Required public technical updates posted on separate dates.
- [ ] Final 2–5 minute video recorded and linked.
- [ ] Final submission form completed.
