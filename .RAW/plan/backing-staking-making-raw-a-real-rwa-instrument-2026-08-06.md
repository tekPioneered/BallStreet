# Backing + staking: making $RAW a real RWA instrument

## What Wolfshead actually has

Read both their site and whitepaper. Their full surface is:

1. Hook tax on every swap into stablecoin
2. Treasury buys tokenised equities, buy-the-underweight rebalancing
3. Equity inventory posted to an order book for maker fees + funding
4. Two staking tiers, rewards paid in an escrowed token
5. 10:1 collateral vesting gate with slashing
6. Buyback and burn from realised yield + hard cap + slash burns
7. Live counters: TVL, treasury value, burn rate
8. A streaming log of every capture and harvest
9. A whitepaper page with the contract stack and formulas

We already have 1-5 (adapted to the real 5 bps creator fee). Missing: 6, 7, 8, and the thing none of them publish - a backing number.

## Positioning: backing and staking, nothing else

Two pillars, no third one. Everything on the page serves one of them.

**Backing** is the floor. Every trade permanently adds equity behind each token, the treasury never sells to rebalance, and burn shrinks supply. So backing per token only moves one direction. This is the number we publish and nobody else does.

**Staking** is participation. It is not a yield farm bolted on the side - it is how a holder takes a position in the treasury and gets a share of what it earns.

The hero becomes a two-sided instrument panel: backing per token on the left, your share on the right. One is the protocol's number, the other is yours.

## Making staking feel like it carries weight

This is the part that needs work, and it is mostly framing plus one honest mechanic.

- **Your position, stated in assets, not APY.** The revenue-share panel stops leading with a percentage and leads with "your stake represents $X of treasury equity". A staker is holding a slice of NVDA and SPY, not a yield number. That is the difference between this and every farm.
- **A progress spine.** The treasury has thresholds that unlock real capability: first fee batch settles, first equity purchase, order-book deployment, first distribution, DAO handover. These are shown as a milestone track with the current position marked. Staking is what moves the protocol along it, so a staker can see where the thing is and what their capital is funding next.
- **Staked share drives governance weight.** Post-handover, target weights are voted by stakers. That is stated up front, so staking is a say in what the treasury buys, not just a claim on it.
- **Time-weighted, not mercenary.** The 10:1 vesting gate already rewards people who stay. We make that explicit in the panel: your share of a distribution reflects how long you have been staked, so early and persistent stakers compound their position rather than getting diluted by capital that shows up the day before a payout.
- **Everything settles against real revenue.** If the treasury earned nothing, the panel says zero. That is what makes the non-zero number mean anything.

## Section changes

**Backing (new, section 02)**
The centrepiece. Treasury value, circulating supply, backing per token, and price versus backing. Formula visible. Honest empty state until the pool is live.

**Treasury (existing, extended)**
Each holding gains its contract address and a verify link next to target and actual weight. The claim "we own equities" becomes clickable.

**Staking (existing, reworked)**
Reframed as above: position expressed in treasury assets first, revenue second, time-weighting and governance weight stated. The calculator stays, clearly marked as a model.

**Progress (new, section 07)**
The milestone track. Where the protocol is, what unlocks next, and what staking funds.

**Supply and burn (new, folded into Specification)**
One supply ledger: fixed cap, buyback burns from surplus, slash burns from cancelled vests. This is the mechanical link from treasury growth to backing-per-token growth.

Not doing: a separate whitepaper page, a live activity feed, allocation pie charts. They add surface without adding conviction, and you have already cut that kind of thing once.

## Section order after the change

```text
    Hero            wordmark + backing / your share panel
01  Overview        what this is
02  Backing         the number and the formula
03  The loop        how a trade becomes backing and yield
04  Treasury        holdings, weights, verifiable addresses
05  Staking         your position in the treasury, revenue share
06  Vesting gate    10:1 collateral, slashing
07  Progress        milestone track, what staking moves
08  Specification   parameters, supply and burn ledger
09  Disclosure      risks
```

## Honesty rules kept

No invented numbers. Backing, reserves and burn ship as empty states that print their data source and formula, and fill from chain reads once the pool is live. The staking calculator stays labelled a model with assumptions printed.

## Technical notes

- New components: `BackingPanel`, `ProgressTrack`, `SupplyLedger`, plus a `verify` column added to `TreasuryMatrix`. All presentation-only, reusing the existing hairline and `Reveal` system with a shared pending state.
- `SiteNav` renumbered to 01-09.
- No backend. Each panel takes props, so deployed contracts later swap in one data source without layout rework.
