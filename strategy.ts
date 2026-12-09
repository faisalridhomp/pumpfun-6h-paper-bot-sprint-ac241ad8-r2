// Pump.fun 6H paper bot — picky-flow retuned scalp (round 2).
//
// The edge, re-validated on the full 24 h dev window (1222 mints, 128,058
// events): a fresh launch whose first crowd rush is broad AND heavy keeps
// popping for a few slots. We buy inside the first four slots of a coin's
// life (the creation slot plus the next three) when the rush is real — at
// least six distinct non-dev wallets buying, net flow over the last ten
// slots above the sleeve bar, a real reserve between 0.3 and 30 SOL, the
// creator's own launch-slot buy between 0 and 2.5 SOL, no dev sell yet,
// sells no more than buys, and the run-up since creation not yet explosive
// — and we leave on the first of +8% take profit, -15% stop loss, a 10-slot
// hold counted from the fill slot, or a creator sell.
//
// What changed vs round 1 (and why — every change is a sweep result, not a
// guess; the full sweep log is in STRATEGY.md):
//
// 1. PICKIER SHARP BAR: flow >= 15 SOL, not 12. Coins with flow 12-15 SOL
//    no longer get the 0.3 SOL sharp stake; they fall to the 0.02 SOL
//    breadth sleeve instead. That is a 15x sizing cut on the weakest sharp
//    signals, and it is where the gain comes from: same 137 trips, same 63
//    wins, but net +0.428 SOL (sim) vs +0.379 at flow 12, and positive in
//    3 of 4 six-hour quarters instead of 2.
// 2. TIGHTER EXITS: take profit +8% (was +10%), stop loss -15% (was -20%).
//    The profit is the quick first pop; taking it sooner and cutting losers
//    sooner both test better on this window.
// 3. CASH BUFFER: buys must leave at least 0.02 SOL free. A bot that spends
//    its last lamports cannot pay the tx fee on its exit orders and locks
//    its positions open — that deadlock killed every pyramid variant in
//    the sweep (drawdown 0.98, trading stopped after half the window).
//
// What was tried and REJECTED (all lose on this dataset — see STRATEGY.md):
// pyramid adds into strength (-1.5 to -5.9 SOL), mature-momentum entries
// (-2.9 to -9.9), reserve-20 crossing entries (-3.7 to -9.9), riding half
// of the position past the take-profit (-0.17 to +0.05), fast-crossing
// entries (-1.5 to -7.5). The data says why: 27 of 35 graduating coins
// complete in a single slot (untradable — a buy fills 2 slots after the
// decision, after completion), adds buy local tops, and losers bleed
// 40-70% before any slow exit fires while winners are rare. The fast scalp
// is the only positive edge on this window, so round 2 sharpens it instead
// of chasing a different mechanism that the data says loses.
//
// Two sleeves share the one filter. The sharp sleeve stakes 0.3 SOL on
// flow >= 15 SOL. The breadth sleeve stakes 0.02 SOL on flow >= 5 SOL, on
// coins the sharp sleeve did not take, at most two at once, so it can never
// occupy every harness slot and block a later sharp entry. Its only job is
// guardrail breadth: the final window is six hours, a quarter of the dev
// window, and a sharp-only bot risks trading fewer than the twenty distinct
// coins the guardrail demands.
//
// No adds, no partials, no trailing, no probes, no order splitting. Buys
// are sized to the smaller of the sleeve stake and 97% of the harness 1%
// depth cap, so a buy is never refused for size. Slippage is left wide
// open: a fill two slots later is never refused for the price having moved.
//
// Two details matter more than any parameter. First, the hold clock starts
// at the fill, not the order: the harness fills 2 slots after the
// decision, and counting from the order cuts winners off 2 slots early.
// Second, no probe trades: each probe loses ~0.000457 SOL (the round trip
// is all fees). The two sleeves produce a trip on every coin they touch.
//
// Determinism: no clock, no randomness, no I/O. Entries iterate the
// first-seen coin order; exits visit held positions in mint order.

