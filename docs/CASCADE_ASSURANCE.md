# Cascade assurance layer — receipted walkthrough

## Cascade field check, 28 December 2026

The [community integration](https://github.com/ace-coderr/telegraph-cascade/pull/27)
ran locally against live Telegraph escrow. Fourcast 6309 returned a matching
passage about Endeavour Group's affected systems. The article quotes the
[10 December ASX notice](https://announcements.asx.com.au/asxpdf/20261210/pdf/077phyf9nbjsc8.pdf),
not an independent source. Trading continued and the company reported no
material financial impact at that date. Cognivern checked the wording only.

[Redacted trial results and receipts](https://github.com/thisyearnofear/telegraph-cascade/blob/acabcf5cec82ff1b8957d88915f43bc5bd2521ae/docs/cascade-trial-296.json)
include Fourcast's 0.01 test USDC receipt (epoch 296, prefix `0x1960b9fa`).
The four calls totalled 0.04 test USDC. Public block inclusion was pending
at capture. This was a team-run trial, not independent customer usage or a
production deployment of Cascade.

## MOVEit walkthrough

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

**Do not combine the Optus records.** The [September 2022 data breach](https://www.oaic.gov.au/news/media-centre/oaic-statement-on-optus-data-breach) and the [8 November 2023 network outage](https://www.infrastructure.gov.au/media-communications/phone/review-optus-outage-8-november-2023) are different events. The historical Cognivern example in [teq-faithful-fixed.json](evidence/cascade-incidents/teq-faithful-fixed.json) repeats a misdated outage prompt. Its 9.8 checks a three-group answer format, not the incident date, the word limit or the truth of the impact claims. Do not use it as an incident source. Local regression tests now check conflicting incident years and strict numeric thresholds in the cited text. They are not new network deliveries.

The ransomware-attack control is the demonstration that matters most: the outage article
discusses ransomware-adjacent topics in depth, yet the resolver declines to confirm a
premise the record does not state. Coverage of topical words is not confirmation —
confirmation requires the proposition itself to be evidenced.

## Scenario 4 — the 2022 Medibank breach and the 2023 DP World port disruption (Australian enterprise, incident-collision robustness)

*Epoch 262 · evidence in [`evidence/cascade-incidents/`](evidence/cascade-incidents/) — five receipted consumptions*

The Australian-incident scenario is the customer-relevant case — and the hardest one
for a naive resolver, because Australia suffered two large breaches in the same year
(Medibank and Optus, 2022). Token overlap alone cannot tell them apart: a question
about Medibank scores almost perfectly against Optus articles.

| proposition | outcome | receipt |
|---|---|---|
| the 2022 Medibank breach exposed the personal data of millions of customers | **yes** — verbatim evidence from the Medibank article | `0x98e52583…` |
| the 2022 Medibank attackers published stolen data on the dark web | **yes** | `0xe7cf4e4a…` |
| the November 2023 DP World cyberattack disrupted Australian port operations | **yes** — record-matched phrasing (imports/exports paralysed) | `0x7ea7ce95…` |
| the DP World attack disrupted port operations in New Zealand *(geo-substituted control)* | **unresolved** — fail-closed | `0x4291521c…` |
| the Medibank breach encrypted hospital patient records across Europe *(fabricated premise)* | **unresolved** — fail-closed | `0x5b837ec7…` |

### What this scenario exposed — and fixed

Building it honestly surfaced two real failure classes, both fixed before receipting:

1. **Entity substitution.** Medibank questions initially confirmed against *Optus*
   articles — Medibank appears zero times in them, yet lexical coverage passed because
   the missing entity was only one token of seven. Fix: **entity-anchoring** — the
   prominent entity of the proposition must appear in the confirming article, and
   *list-of-incidents* articles are excluded as evidence sources (they are indexes,
   not evidence about the proposition asked). Regression-tested against the collision
   pair itself.
2. **Geographic substitution.** The New-Zealand control initially confirmed against
   the Australian-port evidence because geographic qualifiers were not enforced inside
   the quote window. Fix: geographic terms of the proposition must appear in the
   evidence window itself.

Retrieval was also made entity-directed (the search now targets the entity's own
article rather than diluting across the verbose proposition phrasing), and verb
families close the phrasing gap where the record says *paralysed* and the question
says *disrupt* — deliberately tight, noun-ambiguous words excluded so recall never
trades against precision. 122/122 tests, all controls verified fail-closed on
production before receipting.

The trust lesson generalizes: **the dangerous failures in incident intelligence are
collisions, not voids.** A resolver that cannot tell two same-country same-year
breaches apart is worse than one that says nothing, because it confirms falsehoods
with evidence-shaped output. Every confirmation here names its article, quotes it
verbatim, and survives substitution controls in both directions.

## Scenario 5 — the long tail: incidents encyclopedias never cover

The first four scenarios prove correctness against events Wikipedia documents
well. Incident intelligence's commercial value concentrates where encyclopedias
cannot help — and most incidents never reach one at all. On 2026-12-27 the miner
resolved a ransomware attack on Romanian water utilities disclosed **more than a
year earlier** (2025-12-22): twelve months on there is still no Wikipedia
coverage of it anywhere, yet the miner resolved it against the primary wire
reporting, consumed through the Telegraph engine and receipted at epoch 285.

| proposition | verdict | receipt |
|---|---|---|
| the December 2025 ransomware attack on Romania water utilities disrupted operations | **yes** — verbatim quote from The Register's primary reporting (2025-12-22), `quote_verified: true` | `0x9f8c32e1…` (`rw1-romania-water-recency.json`) |

How: occurrence propositions the Wikipedia path cannot answer now fall back to
objective-driven web retrieval (Parallel's search infrastructure — SOC 2 Type
II vendor, primary-source results with publish dates), and every guard of the
evidence pipeline applies unchanged: entity-anchoring, exact-year matching,
85% lexical coverage, arithmetic verification of numeric claims, geographic
scoping inside the quote window, and per-excerpt verbatim quotes. Retrieval
changed; verification did not. Entity-collision and geo-substitution controls
are regression-tested against this path exactly as against Wikipedia
(128/128 tests).

The commercial meaning: the resolution pipeline is not a scrape of one free
encyclopedia but a layered retrieval architecture — encyclopedic depth where
coverage exists, objective-driven primary-source retrieval where it does not,
whether the incident is a week old or simply never encyclopedia-worthy — with
the same evidence contract either way: a verbatim quote a judge can check by
following the source URL.
