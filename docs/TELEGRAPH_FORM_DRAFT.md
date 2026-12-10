# Telegraph H2 — official form answer draft

> Submitted 2026-12-06 from the Anjoman dashboard as a single entry: Track 1
> miner `fourcast-sports-intelligence` (registration `6309`) plus the Track 3
> app `telegraph-conditional-escrow-agent`. Showcase permissions were released
> per the operator's choice (text, images, recordings, tutorials, Anjoman
> experiences). Miner registration `5339` was deliberately left unsubmitted.
> This file remains the ready-to-paste answer set for reference; the Providers
> entry is copied from the maintained packet in
> [`TELEGRAPH_SUBMISSION.md`](./TELEGRAPH_SUBMISSION.md); the Apps & Agents
> entry is drafted here.

## Pre-submit checklist

- [x] Anjoman account email-OTP login completed (operator/user step).
- [x] Confirm showcase permission and contact identity with the operator.
- [x] Paste Providers entry from the maintained packet (re-read it on the day).
- [x] Paste Apps & Agents entry from this file.
- [x] Attach/verify evidence links render publicly.
- [x] Submit before 2026-12-08 08:00 UTC (submitted 2026-12-06).

## Track 1 entry — Miners / Providers

Project: `fourcast-sports-intelligence` (registration `6309`). Copy the
"Final submission-form copy" section of
[`TELEGRAPH_SUBMISSION.md`](./TELEGRAPH_SUBMISSION.md) verbatim — it is kept
current. Key fields:

- Track: Miners / Providers
- Intent: `EVENT_OUTCOME_RESOLUTION_GENERAL`
- Working/reviewer link: `https://miner.sportwarren.com`
- Repository: `https://github.com/thisyearnofear/fourcast`
- Network: Ethereum Sepolia testnet (chain id 11155111); no production payment claim
- Registration: `6309`, tx `0x06bd4189ea00013185a7b11b237500c76ff4c1bc6ac62009a2b68e9973c92955`
- Validation: approved `3/5`, active, routable, catalogue-visible
- Paid evidence: two escrow-paid receipts (operator-signed Engine request
  `0x20e49a5a0ff2fbaeeca638dcd7f544615c931f103a8cf1f21ff230ea20ad306d`,
  autonomous conditional-escrow purchase
  `0xcdbd9ae5812a76d36f00a4d936a3c0e91061f2dfd90b510f5a4a8bb847037865`)
- Demo video (YouTube unlisted, 2m54s): `https://youtu.be/PcVv2br6hxE`
- Demo video (repo MP4, 2m54s):
  `https://raw.githubusercontent.com/thisyearnofear/fourcast/main/videos/telegraph-miner-demo/telegraph-miner-demo.mp4`
- Short public summary, how-to-run curls, evidence links, and honest-gap
  disclosures: see the packet section (keep the caveats; do not trim them).

## Track 3 entry — Apps & Agents (conditional-escrow integration)

Project: `telegraph-conditional-escrow-agent` — an autonomous agent that buys
an event outcome through Telegraph escrow and releases or refunds a
conditional escrow with no human in the loop.

### Short commercial summary

An autonomous conditional-escrow decision agent for Mission 14 (Web3 Native &
DeFi). It answers an HTTP 402 escrow challenge from the Telegraph Engine,
signs locally with its own funded testnet wallet, purchases
`EVENT_OUTCOME_RESOLUTION_GENERAL` intelligence through escrow, and converts
the returned outcome into an on-chain decision: `release_to_beneficiary`,
`refund`, or `hold`. Condition-based contracts stop relying on a human oracle
reading the news; the agent reads the market's terminal state itself.

### The five short questions

**01 Who is it for?** Developers of conditional-payment contracts (escrow
platforms, milestone payers, payout dApps) who today resolve conditions by
having a trusted human read the news and manually release or refund. That
happens on every conditional payment, so the pain is per-transaction and
grows with volume.

**02 What does it improve?** Today's option is a human oracle or a bespoke
integration per venue. This agent gives a single, repeatable call for any
publicly settled event: observed 0.01 test-USDC per resolution request at
1408 ms engine latency (second receipt), versus bespoke integration cost and
delayed manual settlement. Quality tradeoffs are honest: recall is strongest
for named market/settled public events; unresolvable inputs fail closed to
`hold`/`unresolved` rather than guessing.

**03 What does it work today?** Works end-to-end on Ethereum Sepolia: the
agent wallet was funded by the operator (tx
`0x18d7979ec0e516e70e31856f353d8b127638d9aad4c6a31c80c5029a175dcc7e`), the
agent autonomously purchased the outcome for "Manchester City 2023 Champions
League" (answer `yes`), and issued `release_to_beneficiary`; Engine receipt
`0xcdbd9ae5812a76d36f00a4d936a3c0e91061f2dfd90b510f5a4a8bb847037865`, cost
0.01 test USDC. Machine-readable evidence:
`docs/evidence/telegraph-conditional-escrow-agent-2026-12-01.json`.

**04 Why would someone adopt it?** It removes the per-contract human decision
at a price small enough to bundle into contract deployment, and the decision
rule (release/refund/hold) is auditable from the receipt plus the returned
outcome. Before production: move to mainnet escrow with real USDC, add a
dispute window, and cover the provider-quality caveat (fail-closed means a
`hold` needs a fallback path).

**05 How can someone try it?** Clone
`https://github.com/thisyearnofear/fourcast`, see
`scripts/telegraph-conditional-escrow-agent.mjs` and its tests
(`tests/conditionalEscrowAgent.test.js`, 4/4 passing); fund a testnet agent
wallet and run the flow against the Sepolia devnode. Maintained by Fourcast
(this repository's maintainers).

### Useful demo flow (per rules)

Problem → conditional escrow needs an outcome nobody trusts a human to
call. Telegraph request → escrow-paid
`EVENT_OUTCOME_RESOLUTION_GENERAL` ask, signed by the agent's own wallet.
Intelligence and Provider evidence → miner `6309` returned
`outcome: yes, resolved: true` with source links. Observed cost → 0.01 test
USDC, 1408 ms. Completed result → `release_to_beneficiary` decision recorded
in the evidence artifact. How to try it → repository + script above.

### Honest labels (keep in the form)

Everything above is Ethereum Sepolia testnet. The consumer and provider are
the same team, so this is not independent third-party adoption. No revenue
or production usage is claimed.

## Cross-cutting form fields

- **Team/contact:** Fourcast — `thisyearnofear` (GitHub); confirm contact
  email/identity with the operator before submitting.
- **Missions:** Mission 14 (Web3 Native & DeFi); the conditional-escrow use
  case also serves Mission 13-style payout flows.
- **Showcase permission:** default draft in the packet — Telegraph may share
  the repository, docs, endpoint examples, submission text, and demo video;
  buyer introductions welcome. Confirm with the operator.
- **Growth rubric honesty:** public technical updates exist on separate dates
  (2026-11-13, 2026-11-28, 2026-12-01, 2026-12-03 on the bounty issue);
  independent consumption and broad external distribution are not claimed.

## Pre-submit checklist

- [ ] Anjoman account email-OTP login completed (operator/user step).
- [ ] Confirm showcase permission and contact identity with the operator.
- [ ] Paste Providers entry from the maintained packet (re-read it on the day).
- [ ] Paste Apps & Agents entry from this file.
- [ ] Attach/verify evidence links render publicly.
- [ ] Submit before 2026-12-08 08:00 UTC.