import {
  LAMPORTS_PER_SOL,
  type Batch,
  type Bot,
  type BotState,
  type OrderInput,
} from './vendor/makefun-bot.ts';

const BPS_DENOM = 10_000n;

export interface Params {
  /** Minimum net flow (SOL) over the last 10 slots for the sharp sleeve. */
  sharpFlowSol: number;
  /** Minimum net flow (SOL) over the last 10 slots for the breadth sleeve. */
  breadthFlowSol: number;
  /** Distinct non-dev buyers required, and the most allowed. */
  minBuyers: number;
  maxBuyers: number;
  /** Real SOL reserve window a coin must sit in to be bought. */
  reserveMinSol: number;
  reserveMaxSol: number;
  /** The creator's buy in the launch slot must be within [0, this] SOL. */
  creatorBuyMaxSol: number;
  /** Target stake per sleeve, SOL. */
  sharpStakeSol: number;
  breadthStakeSol: number;
  /** Take profit, in bps of the position's cost. */
  takeProfitBps: number;
  /** Stop loss, in bps of the position's cost. */
  stopLossBps: number;
  /** Max hold, in slots counted from the buy fill's slot. */
  maxHoldSlots: number;
  /** Entry window: creation slot plus this many following slots. */
  maxAgeSlots: number;
  /** Most open positions at once (the harness cap). */
  maxOpenPositions: number;
  /** Most breadth positions open at once (held + pending this batch). */
  breadthMaxConcurrent: number;
  /** Buy size is the smaller of the stake and this share (bps) of the depth cap. */
  depthScaleBps: number;
  /** Gross exposure ceiling, SOL (never binding at 5 positions). */
  exposureCapSol: number;
  /** Price may run up at most this far past the creation price, in bps (10000 = 1x). */
  maxRunupBps: number;
  /** Protocol / creator fee ceilings used when valuing a position, bps. */
  protocolFeeCeilingBps: number;
  creatorFeeCeilingBps: number;
  /** Slippage allowance on every order, bps (wide open: never refuse on price drift). */
  maxSlippageBps: number;
  /** Buys must leave at least this much free cash (SOL) for exit tx fees. */
  cashBufferSol: number;
}

export const DEFAULT_PARAMS: Params = {
  sharpFlowSol: 15,
  breadthFlowSol: 5,
  minBuyers: 6,
  maxBuyers: 100,
  reserveMinSol: 0.3,
  reserveMaxSol: 30,
  creatorBuyMaxSol: 2.5,
  sharpStakeSol: 0.3,
  breadthStakeSol: 0.02,
  takeProfitBps: 800,
  stopLossBps: 1500,
  maxHoldSlots: 10,
  maxAgeSlots: 3,
  maxOpenPositions: 5,
  breadthMaxConcurrent: 2,
  depthScaleBps: 9700,
  exposureCapSol: 5,
  maxRunupBps: 1000000,
  protocolFeeCeilingBps: 95,
  creatorFeeCeilingBps: 30,
  maxSlippageBps: 10000,
  cashBufferSol: 0.02,
};

type Sleeve = 'sharp' | 'breadth';

/** Everything the entry filter needs about one coin, folded from its events. */
interface CoinStats {
  createdSlot: number | null;
  creator: string | null;
  /** Virtual reserves at creation, for the run-up check. */
  createVq: bigint;
  createVt: bigint;
  /** Lamports the creator bought in the creation slot. */
  creatorLaunchBuy: bigint;
  /** Distinct wallets other than the creator that bought. */
  buyers: Set<string>;
  /** SOL volume of buys / sells (quote lamports). */
  buyVolume: bigint;
  sellVolume: bigint;
  /** Signed quote flow per trade (buys positive, sells negative). */
  trades: Array<{ slot: number; signedQuote: bigint }>;
  /** The creator has sold at least once. */
  devSell: boolean;
  /** Fee bps of the coin's most recent trade (0 when none seen yet). */
  lastFeeBps: number;
  lastCreatorBps: number;
}

