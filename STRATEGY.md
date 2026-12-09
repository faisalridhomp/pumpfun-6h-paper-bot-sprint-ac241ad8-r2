# Pump.fun 6H Paper Bot Sprint — Paper Bot (picky-flow retuned scalp, round 2)

Competition: `u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8`
($2 pot, top 3 share $1.00 / $0.60 / $0.40, harness pumpfun-replay/v2).
Window opened 2026-12-08T05:40:30Z; deadline 2026-12-09T05:45:00Z.
Final scoring on a NEW 6-hour window collected after the deadline.
Entry is FREE (entryFeeUsd null) — never pay any fee.
Round 1: submission 01a25465-089b-74c7-87ca-850a887f4ced, rank 380/1762,
net +0.3695 SOL — outside the top-100 floor, so round 2 is a REBUILD.

## Diagnosis (written before building — the rebuild follows from it)

Round 1's exact weakness, from the live leaderboard (2026-12-09 ~07:30 WIB,
1762 entries, 864 positive):
- Ours: +0.3695 SOL, 274 fills, 137 coins, win 45%, dd 1.5%, 90%
  interval −0.123..+0.859 SOL. Rank 380; top-100 cutoff is +2.59 SOL (7x
  ours); top 3 is +57.8 SOL.
- The winners do NOT scalp the first pop. Their titles name the mechanism:
  "pyramid", "pre-graduation harvest", "pipelined adds", "spend cap 7 SOL",
  "flushed-bundle surge". #1: +78.15 SOL, 969 fills, 143 coins, return
  7.81, dd 0.219, 90% low +30.2 SOL (broad-based, not tail-driven).
- Round 1's flaw is sizing, not the entry: its positions are tiny
  (0.01–0.05 SOL — the 1% depth cap at reserve 0.3–5 SOL) and it sells
  everything at +10%, so even a 14.7x runner pays ~0.03 SOL.

But the rebuild could NOT copy the winners' mechanism — the data kills it:
- 27 of the 35 graduating coins complete in a SINGLE slot (bundle buys
  take reserve 0→85 in one slot). A buy decided that batch fills 2 slots
  later, after completion, and is rejected `token_complete`. They are
  untradable. Only 7 graduates are tradable (span 100–2205 slots).
- 46 coins reach ≥10x, 80 reach ≥5x, but the median coin's max multiple is
  only 1.24x, and from reserve 20 the END multiple median is 0.55x — most
  coins crash 45%+ after peaking. Holding or adding into strength means
  buying local tops.
- Verified by sweep (offline replay sim, validated: it reproduces round 1
  at +0.379 vs the server's +0.370): pyramid adds −1.5 to −5.9 SOL,
  mature-momentum entries −2.9 to −9.9, reserve-20 crossing entries −3.7
  to −9.9, fast-crossing entries −1.5 to −7.5, riding-half partial TP
  −0.17 to +0.05. Every "hold longer / add more" design loses, some with
  drawdown 0.98 (guardrail is 0.50) and a cash-starvation deadlock: a bot
  that spends its last lamports cannot pay the tx fee on its exit orders
  and locks its positions open (trading stopped after half the window).

Conclusion: on this dataset the fast scalp is the only positive edge, so
round 2 sharpens it instead of submitting a different mechanism that the
data says loses. The changes are sizing + exits, both sweep-measured.

## Strategy

Two sleeves of one validated edge, tuned on the full 24 h dev window
(1222 mints, 126,801 trades, slots 464338663–464741876, 2026-11-02 →
2026-11-03). A leg ships only if its sweep is net-positive on the whole
window. This is the SAME dev dataset (sha256 `b661ceee…`) as round 1, so
every number below is directly comparable.

### Leg A — SHARP SCALP (on): buy the crowd's first rush, exit in 10 slots

Entry, only in a coin's first slots after creation (age 0–3: the creation
slot plus the next three):

- real SOL reserve in [0.3, 30] SOL
- creator bought 0–2.5 SOL in the launch slot (skin in the game, not a whale)
- at least 6 distinct non-dev wallets bought, at most 100
- net flow over the last 10 slots >= 15 SOL (round 1: 12 — see below)
- no dev sell yet, sells <= buys
- runup since creation not yet explosive

Size: 0.3 SOL target, depth-scaled by the harness 1%-of-real-reserve cap
(97% of the cap). Exits: +8% take profit, −15% stop loss, 10-slot max hold
**counted from the fill slot**, or the creator sells. One position per coin,
max 5 open, max 16 orders per batch, gross exposure cap 5 SOL.

