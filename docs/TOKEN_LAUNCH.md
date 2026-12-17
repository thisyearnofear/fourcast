# Token launch — positioning, evidence, and sequencing

Written 2026-11-27. Status: **strategy research, nothing launched, no venue chosen.**

This doc records what the launchpad evidence actually says, what a Fourcast
token would have to be to survive it, and the sequencing decision: **mature
first, launch later**. It is not a plan — if this lane activates, the plan
goes into `EXECUTION_PLAN.md` per the docs rules.

---

## Why this doc exists

A launchpad (v4.fun, by Canopy Finance, on Robinhood Chain) is offering
$1,000 plus marketing support to vetted teams. That prompted the question,
but the conclusions below are venue-independent: they are about what makes
any agent token survive, drawn from how comparable tokens actually performed.

The user decision (2026-11-27): **slow with high-quality direction and
maturation** — the Canopy hype window is explicitly not the driver.

---

## What the comparables teach

| Comparable | Model | Outcome / lesson |
|---|---|---|
| **AIXBT** (Virtuals) | Access token: hold-to-unlock terminal. No yield, no buyback, cash subscription alternative | Down ~98% from highs despite a real product and ~410k holders. Pure access-gating fails because the product doesn't *need* the token. Never offer a cash substitute. |
| **Believe / LAUNCHCOIN** | 50/50 creator–platform fee split, daily payouts | Fee flow alone doesn't prevent death: ~90% of ICM tokens fail to hold value past launch week. |
| **VIRTUAL** | Token required to create/bond agents — a usage loop | Best-in-class: the token is load-bearing in the mechanism, not bolted on. |
| **HYPE (Hyperliquid)** | Revenue-funded systematic buyback | The gold standard: real cash flow mechanically converted to bid. |
| **io.net ($IO)** | Revenue share + staking APY overhaul | Revenue-linked staking pulls liquidity off market. |

**The synthesis:** a token survives when it is (a) the only way to access the
thing — no cash substitute, (b) mechanically tied to real cash flow — buyback
or burn, not promises, and (c) attached to something people check daily.
Integrity and auditability are *retention* features. Attention markets pay
for drama, participation, and novelty of mechanism. Robustness is necessary
but not sufficient.

---

## The positioning synthesis

Three layers, in order of importance:

1. **Robustness is the floor** — the receipt chain, calibration curve, and
   signing-layer mandate enforcement already exist. They make everything else
   credible but win no attention by themselves.
2. **The death stake is the hook** — the agent pre-commits, immutably, to a
   survival condition: if trailing calibration is below a published threshold
   at a set date, the operation unwinds into a terminal buyback-and-burn and
   shuts down. *"If it's wrong, it dies"* is one sentence, mechanically real,
   and only possible because the verdict is unfakeable. An unverifiable agent
   making this promise would be marketing noise; a receipt-chained one makes
   it fact. Attention markets price deadlines, death stakes, and public
   scoreboards — this is all three.
3. **The character is the daily show** — every AI trading voice in crypto
   deletes bad calls. This one is cryptographically incapable of it. The
   agent publishes commitments, doubts, losses, and self-grades daily; the
   receipts are the script of a serialized drama, not an audit archive.

### Death stake design — the honest constraints

- **Burn, never distribution.** "Holders get paid when X" is where securities
  analysis begins. A burn is deflationary mechanics; a distribution is a
  dividend. The mechanism must do the former only.
- **Do not fix the threshold in advance.** Brier calibration at small sample
  sizes is mostly variance: over 90 days a skilled agent can post a losing
  stretch and a bad one can get lucky. Hardwiring a kill switch to noise
  executes good agents on unlucky quarters. Instead: commit publicly to the
  *framework* now, and set the kill threshold once the variance data exists —
  at the 5th percentile of what pure noise produces, so survival requires
  demonstrated skill. This is more credible, not less, because the commitment
  framework is itself timestamped and cannot be tuned retroactively.
- **One-sentence test.** If the mechanism can't be tweeted in one sentence it
  doesn't exist as marketing. Performance-linked fee scaling fails this test;
  "if it's wrong, it dies" passes.

### Rejected or deferred shapes

- **Inverse-scaling buyback by calibration score** (failure pays holders) —
  mechanically interesting, untweetable. Deferred.
- **Crowd-as-counterparty** — the community's aggregate prediction is visible
  and the agent trades only where it disagrees; holders become the control
  group of a live experiment. Best long-term retention mechanic identified,
  but it is a build, not a launch feature. Post-launch roadmap.
- **Access-token model** (hold-to-unlock) — the AIXBT failure mode. Rejected.

---

## Numbers model (venue-agnostic, using v4.fun mechanics as the concrete case)

v4.fun mechanics as documented: 1B fixed supply, entire supply locked
single-sided into a Uniswap v4 pool at launch, no bonding curve, creator fee
0–5% chosen at launch and **immutable thereafter**, platform fee 0.5%.

### Fee choice — one-shot decision

