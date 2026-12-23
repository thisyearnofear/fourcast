# Cascade assurance layer — receipted walkthrough

**Date:** 2026-12-23 · **Network:** Telegraph testnet · **Epoch:** 258
**Scenario:** the 2023 MOVEit/CL0P supply-chain campaign — the canonical example of a
cyber incident whose consequences spread across industries, regions and balance sheets.

Cascade's open question — *"what could happen next, and how can we verify it?"* — is an
assurance problem. Intelligence feeds can assert anything; what enterprises pay for is
knowing which assertions are true. This walkthrough demonstrates the verification layer
end-to-end on live receipted rails:

1. **Consume** third-party cyber intelligence (collaboration, not competition)
2. **Verify** its claims independently against explicit public-record evidence
3. **Measure** consequence spread with arithmetically-checked resolutions
4. **Fail closed** on fabricated premises — the property that makes the layer trustworthy

Every step is a paid engine consumption with an epoch-settled escrow receipt; the evidence
files in [`docs/evidence/cascade-moveit/`](evidence/cascade-moveit/) carry the full
request/response pairs, signal hashes and payment receipts.

## The audit trail

| step | action | miner | outcome | receipt |
|---|---|---|---|---|
| 1 | triage CVE-2023-34362 | VulnRank (6161, third party) | CVSS 9.8 critical, CISA KEV listed, known ransomware use, EPSS 99.93% | `0xd27278d9…` |
| 2a | verify the threat attribution claim | Fourcast (6309) | **yes** — CL0P exploitation confirmed | `0x7fdf8031…` |
| 2b | verify consequence scale (>2,000 orgs) | Fourcast (6309) | **yes** — arithmetic check against 2,700 on record | `0x235a6942…` |
| 2c | verify cross-sector spread (healthcare) | Fourcast (6309) | **yes** — quote names healthcare/finance/government | `0x12313607…` |
| 2d | fabricated premise (Microsoft Exchange origin) | Fourcast (6309) | **unresolved** — fail-closed, no evidence invented | `0x1bdd7b95…` |

## Why step 2 matters: occurrence-proposition resolution

Public-record resolvers historically answer winner-style questions ("did Spain win the
final?") because extraction looks for a winner defeating a loser. Cyber-impact questions
are **occurrence** propositions — *did this happen at all?* — and every one of them used
to return `unresolved`. As part of this walkthrough the miner gained a conservative
occurrence path (commit `37c1649`):

- confirmation requires every content token of the proposition visible in the source
  record, stem-tolerant, with exact year matching
- comparative numeric claims ("more than 2,000 organizations") must verify
  **arithmetically** against explicit numbers with matching units — 2,700 on record
  confirms a 2,000 threshold and refutes a 5,000 one
- anything short of confirmation stays `unresolved` rather than guessing "no" —
  absence of evidence is not evidence of absence
- contest questions keep the strict winner path, so the loser-trap cannot produce
  false confirmations
- evidence carries the exact quote with `quote_verified: true` — the consumer can check
  the sentence against the cited article themselves

Step 2d is the trust property in action: a plausible-sounding but false premise yields
no resolution at all. The layer does not hallucinate confirmation.

## What this means for Cascade

The questions the enterprise customer asks — which operations are affected, how do
consequences spread, what are the financial impacts, what happens next — decompose into
verifiable propositions. Each forward-looking claim in the intelligence product can be
registered as a resolvable question; when the world answers, the resolution is
receipted, evidence-anchored and quality-scored. Intelligence providers stop being
oracles and become accountable.

**Reusable capabilities on offer to other builders:**

- `EVENT_OUTCOME_RESOLUTION_GENERAL` — Fourcast miner 6309: occurrence and contest
  resolution against explicit public-record evidence, fail-closed by construction
- `TASK_EXECUTION_QUALITY_GENERAL` — Cognivern miner 6898 (validation queued): did an
  intelligence output actually execute the task it was given, with evidence, rather
  than deflecting — the QA layer for every other feed in the product
- evaluator adapter registration 1981: fine-tuned exact-evidence outcome-resolution
  scoring for the network itself

**Verification boundaries, stated plainly:** Wikipedia is the evidentiary source, not
ground truth; `quote_verified` proves the article contains the sentence, not that the
sentence is true. Occurrence resolution confirms yes-only — absence of confirmation is
unresolved, never evidence of absence. Numeric verification is exact arithmetic on
explicitly stated numbers, not estimation.

## Scenario 2 — the 2024 CrowdStrike outage (operations impact across industries)

*Epoch 259 · evidence in [`evidence/cascade-incidents/`](evidence/cascade-incidents/)*

The largest outage in IT history is the canonical Cascade case: one faulty update, and
airlines, banks, hospitals and emergency services stop operating across the world — the
exact business-operations consequences the enterprise customer asks about.

| proposition | outcome | receipt |
|---|---|---|
| a faulty CrowdStrike update caused the July 2024 outages | **yes** | `0x39d352f1…` |
| the outage affected airlines and hospitals | **yes** | `0xbdaae163…` |
| the outage crashed more than 8 million systems | **yes** — arithmetic-checked against the 8.5 million on record | `0xc4070d8b…` |
| the outage resulted from a ransomware attack *(fabricated premise)* | **unresolved** — fail-closed | `0x8db4c6e4…` |

## Scenario 3 — the 2022 Optus breach (Australian enterprise impact)

| proposition | outcome | receipt |
|---|---|---|
| the breach exposed passport and driving licence numbers | **yes** | `0xc892fa22…` |
| the breach was caused by a state-sponsored hacking group *(fabricated premise)* | **unresolved** — fail-closed | `0xd27f2758…` |

The ransomware-attack control is the demonstration that matters most: the outage article
discusses ransomware-adjacent topics in depth, yet the resolver declines to confirm a
premise the record does not state. Coverage of topical words is not confirmation —
confirmation requires the proposition itself to be evidenced.
