# Telegraph evaluator adapter — EVENT_OUTCOME_RESOLUTION

Evidence trail for the Season II Part 2 evaluator-adapter track: a trained
`lora-v2` MiniCheck adapter for the `EVENT_OUTCOME_RESOLUTION` intent family,
registered on-chain as **registration 1971**.

## Artifact identity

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

Current competitor: **registration 2196** (v4 artifact, registered 2026-12-27).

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

## v4 — the deflection-breaking run (registration 2196, 2026-12-27)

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

The runnable endpoint is served by the kit's unmodified `adapterexec` binary
behind nginx TLS on the same host as the cognivern miner API (separate process,
port-isolated, pm2-managed with resurrection enabled). It loads the exact
registered package bytes and the verified foundation; scores are returned as raw
F32 bits per the batch protocol.
