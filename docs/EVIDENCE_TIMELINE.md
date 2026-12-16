# Canonical decision evidence timeline

Status: **v1 implemented with independent Solana escrow settlement-effect verification and optional x402 / Walrus memory stage linkage**. The canonical object is emitted by the TxLINE verification route.

The timeline is the product's unit of accountability. It answers, for one
fixture decision: what evidence was available, what the policy decided, whether
the receipt was committed before resolution, whether execution happened, what
outcome proof arrived, whether settlement actually released escrowed funds, and
how the decision was reconciled.

## Canonical object

Schema: `decision-evidence-timeline/v1`

Endpoint:

```bash
curl 'http://localhost:3000/api/txline/verify?fixtureId=18175981' | jq '.evidenceTimeline'
```

Independent settlement-effect verification (Solana devnet `match-escrow` + `txoracle` CPI):

```bash
curl 'http://localhost:3000/api/txline/verify?fixtureId=18175981&settlementTx=4UE3YM9xQHVRSxfGecAfs82h56k4hH6LevHCM5KMygJ2Vd4apzACSByPJfyUt6LaqtUgUZR7L96wntrGwSJYTPzX' \
  | jq '.evidenceTimeline.stages[] | select(.id=="settlement")'
```

Optional x402 payment & Walrus memory stage linkage (also auto-resolved from Turso `x402_payments` / `memory_writes` when linked by receipt id):

```bash
curl 'http://localhost:3000/api/txline/verify?fixtureId=18175981&x402Tx=<sui-digest>&memoryBlobId=<walrus-blob-id>' \
  | jq '.evidenceTimeline.stages[-2:]'
```

Shape:

```json
{
  "schemaVersion": "decision-evidence-timeline/v1",
  "subject": {
    "type": "fixture-decision",
    "fixtureId": "18175981",
    "receiptId": "...",
    "variant": "allocate"
  },
  "status": "reconciled",
  "generatedAt": "2026-12-01T00:00:00.000Z",
  "stages": [],
  "gaps": []
}
```

## Stage order

1. `evidence` — pre-outcome source snapshot bound to the receipt
2. `simulation` — deterministic seeded forecast/sizing simulation
3. `policy-decision` — verdict, allocation, and mandate risk checks
4. `receipt` — canonical receipt hash and integrity verification
5. `commitment` — Solana Memo or NEAR anchor matching the receipt hash
6. `execution` — attempted/completed/failed execution, or honest non-execution
7. `outcome-proof` — independent outcome proof and score/winner extraction
8. `oracle-verification` — on-chain root/proof verification when available
9. `settlement` — linked Solana settlement transaction independently inspected
   via `services/txline/settlementVerify.js`: verifies `meta.err === null`,
   `match-escrow` invocation (`SettlePolicyV4` / `SettlePolicy`, rejecting
   `CreatePolicy`-only txs), optional `txoracle` CPI, and net lamport release
   from the escrow account to the recipient (`complete` when proven on-chain,
   `failed` on mismatch/tx error, `partial` when RPC is unreachable)
10. `reconciliation` — decision-vs-outcome, policy adherence, calibration error

Optional appended stages (present only when linked via query param or DB ledger):
- `x402-payment` — Sui x402 payment record (`delivered` → `complete`, `failed` → `failed`, otherwise `partial`)
- `memory-write` — Walrus Memory write ledger record (`blob_id` / `memory_id` → `complete`, error → `failed`, otherwise `partial`)

## State semantics

- `complete` — the stage is present and verified as far as this object can verify it
- `partial` — evidence exists, but one strengthening check is absent or inconclusive (for example, Solana RPC unavailable during settlement inspection)
- `pending` — the stage is expected later and is not yet available
- `missing` — no evidence is linked; appears in `gaps`
- `failed` — evidence was supplied and failed verification; appears in `gaps`
- `not_applicable` — the stage honestly does not apply, such as a dry run or a
  policy PASS where no fill should exist

The important rule is that absence stays visible. A missing commitment or
settlement is a gap, not something the UI may silently omit.

## Current limits

- The object currently covers TxLINE fixture decisions, not every venue run.
- Settlement verification proves on-chain `match-escrow` payout mechanics and
  CPI oracle invocation on Solana devnet; binding a specific fixture id inside
  the PDA seeds from instruction calldata is a future hardening step.
- The object is a normalization layer over existing receipt/proof verification;
  it is not a second decision engine and does not mutate state.
