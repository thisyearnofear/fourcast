# Capability matrix

Status read 2026-12-01. This table separates proven capability from useful
prototypes and claims that are explicitly not yet proven.

| Capability | Status | Network / surface | Evidence |
|---|---|---|---|
| Canonical pre-outcome decision receipts | proven for replayed fixture decisions | local canonical schema + app API | `GET /api/txline/verify?fixtureId=18175981`; `services/domain/decision/` |
| Canonical decision evidence timeline | implemented v1 with independent settlement verification & optional x402/memory linkage | app API | `.evidenceTimeline` in `GET /api/txline/verify?fixtureId=18175981`; [`EVIDENCE_TIMELINE.md`](EVIDENCE_TIMELINE.md) |
| Receipt commitment before resolution | proven on test/dev networks | Solana devnet Memo; NEAR testnet Social | verify endpoint `commitment` / `nearCommitment` blocks; README judge path |
| Signing-layer mandate enforcement | testnet proven | NEAR testnet | refusal tx `J829ptPZ…F4e`; approval tx `7BTL3w3o…KUVM`; `GET /api/near/mandate` |
| Funded keyless Polygon account + on-chain CLOB approvals via NEAR MPC | proven on Polygon mainnet | NEAR testnet MPC → Polygon mainnet | derived account `0x6940…c61F` funded (`2 POL`, `7 USDC.e`); all 6 CTF/NegRisk approvals confirmed on-chain (e.g. `0xec3d435a…4fce`); L2 CLOB creds derived & EIP-712 order signed via mandate tx `BShXMJx2…ZGCB` |
| Funded live fill on Polymarket CLOB | **blocked by regional CLOB geoblock** | Polymarket CLOB | funding, on-chain approvals, L2 creds, and MPC EIP-712 order signing all succeeded; `POST /order` returned HTTP 403 regional restriction from US host IPs — fill requires submitting from an eligible non-restricted jurisdiction |
| TxLINE outcome proof verification | proven for cached fixture proofs | TxLINE + Solana devnet oracle root | `verification.verdict` in the TxLINE verify route |
| Settlement transaction effect verification | proven on Solana devnet | Solana devnet | `GET /api/txline/verify?fixtureId=18175981&settlementTx=4UE3YM9x…TPzX` independently inspects `match-escrow`, `txoracle` CPI, and net SOL payout via `services/txline/settlementVerify.js` |
| Centaur Social Edge + persisted thesis receipts | live on production | Centaur v2 + Turso + `/api/analyze` | `/edge`, `GET/POST /api/edge/thesis`, live Centaur context injected into `/api/analyze`; automated 7D/30D reconciliation via `/api/edge/thesis/reconcile` + daily cron (live outcomes populate as sealed theses reach 7D/30D); Edge Verdicts (STRONG/FOLLOW/NO EDGE per asset), first-vs-late call ordering on receipts, shareable `/edge?a=<symbol>` verdict links with dedicated OG cards |
| Solana x402 payment settlement | test/devnet prototype | Solana devnet | `POST /api/signals/premium-solana`; `scripts/x402-solana-demo.mjs` |
| Telegraph outcome settlement reader | validated, active, routable, catalogue-visible; paid Engine receipts include an autonomous conditional-escrow purchase | Ethereum Sepolia miner + Telegraph Engine + public venue APIs | registration 6309; validation `3/5`; receipts `0x20e49a5a…ad306d`, `0xcdbd9ae5…037865`; [`TELEGRAPH_SUBMISSION.md`](TELEGRAPH_SUBMISSION.md) |
| Delphi evidence-mining pipeline | implemented and in live competition use; bounty quality unproven | Delphi Evidence API | [`DELPHI_EVIDENCE_MINER.md`](DELPHI_EVIDENCE_MINER.md); 11 judged across 10 markets, 3 accepted below minimum, bounty $0 as of 2026-12-01 00:38 UTC |
| Walrus memory-backed calibration | infrastructure proven; product impact partial | Sui mainnet | [`WALRUS_MEMORY.md`](WALRUS_MEMORY.md); [`TOTAL_RECALL_HACKATHON.md`](TOTAL_RECALL_HACKATHON.md) |
| Canton private settlement | DevNet prototype, not production settlement | Canton DevNet | [`CANTON.md`](CANTON.md) |
| Continuous autonomous funded operator | paused / not currently claimed | venue integrations | execution lane remains a reference implementation until a funded track record exists |

## Reading rule

A row is “proven” only when a third party can independently inspect the linked
artifact without trusting Fourcast. “Implemented” means the code path exists;
it does not mean commercial adoption, funded live execution, or bounty-quality
evidence has been proven.