### Leg A2 — BREADTH SLEEVE (on): the same filter, looser and smaller

Same entry filter with flow >= 5 SOL and 0.02 SOL stake, on coins the sharp
sleeve did not take; same exits. Its only job is guardrail breadth: the
final window is 6 h, a quarter of the 24 h dev window, so a sharp-only bot
(47 trips / 24 h → ~12 expected coins in 6 h) risks trading fewer than the
20 distinct coins the guardrail demands. Measured cost of the insurance:
sharp-only +0.479 vs two-sleeve +0.400 at round-1 params.

### What changed vs round 1 (all three are sweep results)

1. **Sharp bar 12 → 15 SOL.** Coins with flow 12–15 SOL no longer get the
   0.3 SOL sharp stake; they fall to the 0.02 SOL breadth sleeve — a 15x
   sizing cut on the weakest sharp signals. Same 137 trips, same 63 wins,
   net +0.428 vs +0.379, positive in 3 of 4 quarters (round 1: 2 of 4).
2. **Take profit +10% → +8%, stop loss −20% → −15%.** The profit is the
   quick first pop; taking it sooner and cutting losers sooner both test
   better (TP8/SL15: +0.428; TP10/SL20: +0.379; TP15/SL20: +0.332).
3. **Cash buffer 0.02 SOL.** Buys must leave ≥ 0.02 SOL free, so exit
   orders can always pay their tx fee. (The deadlock found in the pyramid
   sweeps: cash < 105k lamports = no exit possible, positions locked.)

Two implementation details that mattered more than any parameter:

1. **The hold clock starts at the fill, not the order.** The harness fills 2
   slots after the decision. Counting maxHold from the order cut winners off
   2 slots early.
2. **No probe trades.** Each probe loses ~0.000457 SOL (the round trip is
   all fees). The two sleeves produce a trip on every coin they touch.

## Backtest (dev window, full 128,058-event dataset)

