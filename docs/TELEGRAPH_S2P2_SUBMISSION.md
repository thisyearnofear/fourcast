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

Signed inventory confirmed 29 Dec: 30 unique filings = 2 MINER, 1 WASM, 27 EVAL.
Signed list vs web visibility unresolved, not 30 independently qualified
entries. WASM 1981 historical only; rejected successor 2228, no new submission
claimed. 6898 network scoring does not establish validation approval
(inconclusive, network side); 6309 rejected 2/5, both routable as of 29 Dec.
- [x] Mission mapping resolved from the dashboard catalog (see table note).

**After the signed snapshot:** [2377](https://devnode.telegraphprotocol.com/api/wasm/2377)
was registered on Sepolia with the corrected package. No new filing was sent
and the historical entry for 1981 was not edited or withdrawn. Do not count
2377 as another filing on the basis of its registration receipt.

## Inventory of what we file

| track | item | signing wallet | filing status |
|---|---|---|---|
| MINER | 6309 (Fourcast) | `0x55a5…7058` (operator) | **FILED** 2026-12-23, **FINAL EDIT** 2027-01-01 — entry `3b8c1131-f62e-4b70-a394-7577fbc14854` |
| MINER | 6898 (Cognivern) | `0x8a1b…4d2e` (agent) | **FILED** 2026-12-23 — entry `d95ec4fd-1445-4667-bdc4-49542f7d3108` |
| WASM | 1981 (real3 adapter) | `0x8a1b…4d2e` (agent) | **FILED** 2026-12-23 — entry `a60396fb-e823-4b8a-a307-433d86cf566c` |
| EVAL | 27 eligible row hashes | `0x8a1b…4d2e` (agent) | **FILED** — 23 rows 2026-12-23 + **4 more 2026-12-26** after network review cleared them (16 EVENT_OUTCOME_RESOLUTION + 11 TASK_EXECUTION_QUALITY total), verified server-side; 7 rows remain quarantined |

### 29 December evidence check

- Signed list from the agent wallet (HTTP 200): 29 unique entries, including
  MINER 6898 and WASM **1981**, not 2228. All 27 EVAL item keys matched the
  27 distinct eligible row hashes exactly; no missing, duplicated or held
  rows among the filings.
- Operator list (HTTP 200, 02:56 UTC): one MINER 6309 entry matching the
  original filing ID, with a nonempty MCP field. No entry IDs overlap across
  the two signed lists. This confirms filing, not MCP quality or eligibility.
- Read-only pool inventory: 16 event rows eligible, 2 awaiting review; 11 quality rows eligible, 5 awaiting review. All seven held rows say `needs_review`. Eligibility is not a submission receipt or a judging decision.
- [Signed API](https://github.com/telegraphprotocol/telegraph-docs/blob/main/using/hackathon-submission-api.md): each list covers one signer only; compare both lists with the target account's My submissions before taking any action. An edit cannot change Item. Do not withdraw 1981 merely because the website is empty.
- [Validation](https://github.com/telegraphprotocol/telegraph-docs/blob/main/miners/miner-validation.md): live updates are graded retrospectively. The outcome of 6309's last grading (2/5) does not remove an already live miner. The 6898 node-side inconclusive result is not a failed answer. `requalifyMiner` is for disqualification, not this grading history.
- In the [15 archived incident calls](evidence/cascade-incidents/), 12 Fourcast calls across three UTC dates and 3 Cognivern calls on one date matched the public delivery records on epoch, receipt hash, miner, intent and micro-USDC. Total: 0.15 test USDC. Each used a named miner; no ranked routing, independent users or settlement validation inferred. The two Optus task-quality answers differ by a sentence: not a controlled before/after or historical fact check.

### 1 January final correction and public mission-thread submissions

Final devnode check before the deadline: miners 6309 and 6898 both report
`activation_status: active` with their canonical intents routable. The same
validation endpoint reports validation mode off network-side (`migration 0051
not applied`), so the accurate public claim is active/routable only — not
separate validation approval.

- **MINER 6309 live resolver corrected and deployed (commit `27b51d8`).**
  Year-scoped articles now anchor the proposition year even when later timeline
  or background sections mention other years; the confirming quote still has to
  satisfy the entity, coverage, quote-window and arithmetic guards. Focused
  public-event tests pass 32/32, and the exact MOVEit smoke query in the
  official entry now returns `yes` live with verbatim evidence.
- **MINER 6898 entry edited again (status 200, hot-key).** `accessUrl` corrected
  from the Fourcast host to the real Cognivern miner endpoint; the earlier
  “validation cleared” wording was removed; a direct count-constraint smoke URL
  was added. The entry now says validation mode is off network-side and treats
  the epoch-285 rank as a three-request small sample, not validation proof.
- **WASM 1981 entry edited (status 200, hot-key).** The entry now explicitly
  says it is adapter-training/evaluation evidence, not a live accepted adapter:
  1981 is deregistered, 2228 was rejected on class mismatch, and 2377 was
  rejected after ordering 10 of 15 public pairs correctly (66.7%, below the
  70% floor).
- **Public mission-thread workflow corrected and completed from
  `thisyearnofear`.** The first `/submit` comments at 22:08 UTC were rejected
  by the workflow because there was no active claim in those issues (the
  Mission 16 claim had lapsed). Non-exclusive claims were then posted and
  bot-recorded:
  - Mission 10 Model Economy `#198` claim: https://github.com/telegraphprotocol/bounties/issues/198#issuecomment-8292276837
  - Mission 05 Conflict Intelligence `#193` claim: https://github.com/telegraphprotocol/bounties/issues/193#issuecomment-8292277059
  - Mission 16 Business & Commerce `#266` claim: https://github.com/telegraphprotocol/bounties/issues/266#issuecomment-8292277231
  - Mission 14 Web3 Native & DeFi `#202` claim: https://github.com/telegraphprotocol/bounties/issues/202#issuecomment-8292277419
- **Corrected final `/submit` comments moved to review:**
  - Mission 10 Model Economy `#198`: https://github.com/telegraphprotocol/bounties/issues/198#issuecomment-8292305424
  - Mission 05 Conflict Intelligence `#193`: https://github.com/telegraphprotocol/bounties/issues/193#issuecomment-8292305614
  - Mission 16 Business & Commerce `#266`: https://github.com/telegraphprotocol/bounties/issues/266#issuecomment-8292305817
  - Mission 14 Web3 Native & DeFi `#202`: https://github.com/telegraphprotocol/bounties/issues/202#issuecomment-8292306021
- Mission 14 was cross-linked only as the conditional-settlement consumer of
  outcome resolution, explicitly not as a new Part 2 app claim.
- **Additional exact-intent cross-links moved to review.** After scanning the
  full Part 2 mission catalogue, cross-posts were limited to missions whose
  published route or capability map explicitly named the filed capability:
  - Mission 02 Stablecoin `#190` claim: https://github.com/telegraphprotocol/bounties/issues/190#issuecomment-8292655892; submission: https://github.com/telegraphprotocol/bounties/issues/190#issuecomment-8292669631
  - Mission 09 Personal Agent `#197` claim: https://github.com/telegraphprotocol/bounties/issues/197#issuecomment-8292656119; submission: https://github.com/telegraphprotocol/bounties/issues/197#issuecomment-8292669834
  - Mission 11 Autonomous Systems `#199` claim: https://github.com/telegraphprotocol/bounties/issues/199#issuecomment-8292616553; submission: https://github.com/telegraphprotocol/bounties/issues/199#issuecomment-8292634249
  - Mission 13 Asset Management `#201` claim: https://github.com/telegraphprotocol/bounties/issues/201#issuecomment-8292616356; submission: https://github.com/telegraphprotocol/bounties/issues/201#issuecomment-8292634061
  - Mission 18 Science & Engineering `#268` claim: https://github.com/telegraphprotocol/bounties/issues/268#issuecomment-8292656315; submission: https://github.com/telegraphprotocol/bounties/issues/268#issuecomment-8292670014
- Missions without an exact route or explicit capability-family hook were not
  cross-posted; this avoided generic carpet-posting.

Filed contact identity: contactName `quincybob`, contactEmail `papaandthejimjams@gmail.com`
(the account email on the Anjoman dashboard), discordUsername `quincybob`.
Mission mapping at the original filing (corrected from the dashboard catalog):
`model-economy` (explicitly covers cybersecurity) + `conflict-intelligence`
(public events / supply-chain risk) for the miners; `model-economy` for the
adapter and eval rows. Exact-fit mission metadata broadening after the final
mission-catalogue scan is recorded under "Entry edits after filing".
## Entry edits after filing

- **2027-01-01 22:50 UTC — miner 6309 final mission/accuracy edit.** Operator-
  signed edit returned HTTP 200. Missions are now `model-economy`,
  `conflict-intelligence`, `web3-defi` and `asset-management`; the added slugs
  are limited to mission issues whose route/capability map explicitly names
  `EVENT_OUTCOME_RESOLUTION`. The entry also records 134/134 tests and the
  final occurrence-year anchoring correction. Endpoint, evidence links,
  consumption history and fail-closed limitations were otherwise unchanged.
- **2027-01-01 22:47 UTC — miner 6898 mission metadata broadened.** Signed edit
  returned HTTP 200. Missions are now `model-economy`, `conflict-intelligence`,
  `stablecoin`, `personal-agent`, `autonomous-systems` and `science-engineering`.
  The added slugs are limited to mission issues whose route/capability map
  explicitly names `TASK_EXECUTION_QUALITY`; entry content, endpoint,
  validation caveats and evidence were otherwise unchanged.
- **2026-12-26 — 4 additional EVAL rows filed (all 201).** Network review
  completed 2026-12-24 and moved 4 EVENT_OUTCOME_RESOLUTION rows from
  quarantine to eligible; filed as entries `ff892d3b…`, `f1ff9e54…`,
  `35891217…`, `230368ad…`. Hot-key list now shows **29 entries** (27 EVAL +
  MINER 6898 + WASM 1981); the operator-signed MINER 6309 entry makes
  **30 entries filed overall**. 7 rows remain quarantined; the watch continues.

- **2026-12-27 — MINER 6898 network-scored; entry updated (status 200, hot-key).**
  Rank 4 of 19 on TASK_EXECUTION_QUALITY_GENERAL at epoch 285 on 3 served
  requests (field mostly scores 0). Network scoring does not establish
  validation approval — that remains inconclusive on the network side.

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
  now carries the fourth receipted incident scenario: five epoch-262
  consumptions (Medibank personal-data exposure, dark-web publication, DP World
  Australian port disruption — plus NZ-substitution and fabricated
  European-premise controls correctly unresolved), the entity-collision
  robustness narrative (same-country same-year substitution fixed with
  entity-anchoring and geo-scoping), 122/122 tests, and the TxLINE-renewed
  sports pairs. Evidence: `docs/evidence/cascade-incidents/mb*- dpw*-.json`.
  New-answer payload archived at `~/.telegraph/miner-6309-edit-payload.json`.
  Correction: these five receipts are from epoch 262, not 261 as originally described.
- **2026-12-24 — Cascade Discord thread update posted** in
  `# Telegraph Cascade — Build Intelligence for Enterprises` answering
  onchaindc's receipts call: collision-robustness story, epoch-262 receipts,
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

*Historical filing payload (2026-12-23), preserved for provenance — not for
re-filing. The live entry was updated 2026-12-27 (network-scored).*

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

*Historical filing payload (2026-12-23), preserved for provenance — not for
re-filing. Registration 1981 was deregistered; successor 2228 rejected
(hybrid vs required judgment); see docs/TELEGRAPH_ADAPTER.md.*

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

*Historical content template from filing time — not for re-filing.*

```json
{
  "projectName": "fourcast-evalpool-contributions",
  "details": {
    "inventory": "PENDING row hashes — EVENT_OUTCOME_RESOLUTION rows: 13 admitted in batch 1 (sports/elections/culture outcome resolution with explicit references), 5/6 admitted in batch 2 after checker feedback (self-contained rows, unambiguous events). TASK_EXECUTION_QUALITY rows: 5/6 admitted in batch 2. Provenance: programmatically generated from verified public-record outcomes, disjoint from adapter training data.",
    "mcp": "PENDING"
  }
}
```

## Resolved operator questions (filing window ends 1 January 2027, 23:59 UTC)

1. Mission mapping — resolved from the dashboard catalog before filing:
   `model-economy` + `conflict-intelligence` for the miners, `model-economy`
   for the adapter and eval rows.
2. Cognivern repo visibility — resolved at filing.
3. Whether to file 6898 while validation was queued — resolved: filed with the
   queued status stated honestly; still inconclusive on the network side as of
   29 Dec.