Recommended: **3%**. 1% never spins the flywheel; 4–5% repels the larger,
longer-horizon traders the story needs. Because the hook takes fees from the
ETH leg, the fee is invisible in the token price itself.

### Fee split (hook-enforced, immutable)

```
50% → agent bankroll (trading capital)
30% → programmatic weekly buyback-and-burn   ← 0.9% of all volume is mechanical bid
20% → operations
```

### Volume scenarios

Assumes ~$5k/mo ops floor and ~8%/mo capacity-constrained edge on deployed
bankroll:

| Scenario | Daily volume | Monthly fees | Bankroll at 6 mo | Trading profit (mo 6) | Verdict |
|---|---|---|---|---|---|
| Dead token | $2k | $1.8k | ~$5k | ~$400 | the 90% outcome |
| Surviving | $25k | $22.5k | ~$65k | ~$5.2k | breakeven |
| Healthy | $75k | $67.5k | ~$200k | ~$16k | self-reinforcing |
| Flagship | $200k+ | $180k | ~$540k | ~$43k | top token on venue |

Reference point: v4.fun's lifetime average is roughly $19k volume *per token
total* — the median launch never approaches breakeven. Volume comes from the
daily graded-calls content engine, not the fee story. Prediction-market edge
is capacity-limited: overflow bankroll routes to additional buybacks rather
than forced bad trades.

### Launch parameters

- **Starting market cap: $80k–$150k.** The zone where early buyers can
  realistically 5–10x (cf. Believe's $100k graduation). Higher reads as
  overpriced; far lower reads as no-confidence.
- **Creator first buy: 2–4% of supply**, wallet published. The operator's
  upside is the fee stream, not the bag — stated publicly at launch.
- **Launch from a fresh dedicated wallet** — on v4.fun, everything a wallet
  has ever launched inherits its vetting status.

---

## Sequencing — the decision that matters most

The evidence is unambiguous that order of operations determines outcome:

```
audience → reputation → token      (survives)
token → audience → reputation      (the 90% failure mode)
```

The track record is the product, and it compounds with time. A token launched
with 90 days of notarized, graded calls behind it is categorically different
from one launched with a promise to start keeping score — that proof cannot
be manufactured retroactively.

Therefore:

1. **Now:** the daily public commitment-and-grading loop with the character
   voice. Platform-independent, free, compounding. This work improves the
   project whether or not any token ever launches.
2. **Parallel:** accumulate enough resolved predictions to understand the
   agent's variance profile — prerequisite data for the death-stake threshold
   *and* the strongest possible pitch artifact.
3. **In 6–10 weeks** (earliest): evaluate launch — venue chosen on evidence,
   not hype windows. Costs the current Canopy attention cycle; accepted
   deliberately (see Decision Log, 2026-11-27).

---

## Venue notes — v4.fun / Canopy (as of 2026-11-27)

Facts, not endorsements. Re-verify everything before relying on it; this is a
fast-moving, anonymous-team platform.

- v4.fun: token launchpad on Robinhood Chain (+ Solana), operated by Canopy
  Finance (anonymous team, no published audits as of this writing, platform
  live since ~Aug 2026; ~$7.5M lifetime volume across ~385 tokens as of
  Sept 2026 per HoodScan). 100% of the 0.5% platform fee buys back and burns
  their token $CNPY.
- Offer on the table (posted Nov 25–27): $1,000 per approved vetted team plus
  marketing/PR support. Terms unstated — if this lane activates, get payment
  timing, contingencies, and marketing commitments **in writing** before
  relying on any of it.
- Vetted lane application: 7 questions (who you are, what you're building,
  launch wallet), hand-reviewed, followed by a call.
- **Key open verification:** their programmable-markets product (custom v4
  hooks — the substrate our fee-split and death-stake enforcement needs) was
  listed as "available soon" at research time. If programmable launches are
  not live, the differentiating mechanics have no enforcement substrate there.
  Confirm before any commitment.
- Robinhood Chain narrative context: AI agents and tokenized-stock utility
  plays are the chain's leading categories; "Robinhood" branding refers to
  the L2, not endorsement by Robinhood the company.

If a launch happens anywhere, the leverage position improves with maturation:
arriving with a public track record makes Fourcast the party being chosen,
not applicant #40 asking for $1k.

---

## Relationship to lenitnes

The lenitnes project (`~/Dev/products/lenitnes`) is the same instrument — pre-registered
judgment, publicly graded — applied to software-change and market signals,
with verdicts notarized on Hedera HCS. Under this strategy it is the
**research desk**: the content engine producing a daily stream of graded,
timestamped calls, while the markets desk trades. One brand, one token (if
any) — fragmenting attention across multiple launches is how all of them die.

---

## What we are not doing

- Not launching a token first and building credibility after — that ordering
  is the documented failure mode
- Not launching multiple tokens or fragmenting the brand
- Not an access token with a cash substitute — the AIXBT lesson
- Not promising revenue share or distributions — burn mechanics only
- Not rushing to catch a launchpad's marketing cycle