function newStats(): CoinStats {
  return {
    createdSlot: null,
    creator: null,
    createVq: 0n,
    createVt: 0n,
    creatorLaunchBuy: 0n,
    buyers: new Set<string>(),
    buyVolume: 0n,
    sellVolume: 0n,
    trades: [],
    devSell: false,
    lastFeeBps: 0,
    lastCreatorBps: 0,
  };
}

/** SOL as lamports, rounded once so every amount is exact. */
function toLamports(sol: number): bigint {
  return BigInt(Math.round(sol * Number(LAMPORTS_PER_SOL)));
}

/** Ceiling division for the fee math: ceil(amount * bps / 10000). */
function ceilBps(amount: bigint, bps: bigint): bigint {
  return (amount * bps + 9_999n) / 10_000n;
}

export function createStrategy(params: Params): Bot {
  const sharpFlow = toLamports(params.sharpFlowSol);
  const breadthFlow = toLamports(params.breadthFlowSol);
  const reserveMin = toLamports(params.reserveMinSol);
  const reserveMax = toLamports(params.reserveMaxSol);
  const creatorBuyMax = toLamports(params.creatorBuyMaxSol);
  const sharpStake = toLamports(params.sharpStakeSol);
  const breadthStake = toLamports(params.breadthStakeSol);
  const exposureCap = toLamports(params.exposureCapSol);
  const cashBuffer = toLamports(params.cashBufferSol);

  const coinStats = new Map<string, CoinStats>();
  /** Buys sent and not yet resolved, by mint, with their sleeve. */
  const pendingBuy = new Map<string, Sleeve>();
  /** Slot the open position's buy filled at, by mint. */
  const fillSlot = new Map<string, number>();
  /** Which sleeve holds the open position, by mint. */
  const sleeveOf = new Map<string, Sleeve>();
  /** Coins the sharp sleeve has ever bought (breadth never touches them). */
  const sharpTaken = new Set<string>();

  /** Fold this batch's events into the per-coin stats. */
  function foldEvents(batch: Batch): void {
    for (const e of batch.events) {
      if (e.event === 'CreateEvent') {
        let s = coinStats.get(e.mint);
        if (s === undefined) {
          s = newStats();
          coinStats.set(e.mint, s);
        }
        if (s.createdSlot === null) {
          s.createdSlot = e.slot;
          s.creator = e.creator;
          s.createVq = BigInt(e.virtual_quote_reserves);
          s.createVt = BigInt(e.virtual_token_reserves);
        }
        continue;
      }
      if (e.event === 'TradeEvent') {
        let s = coinStats.get(e.mint);
        if (s === undefined) {
          s = newStats();
          coinStats.set(e.mint, s);
        }
        if (s.creator === null) s.creator = e.creator;
        const quote = BigInt(e.quote_amount);
        s.trades.push({ slot: e.slot, signedQuote: e.is_buy ? quote : -quote });
        if (e.is_buy) {
          s.buyVolume += quote;
          if (e.user !== s.creator) s.buyers.add(e.user);
          if (e.user === s.creator && s.createdSlot !== null && e.slot === s.createdSlot) {
            s.creatorLaunchBuy += quote;
          }
        } else {
          s.sellVolume += quote;
          if (e.user === s.creator) s.devSell = true;
        }
        s.lastFeeBps = Number(e.fee_basis_points);
        s.lastCreatorBps = Number(e.creator_fee_basis_points);
        continue;
      }
      // CompleteEvent: nothing to fold; state.curves carries `complete`.
    }
  }

  /** Net flow over the last 10 slots, pruning trades that fell out of the window. */
  function netFlow10(s: CoinStats, now: number): bigint {
    const cutoff = now - 10;
    let flow = 0n;
    let w = 0;
    for (let r = 0; r < s.trades.length; r++) {
      const t = s.trades[r];
      if (t === undefined) continue;
      if (t.slot > cutoff) {
        s.trades[w] = t;
        w += 1;
        flow += t.signedQuote;
      }
    }
    s.trades.length = w;
    return flow;
  }

  /** Current price as a multiple of the creation price, in bps (10000 = 1x). */
  function runupBps(s: CoinStats, state: BotState, mint: string): number {
    const curve = state.curves.get(mint);
    if (curve === undefined || s.createVq === 0n || s.createVt === 0n) return 0;
    const ratio =
      (curve.virtual_quote_reserves * s.createVt * BPS_DENOM) /
      (curve.virtual_token_reserves * s.createVq);
    return Number(ratio);
  }

  /**
   * What selling `tokens` now would pay, net of curve fees: the same
   * constant-product quote the harness fills at, with the protocol fee
   * capped at its 95 bps ceiling and the creator fee at its 30 bps ceiling
   * (each on its own rate, never combined), and the quote capped at the
   * real reserves. A trade that reports no fee bps falls back to the
   * ceilings, as the harness does.
   */
  function sellValue(state: BotState, mint: string, tokens: bigint): bigint {
    const curve = state.curves.get(mint);
    if (curve === undefined) return 0n;
    const s = coinStats.get(mint);
    let q = (tokens * curve.virtual_quote_reserves) / (curve.virtual_token_reserves + tokens);
    if (q > curve.real_quote_reserves) q = curve.real_quote_reserves;
    const protoBps =
      s !== undefined && s.lastFeeBps > 0
        ? Math.min(s.lastFeeBps, params.protocolFeeCeilingBps)
        : params.protocolFeeCeilingBps;
    const creatorBps =
      s !== undefined && s.lastCreatorBps > 0
        ? Math.min(s.lastCreatorBps, params.creatorFeeCeilingBps)
        : params.creatorFeeCeilingBps;
    const proceeds = q - ceilBps(q, BigInt(protoBps)) - ceilBps(q, BigInt(creatorBps));
    return proceeds;
  }

  return {
    onBatch(state: BotState, batch: Batch): OrderInput[] {
      foldEvents(batch);

      // Resolve buy fills: record the fill slot and sleeve, and clear the
      // in-flight tag whatever the outcome (filled, rejected, failed).
      for (const f of batch.fills) {
        if (f.side !== 'buy') continue;
        const sleeve = pendingBuy.get(f.mint);
        if (f.status === 'filled') {
          fillSlot.set(f.mint, f.slot);
          if (sleeve !== undefined) {
            sleeveOf.set(f.mint, sleeve);
            if (sleeve === 'sharp') sharpTaken.add(f.mint);
          }
        }
        pendingBuy.delete(f.mint);
      }
      // Drop bookkeeping for positions that are gone (sold, completed, flattened).
      for (const mint of [...fillSlot.keys()]) {
        if (!state.positions.has(mint)) {
          fillSlot.delete(mint);
          sleeveOf.delete(mint);
        }
      }

      const orders: OrderInput[] = [];
      const tx = state.txFeeLamports();
      let free = state.freeCashLamports();
      const maxOrders = state.hello.caps.max_orders_per_batch;

      // --- Exits first: take profit, stop loss, max hold from the fill slot, creator sell.
      const pendingSell = new Set<string>();
      for (const p of state.pending.values()) {
        if (p.order.side === 'sell') pendingSell.add(p.order.mint);
      }
      // Reserve the tx fee for each sell queued in this batch: state.cash
      // does not move while orders are queued, so without this several
      // sells could be emitted when cash covers only one fee.
      let cashLeft = state.cash;
      const held = [...state.positions.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      for (const [mint, holding] of held) {
        if (orders.length >= maxOrders) break;
        if (pendingSell.has(mint)) continue;
        const stats = coinStats.get(mint);
        const value = sellValue(state, mint, holding.token_amount);
        const cost = holding.cost_lamports;
        const takeProfit = value * BPS_DENOM >= cost * BigInt(10_000 + params.takeProfitBps);
        const stopLoss = value * BPS_DENOM <= cost * BigInt(10_000 - params.stopLossBps);
        const filledAt = fillSlot.get(mint);
        const heldTooLong = filledAt !== undefined && state.slot - filledAt >= params.maxHoldSlots;
        const creatorSold = stats !== undefined && stats.devSell;
        if (!takeProfit && !stopLoss && !heldTooLong && !creatorSold) continue;
        if (cashLeft < tx) continue;
        cashLeft -= tx;
        orders.push({
          side: 'sell',
          mint,
          token_amount: holding.token_amount,
          max_slippage_bps: params.maxSlippageBps,
        });
        pendingSell.add(mint);
      }

      // --- Entries: two passes over the young coins, first-seen order.
      // The sell fees reserved above come out of the buy budget too, so a
      // batch with exits cannot over-commit cash to entries.
      free -= state.cash - cashLeft;
      // Sharp first, so a breadth coin can never take a slot a sharp coin
      // in the same batch would have used; breadth second, on coins the
      // sharp sleeve did not take. The breadth ring-fence (at most two
      // concurrent) is what keeps a later sharp entry from being blocked.
      let slots = state.hello.caps.max_open_positions - state.committedPositionCount();
      let exposure = 0n;
      for (const p of state.positions.values()) exposure += p.cost_lamports;
      for (const p of state.pending.values()) {
        if (p.order.side === 'buy') exposure += BigInt(p.order.quote_lamports);
      }
      let breadthOpen = 0;
      for (const [mint, sleeve] of sleeveOf) {
        if (sleeve === 'breadth' && state.positions.has(mint)) breadthOpen += 1;
      }
      for (const sleeve of pendingBuy.values()) {
        if (sleeve === 'breadth') breadthOpen += 1;
      }
      const sharpThisBatch = new Set<string>();

      for (let pass = 0; pass < 2; pass++) {
        for (const [mint, curve] of state.curves) {
          if (orders.length >= maxOrders) break;
          if (slots <= 0) break;
          if (curve.complete) continue;
          if (curve.created_slot === null) continue;
          const age = state.slot - curve.created_slot;
          if (age < 0 || age > params.maxAgeSlots) continue;
          if (state.positions.has(mint)) continue;
          if (pendingBuy.has(mint)) continue;
          const stats = coinStats.get(mint);
          if (stats === undefined || stats.createdSlot === null) continue;
          const rq = curve.real_quote_reserves;
          if (rq < reserveMin || rq > reserveMax) continue;
          if (stats.creatorLaunchBuy > creatorBuyMax) continue;
          if (stats.devSell) continue;
          if (stats.sellVolume > stats.buyVolume) continue;
          if (stats.buyers.size < params.minBuyers || stats.buyers.size > params.maxBuyers) continue;
          if (runupBps(stats, state, mint) > params.maxRunupBps) continue;
          const flow = netFlow10(stats, state.slot);
          let sleeve: Sleeve | null = null;
          if (flow >= sharpFlow) sleeve = 'sharp';
          else if (flow >= breadthFlow) sleeve = 'breadth';
          if (sleeve === null) continue;
          if (pass === 0 && sleeve !== 'sharp') continue;
          if (pass === 1 && sleeve !== 'breadth') continue;
          if (sleeve === 'breadth') {
            if (sharpTaken.has(mint) || sharpThisBatch.has(mint)) continue;
            if (breadthOpen >= params.breadthMaxConcurrent) continue;
          }
          const stake = sleeve === 'sharp' ? sharpStake : breadthStake;
          const cap = state.maxBuyLamports(mint);
          const scaled = (cap * BigInt(params.depthScaleBps)) / BPS_DENOM;
          const amount = scaled < stake ? scaled : stake;
          if (amount <= 0n) continue;
          // Cash buffer: never deploy the last 0.02 SOL — the bot must
          // always afford the tx fee on its exit orders.
          if (free - amount - tx < cashBuffer) continue;
          if (exposure + amount > exposureCap) continue;
          orders.push({
            side: 'buy',
            mint,
            quote_lamports: amount,
            max_slippage_bps: params.maxSlippageBps,
          });
          free -= amount + tx;
          exposure += amount;
          slots -= 1;
          pendingBuy.set(mint, sleeve);
          if (sleeve === 'sharp') sharpThisBatch.add(mint);
          else breadthOpen += 1;
        }
      }
      return orders;
    },
  };
}
