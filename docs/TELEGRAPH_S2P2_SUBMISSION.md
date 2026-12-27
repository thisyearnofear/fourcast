# Season II Part 2 — submission package

> Working document for the Part 2 submission window (17 Dec 2026 – 1 Jan 2027,
> 23:59 UTC). Part 2 tracks: **MINER**, **WASM** (evaluator adapters), **EVAL**
> (evaluation pool material). No app track — the Cascade application work counts
> through the miners' consumption evidence.
>
> Mechanics: each item is filed by a `personal_sign` message from the wallet
> that registered it, naming the team's Anjoman account wallet. Executor:
> `scripts/telegraph-hackathon-submit.mjs` (validated against the live API —
> `list` returns 200).

## Operator checklist (the only manual steps)

- [x] **Sign in to anjoman.ai with wallet `0x55a5…7058` at least once** — this
  is the account every entry files under, and the API refuses accounts that
  have never signed in (404). Part 1 used email-OTP; Part 2 submissions key on
  the *wallet* sign-in, so do it even though the account exists.
- [x] **Create an API key + claim testnet balance** — done; the MCP evidence
  was ultimately captured in wallet mode instead (hot wallet escrow), which the
  rules equally satisfy.
- [x] Contact identity confirmed: `quincybob` / account email / `quincybob`.
- [x] Fourcast miner entry filed — operator signed via the one-click kit
  (`~/.telegraph/file-6309.html` + temporary localhost relay, since the backend
  allows no browser cross-origin POSTs); confirmed 201 with entry id.

**Package complete: all 26 entries filed 2026-12-23** (2 MINER + 1 WASM + 23 EVAL).
Note: the dashboard 'My submissions' tab showed empty after filing — either indexing
lag or the website only listing website-made entries; the signed-API entry list is
the authoritative record and shows everything.
- [x] Mission mapping resolved from the dashboard catalog (see table note).

## Inventory of what we file

| track | item | signing wallet | filing status |
|---|---|---|---|
| MINER | 6309 (Fourcast) | `0x55a5…7058` (operator) | **FILED** 2026-12-23, **STRENGTHENED** 2026-12-24 — entry `3b8c1131-f62e-4b70-a394-7577fbc14854` |
| MINER | 6898 (Cognivern) | `0x8a1b…4d2e` (agent) | **FILED** 2026-12-23 — entry `d95ec4fd-1445-4667-bdc4-49542f7d3108` |
| WASM | 1981 (real3 adapter) | `0x8a1b…4d2e` (agent) | **FILED** 2026-12-23 — entry `a60396fb-e823-4b8a-a307-433d86cf566c` |
| EVAL | 27 eligible row hashes | `0x8a1b…4d2e` (agent) | **FILED** — 23 rows 2026-12-23 + **4 more 2026-12-26** after network review cleared them (16 EVENT_OUTCOME_RESOLUTION + 11 TASK_EXECUTION_QUALITY total), verified server-side; 7 rows remain quarantined |

Filed contact identity: contactName `quincybob`, contactEmail `papaandthejimjams@gmail.com`
(the account email on the Anjoman dashboard), discordUsername `quincybob`.
Mission mapping (corrected from the dashboard catalog): `model-economy` (explicitly
covers cybersecurity) + `conflict-intelligence` (public events / supply-chain risk)
for the miners; `model-economy` for the adapter and eval rows.
## Entry edits after filing

- **2026-12-26 — 4 additional EVAL rows filed (all 201).** Network review
  completed 2026-12-24 and moved 4 EVENT_OUTCOME_RESOLUTION rows from
  quarantine to eligible; filed as entries `ff892d3b…`, `f1ff9e54…`,
  `35891217…`, `230368ad…`. Hot-key list now shows **29 entries** (27 EVAL +
  MINER 6898 + WASM 1981); the operator-signed MINER 6309 entry makes
  **30 entries filed overall**. 7 rows remain quarantined; the watch continues.

- **2026-12-27 — MINER 6898 validation cleared; entry updated (status 200, hot-key).**
  The miner is now network-scored: rank 4 of 19 on TASK_EXECUTION_QUALITY_GENERAL
  at epoch 285 on 3 served requests (field mostly scores 0). The entry's honest
  "validation inconclusive" caveat replaced with the validated, scored standing.

- **2026-12-27 — MINER 6309 accuracy-corrected (status 200, v3 edit).**
  Three corrections in one operator-signed edit: (1) "validation approved"
  removed — the node grades the December requalification 2 of 5, state
  "rejected" (still active/routable and serving), so the entry now says
  strictly "active and routable since Season II Part 1"; independent
  receipted verifications remain the evidence. (2) Test counts 128 -> 131
  after the quote-selection fix (verbatim quotes never span section headers;
  tangential padding sentences dropped — regression-tested). (3) The
  publicSummary recency misframe ("incidents days old") corrected to the
  accurate framing: primary-source retrieval where encyclopedic coverage
  does not exist, breaking incidents and the long tail alike. Payload
  archived in `~/.telegraph/edit-6309.html` (v3).
