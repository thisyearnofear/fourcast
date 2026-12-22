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

- tx: `0xa14f81ccbdfd94a7f7f4e2a0e5259f2a65c41cddd42a4246865dc3390808afd5` (block 12391031, Ethereum Sepolia)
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
ready replacement artifact. 1971 remains the registered competitor because the
marginal benchmark difference did not justify resetting evaluation progress.

## Operational notes

The runnable endpoint is served by the kit's unmodified `adapterexec` binary
behind nginx TLS on the same host as the cognivern miner API (separate process,
port-isolated, pm2-managed with resurrection enabled). It loads the exact
registered package bytes and the verified foundation; scores are returned as raw
F32 bits per the batch protocol.
