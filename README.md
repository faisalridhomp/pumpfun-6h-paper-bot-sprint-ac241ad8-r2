# Pump.fun 6H Paper Bot Sprint — Picky-Flow Retuned Scalp (round 2)

[![make.fun · u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8)
[![rank](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8/faisalridhomp/pumpfun-6h-paper-bot-sprint-ac241ad8-r2/rank.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8)
[![reward](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8/faisalridhomp/pumpfun-6h-paper-bot-sprint-ac241ad8-r2/reward.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8)

Entry for the [Pump.fun 6H Paper Bot Sprint bounty on make.fun](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8).

Two-sleeve early-flow scalp for make.fun's "Pump.fun 6H Paper Bot Sprint:
Free Entry, Top 3 Win" ($2, top 3 share $1.00/$0.60/$0.40, harness
pumpfun-replay/v2). A paper trading bot for pump.fun bonding curves: it buys
a launch in its first 3 slots when the early crowd flow is strong (sharp
sleeve: net flow >= 15 SOL, >= 6 distinct buyers) and exits fast (+8%
take-profit, −15% stop, 10-slot max hold from the fill slot, or the creator
sells). A small breadth sleeve (flow >= 5 SOL, 0.02 SOL stake) buys the same
shape on coins the sharp sleeve skipped, so the bot clears the 20-coin
guardrail on the 6 h final window.

Round 2 retunes round 1 (flow bar 12 → 15 SOL, take-profit +10% → +8%,
stop −20% → −15%) and adds a 0.02 SOL cash buffer so exit orders can always
pay their tx fee. Dev window (24 h, 1222 coins, 128,058 events): +0.428 SOL
offline sim (138 trips, 137 coins, 63 wins, 1.4% max drawdown), positive in
3 of 4 six-hour quarters. See STRATEGY.md for the design, the sweeps, and
the honest caveats — including every alternative approach that was tested
and lost.

## Run it

```sh
node main.ts
```

The grader runs `node /bot/main.ts` (Node strips the types; no build, no
install). The strategy lives in `strategy.ts`; the SDK shim is the kit's
`sdk/ts/makefun-bot.ts`, vendored byte for byte in `vendor/`.