- **2026-12-27 — MINER 6309 strengthened again (status 200).** Primary-source
  capability: occurrence resolution now falls back to objective-driven
  retrieval (Parallel) where Wikipedia has no coverage — same verification
  guards. Entry carries the epoch-285 receipted Romania-water resolution
  (incident disclosed 2025-12-22, encyclopedically uncovered a year on,
  resolved 2026-12-27, verbatim verified quote),
  the layered retrieval architecture narrative, 128/128 tests, and a
  judge-testable long-tail query in `howToRun`. Payload archived at
  `~/.telegraph/miner-6309-edit-payload.json` (now the v2 content).
- **2026-12-24 — MINER 6309 strengthened (status 200).** `details.consumption`
  now carries the fourth receipted incident scenario: five epoch-261
  consumptions (Medibank personal-data exposure, dark-web publication, DP World
  Australian port disruption — plus NZ-substitution and fabricated
  European-premise controls correctly unresolved), the entity-collision
  robustness narrative (same-country same-year substitution fixed with
  entity-anchoring and geo-scoping), 122/122 tests, and the TxLINE-renewed
  sports pairs. Evidence: `docs/evidence/cascade-incidents/mb*- dpw*-.json`.
  New-answer payload archived at `~/.telegraph/miner-6309-edit-payload.json`.
- **2026-12-24 — Cascade Discord thread update posted** in
  `# Telegraph Cascade — Build Intelligence for Enterprises` answering
  onchaindc's receipts call: collision-robustness story, epoch-261 receipts,
  standing cross-builder verification offer.

`details.mcp` on every entry: the epoch-261 Medibank assurance ask through
telegraph-protocol-mcp 2.4.4 wallet mode — two receipted miner consumptions
(FACT_CHECK via miner 6229, RESEARCH_QUERY) with before/after escrow accounting;
redacted record at `docs/evidence/mcp-ask-medibank-epoch261.json`.

---

## MINER 6309 — Fourcast event-outcome resolution

*Original filing payload (2026-12-23), preserved for provenance. The live entry was
strengthened 2026-12-24 — see "Entry edits after filing" above; the current
payload is archived at `~/.telegraph/miner-6309-edit-payload.json`.*

```json
{
  "projectName": "fourcast-event-resolution",
  "githubUrl": "https://github.com/thisyearnofear/fourcast",
  "accessUrl": "https://miner.sportwarren.com",
  "publicSummary": "Evidence-anchored outcome resolution: resolves occurrence and contest propositions about public events (cyber incidents, sports, elections) against explicit public-record evidence with verbatim quotes, arithmetic verification of numeric claims, and fail-closed unresolved answers for anything the record does not confirm. Powers the verification layer of the Telegraph Cascade cyber-impact product.",
  "howToRun": "GET https://miner.sportwarren.com/event-outcome?event=Did%20the%202023%20MOVEit%20data%20breach%20compromise%20more%20than%202%2C000%20organizations%3F — or consume through the Telegraph engine as miner 6309 on EVENT_OUTCOME_RESOLUTION_GENERAL. Tests: npm ci && npm test in telegraph-miner/ (119 passing).",
  "evidence": "https://github.com/thisyearnofear/fourcast/blob/main/docs/CASCADE_ASSURANCE.md",
  "missions": ["business-commerce", "autonomous-systems"],
  "details": {
    "pairs": "Miner 6309 serves EVENT_OUTCOME_RESOLUTION_GENERAL (active, validation approved, routable since Season II Part 1) plus SPORTS_SCORE_GENERAL and GAME_RESULT_GENERAL. Availability: pm2-supervised production deployment, continuous since Part 1; occurrence-proposition resolution added 2026-12-23 with 119/119 tests and adversarial-control verification. Serving conditions: exact-proposition resolution, Wikipedia-evidenced, fail-closed by construction — unresolved is never fabricated into a guess.",
    "consumption": "Cross-builder consumption receipted on-chain: vulnrank-triage miner 6161 CVE triage consumed and independently verified (epoch 258). 11 receipted resolutions across three cyber incidents (MOVEit/CL0P, CrowdStrike outage, Optus breach) at epochs 258-259, including arithmetic-verified numeric claims and fabricated-premise controls correctly unresolved. Integrated into the community Cascade application as the 'Verify a claim' tab — merged PR: https://github.com/Ritapossible/AdversarialEval/pull/6 — live in production at https://adversarialeval.vercel.app/cascade serving the enterprise demo.",
    "mcp": "PENDING — operator creates the API key, then one mission-related MCP ask is captured here"
  },
  "demoUrl": "https://youtu.be/PcVv2br6hxE",
  "liveUrl": "https://adversarialeval.vercel.app/cascade#tab=vf",
  "contentLinks": [
    "https://github.com/thisyearnofear/fourcast/blob/main/docs/CASCADE_ASSURANCE.md",
    "https://github.com/Ritapossible/AdversarialEval/pull/6"
  ]
}
```

