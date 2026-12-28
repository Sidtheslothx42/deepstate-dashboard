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

  const api = { fromBase, assetKey, splitReserves, decodePclParams, deepstateInQuote, lunaUsdFromPriceScale, quoteUsd, poolTvlUsd, buyCostPct, sellCostPct, spreadPct, weightedPrice, constantProductOut };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DS_MATH = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
