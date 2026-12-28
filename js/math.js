// Pure pool math and price normalisation. No network access, so it is easy to unit test.
//
// Astroport concentrated-liquidity (PCL) pools: config.params.price_scale is the pool's
// internal price, expressed as DEEPSTATE per 1 quote token (human units, both assets'
// decimals already accounted for). So 1 DEEPSTATE = 1 / price_scale quote tokens.
// Verified against on-chain swap simulations on 2026-12-28.
(function (root) {
  function fromBase(amount, decimals) {
    return Number(amount) / Math.pow(10, decimals);
  }

  function assetKey(info) {
    if (info.token) return { kind: "cw20", id: info.token.contract_addr };
    return { kind: "native", id: info.native_token.denom };
  }

  // Split a {"pool":{}} response into DEEPSTATE and quote reserves (base units).
  function splitReserves(poolResp, tokenContract, quoteAsset) {
    let ds = null, quote = null;
    for (const a of poolResp.assets) {
      const k = assetKey(a.info);
      if (k.kind === "cw20" && k.id === tokenContract) ds = a;
      else if (k.id === quoteAsset.id) quote = a;
    }
    if (!ds || !quote) throw new Error("Pool assets do not match DEEPSTATE and the configured quote asset");
    return { deepstateBase: ds.amount, quoteBase: quote.amount, deepstateInfo: ds.info, quoteInfo: quote.info, totalShare: poolResp.total_share };
  }

  function decodePclParams(configResp, fromBase64) {
    const raw = JSON.parse(fromBase64(configResp.params));
    return {
      priceScale: Number(raw.price_scale),
      midFee: Number(raw.mid_fee),
      outFee: Number(raw.out_fee),
      amp: Number(raw.amp),
      gamma: Number(raw.gamma),
      feeGamma: Number(raw.fee_gamma),
    };
  }

  // DEEPSTATE price in quote tokens, from price_scale.
  function deepstateInQuote(priceScale) {
    return 1 / priceScale;
  }

  // LUNA/USD from the LUNA/USDC.inj PCL pool. Asset order is [LUNA, USDC], so
  // price_scale = LUNA per 1 USDC, and 1 LUNA = 1 / price_scale USDC.
  function lunaUsdFromPriceScale(priceScale) {
    return 1 / priceScale;
  }

  function quoteUsd(asset, ctx) {
    if (asset.usd === "fixed") return asset.fixedUsd;
    if (asset.usd === "luna") return ctx.lunaUsd;
    if (asset.usd === "ampluna") return ctx.lunaUsd != null && ctx.ampRate != null ? ctx.lunaUsd * ctx.ampRate : null;
    if (asset.usd === "external") return ctx.external && ctx.external[asset.coingecko] != null ? ctx.external[asset.coingecko] : null;
    return null;
  }

  // Pool TVL in USD: quote side at its USD price, DEEPSTATE side at this pool's own DEEPSTATE price.
  function poolTvlUsd(deepstateAmount, quoteAmount, quoteUsdPrice, deepstateUsd) {
    if (quoteUsdPrice == null || deepstateUsd == null) return null;
    return quoteAmount * quoteUsdPrice + deepstateAmount * deepstateUsd;
  }

  // Cost of a simulated swap versus the pool's internal price, in percent.
  // buy: offer quoteAmount quote tokens, receive deepstateOut DEEPSTATE.
  function buyCostPct(quoteAmount, deepstateOut, priceScale) {
    const ideal = quoteAmount * priceScale;
    if (!(ideal > 0)) return null;
    return (1 - deepstateOut / ideal) * 100;
  }
  // sell: offer deepstateAmount DEEPSTATE, receive quoteOut quote tokens.
  function sellCostPct(deepstateAmount, quoteOut, priceScale) {
    const ideal = deepstateAmount / priceScale;
    if (!(ideal > 0)) return null;
    return (1 - quoteOut / ideal) * 100;
  }

  function spreadPct(a, b) {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    if (!(lo > 0)) return null;
    return (hi / lo - 1) * 100;
  }

  function weightedPrice(items) {
    let w = 0, s = 0;
    for (const it of items) {
      if (it.price == null || !(it.weight > 0)) continue;
      w += it.weight; s += it.price * it.weight;
    }
    return w > 0 ? s / w : null;
  }

  // Constant-product estimate, kept for reference / non-PCL pools later.
  function constantProductOut(amountIn, reserveIn, reserveOut, fee) {
    const inAfterFee = amountIn * (1 - fee);
    return (reserveOut * inAfterFee) / (reserveIn + inAfterFee);
  }


  // ---- Astroport concentrated-liquidity (PCL) swap math, ported from the pool contract ----
  // Float64 port of newton_d / newton_y / fee. Checked against on-chain simulations on
  // 2026-12-28: within 0.01% for trades above dust size. xs = human balances [asset0, asset1].
  function pclF(d, x, a, gamma) {
    const mul = x[0] * x[1], d2 = d * d, prod = mul * 4;
    const k = a * gamma * gamma * prod / (((gamma + 1 - prod / d2) ** 2) * d2);
    return d * (x[0] + x[1]) * k + mul - k * d2 - d2 / 4;
  }
  function pclDfDd(d, x, a, gamma) {
    const ag2 = a * gamma * gamma, g1 = gamma + 1, dn = d * d;
    const prod = x[0] * x[1] * 4, k0 = prod / dn, k0p = -2 * prod, g1k = g1 - k0;
    const k = ag2 * k0 / ((g1 - k0) ** 2);
    const num = 1e36 * ag2 * k0p * (g1 + k0);
    const den = 1e36 * d ** 3 * g1k * g1k * g1k;
    const s = x[0] + x[1];
    return num * d * s / den + k * s - num * dn / den - 2 * k * d - d / 2;
  }
  function pclD(x, a, gamma) {
    let d = 2 * Math.sqrt(x[0] * x[1]);
    for (let i = 0; i < 255; i++) {
      const dn = d - pclF(d, x, a, gamma) / pclDfDd(d, x, a, gamma);
      if (Math.abs(dn - d) <= Math.abs(d) * 1e-14) return dn;
      d = dn;
    }
    return d;
  }
  function pclDfDx(d, x, a, gamma, i) {
    const xr = x[1 - i], d2 = d * d;
    const k0 = x[0] * x[1] * 4 / d2, g1k = gamma + 1 - k0, g1k2 = g1k * g1k, ag2 = a * gamma * gamma;
    const k = ag2 * k0 / g1k2;
    const kx = xr * 4 * ag2 * (gamma + 1 + k0) * 1e36 / (1e36 * d2 * g1k * g1k2);
    return (kx * (x[0] + x[1]) + k) * d + xr - kx * d2;
  }
  function pclY(xs, a, gamma, d, j) {
    const x = xs.slice();
    let xi = d * d / (4 * x[1 - j]);
    x[j] = xi;
    for (let i = 0; i < 255; i++) {
      const nx = xi - pclF(d, x, a, gamma) / pclDfDx(d, x, a, gamma, j);
      if (Math.abs(nx - xi) <= Math.abs(nx) * 1e-14) return nx;
      xi = nx; x[j] = xi;
    }
    return xi;
  }
  function pclFee(xp, p) {
    const s = xp[0] + xp[1];
    let k = xp[0] * xp[1] * 4 / (s * s);
    k = p.feeGamma / (p.feeGamma + 1 - k);
    if (k <= 0.001) k = 0;
    return k * p.midFee + (1 - k) * p.outFee;
  }
  // Swap amt of asset offerInd in pool {xs, p}; returns output of the other asset (human units).
  function pclSwap(pool, offerInd, amt, scale) {
    const k = scale || 1;
    const xs = [pool.xs[0] * k, pool.xs[1] * k];
    const p = pool.p;
    const ask = 1 - offerInd;
    const ixs = [xs[0], xs[1] * p.priceScale];
    const d = pclD(ixs, p.amp, p.gamma);
    ixs[offerInd] += offerInd === 1 ? amt * p.priceScale : amt;
    const newY = pclY(ixs, p.amp, p.gamma, d, ask);
    let dy = ixs[ask] - newY;
    ixs[ask] = newY;
    dy -= pclFee(ixs, p) * dy;
    if (ask === 1) dy /= p.priceScale;
    return dy;
  }

  // ---- Liquidity needed to close the spread ----
  // Round trip between a target pool and the USDC.inj reference pool, starting from X USD.
  // buyInTarget: USD -> target quote -> buy DS in target -> sell DS in USDC pool -> USD.
  // otherwise:   USD -> buy DS in USDC pool -> sell DS in target -> target quote -> USD.
  // LUNA legs convert through the LUNA/USDC.inj pool; ampLUNA, PAXG and WBTC are valued at their USD price.
  // The target pool's reserves are scaled by k (price unchanged).
  var MIN_TRADE = 1e-5; // Astroport PCL minimum offer and return per asset, human units
  function roundTrip(ctx, target, k, X, buyInTarget) {
    const R = ctx.ref, T = target.pool, legs = [];
    let outUsd;
    if (buyInTarget) {
      let q;
      if (target.route === "luna") { q = pclSwap(ctx.lunaUsdc, 1, X); legs.push([X, q]); }
      else q = X / target.quoteUsd;
      const ds = pclSwap(T, 1, q, k); legs.push([q, ds]);
      const u = pclSwap(R, 0, ds); legs.push([ds, u]);
      outUsd = u;
    } else {
      const ds = pclSwap(R, 1, X); legs.push([X, ds]);
      const q = pclSwap(T, 0, ds, k); legs.push([ds, q]);
      if (target.route === "luna") { outUsd = pclSwap(ctx.lunaUsdc, 0, q); legs.push([q, outUsd]); }
      else outUsd = q * target.quoteUsd;
    }
    const executable = legs.every((l) => l[0] >= MIN_TRADE && l[1] >= MIN_TRADE);
    return { gross: outUsd - X, net: outUsd - X - target.gasUsd, executable };
  }
  function bestRoundTrip(ctx, target, k) {
    let best = null;
    const lo = -5, hi = 5, N = 160;
    for (const dir of [true, false]) {
      for (let i = 0; i <= N; i++) {
        const X = Math.pow(10, lo + (hi - lo) * i / N);
        let r;
        try { r = roundTrip(ctx, target, k, X, dir); } catch (e) { continue; }
        if (!isFinite(r.net) || !r.executable) continue;
        if (!best || r.net > best.net) best = { net: r.net, gross: r.gross, sizeUsd: X, buyInTarget: dir };
      }
    }
    return best;
  }
  // Smallest scale k >= 1 where the best executable round trip nets > 0 after gas.
  function liquidityNeeded(ctx, target) {
    const at1 = bestRoundTrip(ctx, target, 1);
    if (at1 && at1.net > 0) return { status: "already", k: 1, best: at1 };
    const kMax = 1e8;
    const atMax = bestRoundTrip(ctx, target, kMax);
    if (!atMax || atMax.net <= 0) return { status: "unreachable", best: at1, bestDeep: atMax };
    let lo = 0, hi = 8;
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2;
      const b = bestRoundTrip(ctx, target, Math.pow(10, m));
      if (b && b.net > 0) hi = m; else lo = m;
    }
    const k = Math.pow(10, hi);
    return { status: "needed", k, best: at1, bestAtRequired: bestRoundTrip(ctx, target, k) };
  }


  // ---- Traded-price routes between any two DEEPSTATE pools ----
  // A pool descriptor: { key, label, pool: {xs, p}, quoteUsd, isLuna }.
  // Start with X USD -> quote of the buy pool -> DEEPSTATE -> quote of the sell pool -> USD.
  // LUNA legs convert through the LUNA/USDC.inj pool; USDC is $1; ampLUNA, PAXG, WBTC use their USD price.
  function usdToQuote(ctx, P, X, legs) {
    if (P.isLuna) { const q = pclSwap(ctx.lunaUsdc, 1, X); legs.push([X, q]); return q; }
    return X / P.quoteUsd;
  }
  function quoteToUsd(ctx, P, q, legs) {
    if (P.isLuna) { const u = pclSwap(ctx.lunaUsdc, 0, q); legs.push([q, u]); return u; }
    return q * P.quoteUsd;
  }
  function routeTrip(ctx, buy, sell, X, kBuy, kSell) {
    const legs = [];
    const q = usdToQuote(ctx, buy, X, legs);
    const ds = pclSwap(buy.pool, 1, q, kBuy || 1); legs.push([q, ds]);
    const q2 = pclSwap(sell.pool, 0, ds, kSell || 1); legs.push([ds, q2]);
    const out = quoteToUsd(ctx, sell, q2, legs);
    const swaps = 2 + (buy.isLuna ? 1 : 0) + (sell.isLuna ? 1 : 0);
    const executable = legs.every((l) => l[0] >= MIN_TRADE && l[1] >= MIN_TRADE);
    return { gross: out - X, swaps, gasUsd: swaps * ctx.gasPerSwapUsd, net: out - X - swaps * ctx.gasPerSwapUsd, executable };
  }
  // Best size for one direction. Returns best net (executable) and best gross after fees (executable).
  function bestRoute(ctx, buy, sell, kBuy, kSell) {
    let bestNet = null, bestGross = null;
    const lo = -5, hi = 5, N = 160;
    for (let i = 0; i <= N; i++) {
      const X = Math.pow(10, lo + (hi - lo) * i / N);
      let r;
      try { r = routeTrip(ctx, buy, sell, X, kBuy, kSell); } catch (e) { continue; }
      if (!isFinite(r.net) || !r.executable) continue;
      if (!bestNet || r.net > bestNet.net) bestNet = { ...r, sizeUsd: X };
      if (!bestGross || r.gross > bestGross.gross) bestGross = { ...r, sizeUsd: X };
    }
    if (!bestNet) return null;
    return { net: bestNet.net, sizeUsd: bestNet.sizeUsd, gross: bestNet.gross, swaps: bestNet.swaps, gasUsd: bestNet.gasUsd, bestGross: bestGross.gross, bestGrossSizeUsd: bestGross.sizeUsd };
  }
  // Best of both directions between two pools.
  function bestPairRoute(ctx, A, B, kA, kB) {
    const d1 = bestRoute(ctx, A, B, kA, kB); // buy in A, sell in B
    const d2 = bestRoute(ctx, B, A, kB, kA); // buy in B, sell in A
    const cands = [];
    if (d1) cands.push({ ...d1, buyKey: A.key, sellKey: B.key, buyLabel: A.label, sellLabel: B.label });
    if (d2) cands.push({ ...d2, buyKey: B.key, sellKey: A.key, buyLabel: B.label, sellLabel: A.label });
    if (!cands.length) return null;
    cands.sort((a, b) => b.net - a.net);
    const top = cands[0];
    top.bestGrossEither = Math.max(...cands.map((c) => c.bestGross));
    return top;
  }
  // Marginal traded price of DEEPSTATE in quote units, before fees: mid of tiny buy and tiny sell.
  function tradedPriceInQuote(P) {
    const e = 1e-6;
    const xs = P.pool.xs;
    const buy = pclSwap(P.pool, 1, xs[1] * e) / (xs[1] * e);      // DS per quote, fee included
    const sell = (xs[0] * e) / pclSwap(P.pool, 0, xs[0] * e);     // DS per quote, fee included
    const fee = P.pool.p.midFee;
    return Math.sqrt(buy * sell) / (1 - fee);
  }

  const api = { routeTrip, bestRoute, bestPairRoute, tradedPriceInQuote, pclSwap, roundTrip, bestRoundTrip, liquidityNeeded, MIN_TRADE, fromBase, assetKey, splitReserves, decodePclParams, deepstateInQuote, lunaUsdFromPriceScale, quoteUsd, poolTvlUsd, buyCostPct, sellCostPct, spreadPct, weightedPrice, constantProductOut };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DS_MATH = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