## MINER 6898 — Cognivern execution-quality scoring

```json
{
  "projectName": "cognivern-execution-quality",
  "githubUrl": "https://github.com/thisyearnofear/cognivern",
  "accessUrl": "https://miner.sportwarren.com",
  "publicSummary": "Execution-quality assurance for intelligence outputs: scores whether an answer actually executed the task it was given — with evidence — rather than deflecting, fabricating or answering a different question. The QA layer for every other intelligence feed in the Cascade product.",
  "howToRun": "Consume as miner 6898 on TASK_EXECUTION_QUALITY_GENERAL through the Telegraph engine once validation clears (validation queued at submission time — stated honestly).",
  "evidence": "https://github.com/thisyearnofear/fourcast/blob/main/docs/CASCADE_ASSURANCE.md",
  "missions": ["business-commerce", "autonomous-systems"],
  "details": {
    "pairs": "Miner 6898 serves TASK_EXECUTION_QUALITY_GENERAL. Validation status at filing: queued on the network — stated plainly rather than claimed otherwise. The scoring pipeline itself is production-hardened from the Cognivern vendor-assurance product.",
    "consumption": "",
    "mcp": "PENDING"
  }
}
```

## WASM 1981 — exact-evidence outcome-resolution evaluator adapter

```json
{
  "projectName": "fourcast-exact-evidence-adapter",
  "githubUrl": "https://github.com/thisyearnofear/fourcast",
  "accessUrl": "https://github.com/thisyearnofear/fourcast/blob/main/docs/TELEGRAPH_ADAPTER.md",
  "publicSummary": "Fine-tuned evaluator adapter for EVENT_OUTCOME_RESOLUTION: scores whether a resolution answer is exact-evidence correct, trained on contrastive pairs targeting the observed failure taxonomy of weak miners — winner/loser inversion, event substitution, non-event fabrication, lazy deflection, quality/correctness confounds.",
  "howToRun": "Evidence document: docs/TELEGRAPH_ADAPTER.md in the repo — training gates, export validation, benchmark methodology and the live endpoint probe results.",
  "evidence": "https://github.com/thisyearnofear/fourcast/blob/main/docs/TELEGRAPH_ADAPTER.md",
  "missions": ["autonomous-systems"],
  "details": {
    "intent": "EVENT_OUTCOME_RESOLUTION",
    "version": "real3 (registration 1981, superseding v1 registration 1971 before evaluation began): 282 contrastive training pairs across 40+ verified real-world events, quality/correctness decoupling rows, format-diverse rendering. LoRA on the shared MiniCheck foundation, deterministic export validation, keccak-pinned artifact serving.",
    "baseline": "Foundation baseline comparison on never-trained natural-format rows: 12/12 pairwise with wide margins (chosen +4.2..+5.9 vs rejected -2.3..-6.8). Adversarial hard benchmark extended to 18 cases: 15/18 (83.3%) vs v1's 14/18 — the remaining failure modes (true-but-deflecting answers) are documented precisely with root-cause analysis in the evidence doc.",
    "mcp": "PENDING"
  }
}
```

## EVAL — evaluation pool material

One submission per admitted row hash. Inventory drafted at filing time from the
validator (the authoritative source — local upload scripts were ephemeral).
Content template per row batch:

```json
{
  "projectName": "fourcast-evalpool-contributions",
  "details": {
    "inventory": "PENDING row hashes — EVENT_OUTCOME_RESOLUTION rows: 13 admitted in batch 1 (sports/elections/culture outcome resolution with explicit references), 5/6 admitted in batch 2 after checker feedback (self-contained rows, unambiguous events). TASK_EXECUTION_QUALITY rows: 5/6 admitted in batch 2. Provenance: programmatically generated from verified public-record outcomes, disjoint from adapter training data.",
    "mcp": "PENDING"
  }
}
```

## Open questions for the operator

1. Mission mapping — the cyber-assurance work fits no mission exactly. Best
   candidates: `business-commerce` (enterprise product), `autonomous-systems`
   (agent-consumable verification), possibly `conflict-intelligence` if its
   definition covers cyber conflict. Confirm before filing.
2. Cognivern repo visibility for githubUrl — currently assumes public.
3. Whether to file 6898 while validation is still queued, or wait.
