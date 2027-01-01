# Telegraph evaluator adapter — EVENT_OUTCOME_RESOLUTION

Evidence trail for the Season II Part 2 evaluator-adapter track: a trained
`lora-v2` MiniCheck adapter for the `EVENT_OUTCOME_RESOLUTION` intent family.
The corrected `judgment` package was registered as [2377](https://devnode.telegraphprotocol.com/api/wasm/2377)
on 29 December 2026 and then **rejected by the network check**: its runnable
endpoint ordered 10 of 15 public pairs correctly (66.7%), below the 70% floor.
An on-chain receipt was never validator approval or a hackathon filing; the
final state is no live accepted adapter.

## Registration correction and final rejection (2026-12-29)

1981 was deregistered after HTTP 504s. The public registry matches the v4 hash
and release URL to 2228 (rejected: `hybrid` vs required `judgment`), not 2196
(unrelated `TEXT_GENERATION`).

Local structure check against `telegraph-wasm-baseline` pinned at
`5a91ed1fcb0937a257f9f0107ea617a7f2ad221a`:

- Released package `v4.safetensors` sha256
  `9b18f6dfdd9a5e09caab643dd6883d9d85e21abaca0172f0cd4ca9663744317a` declares
  class `hybrid`, matching the kit's offline catalog; under the node's class
  mapping it fails Stage 1 with `class_mismatch` — the same rejection as 2228.
- A header-only repack to class `judgment` (sha256
  `3a8db0fbb4db7d07a710e6921bc64fcc8e0ce22a3b639440a6b036fdba215d6b`, keccak256
  `0x9ca856e94d90a681241f93f4edf9df8609173d7ad90db84b30f52e1d280d4409`) passes
  the kit's Stage 1 structure checks. The initial offline manifest is
  structure-only. Both checks use `catalog.UseClasses` to supply the
  `judgment` mapping explicitly, based on the rejection of 2228.

**Isolated foundation smoke test, 29 Dec 2026:** `CheckLoRA` loaded that same
candidate on foundation `ec915083…b726` with the released engine SHA-256
`95436331aebd81ba5db9c21aa77fdf338cafbe270d574dd1299ab98a82f369bf`.
Input `[1, 100, 200, 300, 2]` scored twice with identical F32 bits
`0xbfcfef35`. This verifies loading and repeatability on one input, not
accuracy, the live executor, registration, or network acceptance. The deployed
package and engine were not changed.

## Historical v1 artifact identity (1971)

| field | value |
| --- | --- |
| package | `EVENT_OUTCOME_RESOLUTION.safetensors` (3,162,944 bytes) |
| keccak256 | `0x7bbd6f86d7a28e411af1916be7fe2f378eb59411f713fd831a93846e9dacbe01` |
| sha256 | `6ec92833cb0535714486cfa2aa28efb3b0d8db0efff22116adf8fdd17dd3ab62` |
| class | hybrid |
| foundation | `minicheck-deberta-v3-large` 512-token with-ref (`ec915083…b726`) |
| host URL | https://github.com/thisyearnofear/fourcast/releases/download/telegraph-adapter-v1/EVENT_OUTCOME_RESOLUTION.safetensors |
| runnable endpoint | `https://api.cognivern.persidian.com/telegraph-adapter/runnable` |

The host URL serves byte-identical content (verified by re-download and
re-hash), so the node's download-and-rehash check matches the registered
keccak256.

## On-chain registration

- [2377 registration transaction](https://sepolia.etherscan.io/tx/0x97fcbd03f790512c0ba2ac24d4436eafd35413fafecf37835d719796dba4d820),
  block 12434620, 0.10 test USDC bond from existing allowance. The
  [judgment package](https://api.cognivern.persidian.com/telegraph-adapter/judgment-9ca856e9/v4-judgment.safetensors)
  and [POST executor](https://api.cognivern.persidian.com/telegraph-adapter/judgment-9ca856e9/runnable)
  are distinct from the earlier v4 deployment. The public download matched the
  local bytes. A 30-input tokenizer-fixture batch returned identical results
  directly and over HTTPS (70.60 s over HTTPS), not a quality measurement.

- v4 tx: `0x9689756abd45fe6885df3d42ef95e1e27e1e77e696cdbcc605dea23f333336fc` (block 12424557, Ethereum Sepolia)
- v4 artifact: `v4.safetensors` — keccak256 `0x11ce88c5889b872b18c52caaecc966b4d256cf0f39e8ad33e6aa9d954abd2be0`, sha256 `9b18f6dfdd9a5e09caab643dd6883d9d85e21abaca0172f0cd4ca9663744317a`, 3162936 bytes
- v4 host URL: https://github.com/thisyearnofear/fourcast/releases/download/telegraph-adapter-v4/v4.safetensors (byte-identical verified)
- v3/1981 history: rejected 2026-12-26 without scoring — the evaluator's reason was
  `remote executor unreachable (status 504)`, an availability failure in our serving
  layer, not a merit decision. Root cause: nginx timed out at 120s while realistic
  corpus batches take minutes on the serialized scorer. Fixed before v4 registration:
  proxy read timeout raised to 600s (verified), and a second executor instance added
  behind nginx upstream load balancing; both instances serve the registered bytes
  exactly. The dead registration was deregistered
  (`0x91c4110b1f229cd57b128668366542a82f9f7e2ef30a3c5b52101c9a6de620ae`, bond returned);
  the contract's hash dedup is permanent even after deregistration, so re-entry
  required the genuinely new v4 artifact.
- v3 tx (superseded): `0x65746906954e672a3aca0ffe7126241dd94373146ee479b988042de2394b0531` (block 12392142, Ethereum Sepolia)
- v3 artifact: `EVENT_OUTCOME_RESOLUTION.safetensors` — keccak256 `0x854c4d417967264541efe058fa21c0e1de28d3348e63e0e9dfbd13ef72f2306f`, sha256 `cd36d799cba9fb1ea86db6e5da3aa144f133c62b2a1fc723c4e4e09864c794ea`
- v3 host URL: https://github.com/thisyearnofear/fourcast/releases/download/telegraph-adapter-v3/EVENT_OUTCOME_RESOLUTION.safetensors (byte-identical verified)
- v1 tx (superseded): `0xa14f81ccbdfd94a7f7f4e2a0e5259f2a65c41cddd42a4246865dc3390808afd5` (block 12391031, Ethereum Sepolia)
- `registerWasm` on diamond `0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b`
- intent prefix `EVENT_OUTCOME_RESOLUTION` (confirmed via `getPrefixes()`)
- fee address `0x55A5705453Ee82c742274154136Fce8149597058` (same payout as miner 6309)
- bond 0.10 test USDC

## Training and validation evidence

- Base: pinned MiniCheck training weights, SHA-verified against the foundation release
  (`model.safetensors` `49bca68b…b891`); LoRA rank 8 / alpha 16 / dropout 0.1 on
  query/value projections + two-class classifier head, batch 1 × grad-accum 16,
  3 epochs, lr 1e-4, max length 512 tokens.
- Training data: 153 contrastive pairs programmatically generated from 40 verified
  real-world events across sports, elections and culture, targeting the exact-evidence
  failure taxonomy observed in weak miners: event substitution, winner/loser inversion,
  negation inversion, illegitimate resolution of non-events, lazy-unresolved on settled
  events, fabricated scorelines, stale/mismatched evidence. Entity valence is
  cross-cut (the same teams/players appear as winners in some facts and losers in
  others) so correctness cannot be memorized per-entity. Training rows are disjoint
  from the evaluation-pool rows contributed to the network.
- Trainer result: **PASS** — held-out pairwise accuracy 1.0 (22 pairs), negative
  memorisation 0.0, beats length baseline (0.659).
- Export validation: `adapterbuild lora --score` — stage 1 pass, deterministic
  double-score identical, 18s per pair batch on CPU.
- Live smoke test through the public runnable endpoint (correct vs winner-inverted
  resolution of the Euro 2024 final): correct answer scores **+5.27**, inverted
  fabrication **−4.58** (raw F32 pairwise reward logits).

## Competitive context (from the node's own /api/wasm index)

The family has seen 20 adapter registrations; the best historical canonical
scored 80% on the 30-pair hidden corpus before being superseded, and no champion
is currently active. New entries must beat the foundation baseline by at least
2 pairs. Evaluation runs on the network's epoch cadence against hidden
pool-sampled pairs.

## Benchmark evidence (2026-12-22)

Two independent benchmarks against the live runnable endpoint, both on inputs the
adapter never trained on:

- **Natural-format pool-style rows** (the 12 contributed evaluation-pool rows for
  this family, deliberately disjoint from training): **12/12 = 100%** pairwise
  ordering, wide margins (chosen +4.2…+5.9, rejected −2.3…−6.8).
- **Adversarial hard benchmark** (12 handcrafted cases targeting subtle failure
  modes): **11/12 = 91.7%**. Correct separations include winner-inversion in
  confident JSON, prose-vs-json format crossing, non-event fabrication, lazy
  deflection, negation traps and year substitution. Margins are thin on
  detail-precision cases (right winner with wrong scoreline separated by only
  ~0.2 logits) and the one failure is a terse correct answer losing to a detailed
  fluent wrong answer — the quality/correctness confound. Both are explicit
  targets for the next dataset iteration.

A second format-diversified training run (real2, keccak `0xf9ed78c1…`) passed
identical training gates and benchmarks equivalently; it is preserved as a
ready replacement artifact.

A third run (real3 / registration 1981) added quality/correctness decoupling rows
(terse correct answers that must beat detailed fabrications), deflection-mode rows
(true-but-non-answering responses) and format-diverse rendering across 282 pairs.
On an extended 18-case adversarial benchmark it scored **15/18 (83.3%)** against
v1's 14/18 (77.8%), fixing the terse-correct failure with no regressions, and was
registered as the replacement. Its remaining failures are instructive: deflective
answers that state only true background facts still tie or beat resolutions by a
fraction of a logit — the fact-verification foundation prior treats truthful
non-answers as supported, and overriding that prior is the hardest remaining
training problem.

## v4 — the deflection-breaking run (rejection 2228, 2026-12-27)

v4 attacks exactly that documented weakness with a rebuilt 290-pair dataset:
inversion-by-truth-mutation negatives (wrong answers in the same register and
detail-density as correct ones), deflection rows where true background facts
must lose to actual resolutions, cross-seeded true facts so outcome verbs carry
no surface signal, and genuinely-unresolvable propositions where "unresolved"
is the correct chosen answer (so the negative class cannot be lazy-unresolved
alone). Trained on a cloud GPU against the pinned foundation training base.

- Trainer result: **PASS** — held-out pairwise accuracy **0.9767** (43 pairs),
  beats the length baseline (0.512); 3 epochs, LoRA rank 8 / alpha 16.
- Export validation: `adapterbuild lora` — package check pass, keccak-pinned.
- Deterministic double-score through the production endpoint: bit-identical
  across runs (and across the two load-balanced executor instances).
- Held-out adversarial benchmark against the live endpoint (events disjoint from
  training, valence-flipped where possible): **11/11 correct separations** — with
  margins improved exactly where v3 was thin: the year-substitution trap margin
  rose from +0.06 to +0.25 logits and the event-substitution trap from +0.29 to
  +0.71, while deflection rows that v3 barely separated now clear by +7 to +12.
  Correct answers cluster tightly around +5.7…+6.1; fabrications and deflections
  score negative to strongly negative.

## Operational notes

The runnable endpoint is served behind nginx TLS on the same host as the
cognivern miner API. Since the 2026-12-27 memory-consolidation cutover it is
one pm2-managed `adapterexec` process on loopback port 9147. The process uses a
participant-built wrapper around the kit's unmodified scoring runtime and
foundation engine: only the executor's batch scheduling and lane configuration
differ. `FOUNDATION_LANES=2` enables two engine lanes over one resident
foundation weight set, and independent batch items are scored concurrently
while preserving request order.

The wrapper still loads the exact registered package bytes and the verified
foundation, and scores are returned as raw F32 bits per the batch protocol.
Cutover validation used a fixed four-item batch against the original
single-lane executor and the replacement two-lane executor: all four scores
were bit-identical, the foundation/adapter/tokenizer identity hashes matched,
and the measured batch latency improved from 15.14s to 9.33s in that sample.
The earlier second single-lane executor is stopped rather than deleted as a
rollback artifact, but it is no longer in the nginx upstream.