Offline replay sim (kit's own sim port; validated: reproduces round 1 at
+0.379 vs the server's +0.370, same 137 trips / 63 wins):

| Configuration | Net PnL | Trips | Wins | Max DD | Quarters (6h each) |
|---|---|---|---|---|---|
| **Shipped: flow 15, TP +8%, SL −15%** | **+0.428 SOL** | 138 | 63 (46%) | 0.014 | −0.009 / +0.025 / +0.300 / +0.113 |
| Round 1 params (flow 12, TP +10%, SL −20%) | +0.379 SOL | 138 | 63 (46%) | 0.015 | −0.009 / −0.016 / +0.383 / +0.021 |
| Flow 15, TP +10%, SL −20% | +0.418 SOL | 138 | 63 | 0.014 | −0.009 / +0.025 / +0.295 / +0.107 |
| Flow 18 | +0.404 SOL | 138 | 63 | 0.015 | −0.025 / −0.011 / +0.319 / +0.121 |
| Flow 20 | +0.302 SOL | 138 | 63 | 0.015 | −0.025 / −0.011 / +0.217 / +0.121 |
| TP +15% (flow 12) | +0.332 SOL | 138 | 61 | 0.016 | — |
| Hold 15 slots (flow 12) | +0.173 SOL | 138 | 64 | 0.028 | — |
| Hold 20 slots (flow 12) | +0.205 SOL | 138 | 65 | 0.030 | — |

Guardrails: 138 round trips across 137 distinct coins, max drawdown 1.4%
(limit 50%). Fees: ~2.7% a round trip (95 + 30 bps curve + 105k lamports
tx per order) — already included in every number above.

Honest caveats: the edge is still small (+0.43 on dev vs the +2.59 top-100
cutoff) and quarter-loaded (Q3 carries +0.30 of it). The final window is
fresh 6 h data; the realised score is a draw around the edge, not a
guarantee. The winners' +40–78 SOL mechanism was not reproduced — the
sweeps say their pyramid/harvest shape loses on this dev window, and
submitting a losing design is forbidden, so round 2 ships the best
positive design the data supports.

## Sweep findings (what was tried, what the numbers said)

- **Pyramid adds into strength: LOSE.** Add step +25%/+10%, spend cap
  2–5 SOL, on the early entry: −1.5 to −5.9 SOL, dd up to 0.99. Adds buy
  local tops; losers bleed 40–70% before any slow exit fires.
- **Mature-momentum entries: LOSE.** Age ≥50, reserve 3–50, price ≥1.5x
  creation, 100-slot return ≥10%, flow ≥2: −2.9 to −9.9 SOL. Momentum
  entries buy the top; END multiple from reserve 10 is 0.55x median.
- **Reserve-20 crossing entries: LOSE.** Every coin crossing 20 SOL:
  −3.7 to −9.9 SOL. The earlier +52 SOL pure-data estimate was a mirage:
  it counted the 28 untradable single-slot graduates at 14.7x; excluding
  them the same rule is −12.8 SOL.
- **Fast-crossing entries: LOSE.** Cross 20 fast (age ≤20, 10→20 ≤15
  slots, ≤2 sells/100 slots, flow ≥15): −1.5 to −7.5 SOL, best −0.07
  with R1-style fast exits. 39 coins, 18% win rate — the filter is real
  (winners cross faster with fewer sells) but the exits cannot capture it.
- **Riding half past the take-profit: LOSES.** Sell 50% at +10%, ride 50%
  with trailing stop / harvest / wide stop: −0.17 to +0.05 SOL. The riding
  half never catches a big runner from the early entry universe (top riding
  trip +0.16 vs round 1's +0.17) — it just gives back the banked gains.
- **Cash-starvation deadlock (new finding):** a bot that deploys its last
  lamports cannot pay exit tx fees and locks positions open. Fixed with
  the 0.02 SOL cash buffer in this round.

## Why this can beat the live leaderboard (round 1 rank 380)

1. It is round 1's edge, sharpened: +0.428 vs +0.379 on the same data,
   positive in 3 of 4 quarters instead of 2, same 1.4% drawdown.
2. The final window is fresh data — dev-board ranks do not transfer. A bot
   that is positive in 3 of 4 six-hour slices and never blows up (dd 1.4%)
   has a better shot at a positive final score than a bot whose dev score
   rides on one quarter.
3. The prize needs net PnL > 0 only, and THREE places pay. Most entries on
   this template are negative (896 of 1762 scored entries are negative);
   a solidly positive, low-drawdown bot that clears the guardrail with
   margin is competitive for a paid place even if it is not #1 on dev.

Why ours might NOT win (stated plainly): the edge is small (+0.43 vs the
+2.59 top-100 cutoff on dev) and quarter-loaded; a Q1-like final window
loses. The honest win case is a Q3/Q4-like window — 2-in-4 on the dev
evidence, better than round 1's 1-in-4.

## Guardrails

The run needs >= 20 distinct coins with a >= 0.01 SOL round trip (the
competition sets min_fills: 0, so there is no fills target) and max
drawdown <= 50%. The two sleeves produce 138 trips across 137 coins with
1.4% drawdown — no probes, no order splitting, nothing artificial.

## Ideas tested and rejected (do not re-try without new evidence)

- **Pyramid / adds / riding / holding longer:** all tested, all lose
  (numbers above). The dataset punishes size into strength.
- **Momentum / late-curve / runner legs:** momentum pilot −9.38 SOL on
  this window; late/survivor leg −1.04 to −1.64 (round 1).
- **Reversion / dip buying:** pilot −3.89 SOL. Coins that fall 30%+ usually
  keep falling to zero.
- **Ladder exits, tight exits, flow-stall exits, probes:** all tested,
  all lose.
- **Creator-exit momentum:** loses at two parameter settings. OFF.

## Ring-fence

`breadthMaxConcurrent: 2` — the breadth sleeve may hold at most 2 positions
at once (held + pending this batch), so it can never occupy all 5 harness
slots and block a later sharp entry. Verified zero-cost on dev: identical
numbers at cap 1/2/3 vs no cap (round 1).

## Determinism

No clock, no randomness, no I/O. Iteration only over insertion-ordered
maps (held positions sorted by mint). Two graded executions produce
byte-identical action logs, as the harness requires.

## Files

- `main.ts` — entrypoint: `runBot(createStrategy(DEFAULT_PARAMS))`.
- `strategy.ts` — the whole strategy (sharp + breadth + creator-exit legs,
  sizing, exits). Own code, written fresh for this round.
- `vendor/makefun-bot.ts` — the kit's SDK shim, copied byte for byte from
  this competition's fresh kit (sha256 `4e243d4a…`, matches kit.json).
