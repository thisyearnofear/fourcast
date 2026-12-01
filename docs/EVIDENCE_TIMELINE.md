# Canonical decision evidence timeline

Status: **smallest useful version implemented 2026-12-01**. The canonical object
is emitted by the existing TxLINE verification route; there is not yet a
dedicated public UI beyond the existing Proof Theatre surfaces.

The timeline is the product's unit of accountability. It answers, for one
fixture decision: what evidence was available, what the policy decided, whether
the receipt was committed before resolution, whether execution happened, what
outcome proof arrived, whether settlement is linked, and how the decision was
reconciled.

## Canonical object

Schema: `decision-evidence-timeline/v1`

Endpoint:

```bash
curl 'http://localhost:3000/api/txline/verify?fixtureId=18175981' | jq '.evidenceTimeline'
```

Optional settlement linkage:

```bash
curl 'http://localhost:3000/api/txline/verify?fixtureId=18175981&settlementTx=<signature>' \
  | jq '.evidenceTimeline.stages[] | select(.id=="settlement")'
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
9. `settlement` — linked settlement transaction; currently **partial** when
   linked because escrow effects are not yet independently re-verified here
10. `reconciliation` — decision-vs-outcome, policy adherence, calibration error

## State semantics

- `complete` — the stage is present and verified as far as this object can verify it
- `partial` — evidence exists, but one strengthening check is absent or inconclusive
- `pending` — the stage is expected later and is not yet available
- `missing` — no evidence is linked; appears in `gaps`
- `failed` — evidence was supplied and failed verification; appears in `gaps`
- `not_applicable` — the stage honestly does not apply, such as a dry run or a
  policy PASS where no fill should exist

The important rule is that absence stays visible. A missing commitment or
settlement is a gap, not something the UI may silently omit.

## Current limits

- The object currently covers TxLINE fixture decisions, not every venue run.
- `settlement` only links a transaction; it does not yet parse and verify the
  escrow balance/payout effect. That is the next hardening step.
- x402 payment settlement and Walrus memory writes are not yet first-class
  stages. They should be added as optional stage evidence once their run-level
  identifiers are linked to the same receipt.
- The object is a normalization layer over existing receipt/proof verification;
  it is not a second decision engine and does not mutate state.
