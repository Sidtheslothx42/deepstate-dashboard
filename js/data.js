// Data layer: pulls chain + price data and turns it into one dashboard model.
// UI code only reads the returned model. Wallet / tx features can reuse these readers later.
(function (root) {
  const C = () => root.DS_CONFIG;
  const LCD = () => root.DS_LCD;
  const M = () => root.DS_MATH;

  async function settle(p) {
    try { return { ok: true, value: await p }; }
    catch (e) { return { ok: false, error: e && e.message ? e.message : String(e) }; }
  }

  async function readPool(address) {
    const [pool, config, pair] = await Promise.all([
      LCD().smart(address, { pool: {} }),
      LCD().smart(address, { config: {} }),
      LCD().smart(address, { pair: {} }),
    ]);
    return { pool, params: M().decodePclParams(config, LCD().fromBase64), pairType: pair.pair_type, lpToken: pair.liquidity_token };
  }

  async function simulate(address, info, amountBase) {
    try {
      const r = await LCD().smart(address, { simulation: { offer_asset: { info, amount: String(amountBase) } } });
      return { ok: true, out: r.return_amount, spread: r.spread_amount, commission: r.commission_amount };
    } catch (e) {
      return { ok: false, error: "unavailable" };
    }
  }

  async function externalPrices() {
    const out = { values: {}, source: null, updated: null };
    const ids = ["wrapped-bitcoin", "pax-gold", "terra-luna-2"];
    try {
      const j = await LCD().fetchJson("https://api.coingecko.com/api/v3/simple/price?ids=" + ids.join(",") + "&vs_currencies=usd&include_last_updated_at=true", 10000);
      for (const id of ids) if (j[id] && j[id].usd != null) out.values[id] = Number(j[id].usd);
      out.source = "CoinGecko";
      const ts = j["wrapped-bitcoin"] && j["wrapped-bitcoin"].last_updated_at;
      out.updated = ts ? new Date(ts * 1000).toISOString() : null;
    } catch (e) { /* fall through to CoinPaprika */ }
    const missing = C().pools.map((p) => C().assets[p.quote]).filter((a) => a.usd === "external" && out.values[a.coingecko] == null);
    if (out.values["terra-luna-2"] == null) missing.push({ paprika: "luna-luna", coingecko: "terra-luna-2" });
    for (const a of missing) {
      try {
        const j = await LCD().fetchJson("https://api.coinpaprika.com/v1/tickers/" + a.paprika, 10000);
        out.values[a.coingecko] = Number(j.quotes.USD.price);
        out.source = out.source ? out.source + " + CoinPaprika" : "CoinPaprika";
      } catch (e) { /* leave unavailable */ }
    }
    return out;
  }

  async function readValidator() {
    const v = C().validator;
    const [val, signing, pool, inflation, deleg] = await Promise.all([
      settle(LCD().get("/cosmos/staking/v1beta1/validators/" + v.operator)),
      settle(LCD().get("/cosmos/slashing/v1beta1/signing_infos/" + v.consensus)),
      settle(LCD().get("/cosmos/staking/v1beta1/pool")),
      settle(LCD().get("/cosmos/mint/v1beta1/inflation")),
      settle(LCD().get("/cosmos/staking/v1beta1/validators/" + v.operator + "/delegations?pagination.limit=1&pagination.count_total=true")),
    ]);
    // Rank among bonded validators.
    let rank = null, bondedCount = null;
    try {
      let all = [], key = null;
      do {
        const r = await LCD().get("/cosmos/staking/v1beta1/validators?status=BOND_STATUS_BONDED&pagination.limit=200" + (key ? "&pagination.key=" + encodeURIComponent(key) : ""));
        all = all.concat(r.validators);
        key = r.pagination && r.pagination.next_key;
      } while (key);
      all.sort((a, b) => Number(b.tokens) - Number(a.tokens));
      bondedCount = all.length;
      const i = all.findIndex((x) => x.operator_address === v.operator);
      rank = i >= 0 ? i + 1 : null;
    } catch (e) { /* rank unavailable */ }

    const out = { rank, bondedCount };
    if (val.ok) {
      const x = val.value.validator;
      out.moniker = x.description && x.description.moniker;
      out.tokensLuna = Number(x.tokens) / 1e6;
      out.jailed = !!x.jailed;
      out.status = x.status;
      out.commission = Number(x.commission.commission_rates.rate);
      out.maxCommission = Number(x.commission.commission_rates.max_rate);
    }
    if (signing.ok) {
      const s = signing.value.val_signing_info;
      out.missedBlocks = Number(s.missed_blocks_counter);
      out.tombstoned = !!s.tombstoned;
      try {
        const p = await LCD().get("/cosmos/slashing/v1beta1/params");
        out.signedWindow = Number(p.params.signed_blocks_window);
      } catch (e) { out.signedWindow = 10000; }
      out.uptimePct = out.signedWindow ? (1 - out.missedBlocks / out.signedWindow) * 100 : null;
    }
    if (pool.ok) out.bondedPoolLuna = Number(pool.value.pool.bonded_tokens) / 1e6;
    if (inflation.ok) out.inflation = Number(inflation.value.inflation);
    if (deleg.ok && deleg.value.pagination) out.delegators = Number(deleg.value.pagination.total);
    if (out.bondedPoolLuna && out.tokensLuna != null) out.sharePct = (out.tokensLuna / out.bondedPoolLuna) * 100;
    if (out.inflation != null && pool.ok) {
      // Estimate only: inflation / bonded ratio. Alliance rewards and fees are not included.
      try {
        const sup = await LCD().get("/cosmos/bank/v1beta1/supply/by_denom?denom=uluna");
        const total = Number(sup.amount.amount) / 1e6;
        const bonded = Number(pool.value.pool.bonded_tokens) / 1e6;
        out.bondedRatio = bonded / total;
        out.aprGrossEst = out.inflation / out.bondedRatio;
        if (out.commission != null) out.aprNetEst = out.aprGrossEst * (1 - out.commission);
      } catch (e) { /* APR unavailable */ }
    }
    return out;
  }

  async function loadModel() {
    const cfg = C();
    const started = new Date();
    const block = await LCD().latestBlock(); // throws if every LCD fails

    const [tokenInfo, lunaRef, hub, ext, validator] = await Promise.all([
      settle(LCD().smart(cfg.token.contract, { token_info: {} })),
      settle(readPool(cfg.lunaUsdcPool)),
      settle(LCD().smart(cfg.erisHub, { state: {} })),
      externalPrices(),
      settle(readValidator()),
    ]);

    let lunaUsd = null, lunaUsdSource = null;
    if (lunaRef.ok) { lunaUsd = M().lunaUsdFromPriceScale(lunaRef.value.params.priceScale); lunaUsdSource = "Astroport LUNA/USDC.inj pool"; }
    else if (ext.values["terra-luna-2"] != null) { lunaUsd = ext.values["terra-luna-2"]; lunaUsdSource = "CoinGecko terra-luna-2 (pool unavailable)"; }
    const ampRate = hub.ok ? Number(hub.value.exchange_rate) : null;
    const ctx = { lunaUsd, ampRate, external: ext.values };

    const poolReads = await Promise.all(cfg.pools.map((p) => settle(readPool(p.address))));

    const pools = [];
    for (let i = 0; i < cfg.pools.length; i++) {
      const pc = cfg.pools[i];
      const asset = cfg.assets[pc.quote];
      const row = { key: pc.key, label: pc.label, quote: pc.quote, address: pc.address, quoteDecimals: asset.decimals };
      const r = poolReads[i];
      if (!r.ok) { row.error = r.error; pools.push(row); continue; }
      const res = M().splitReserves(r.value.pool, cfg.token.contract, asset);
      row.deepstate = M().fromBase(res.deepstateBase, cfg.token.decimals);
      row.quoteAmount = M().fromBase(res.quoteBase, asset.decimals);
      row.priceScale = r.value.params.priceScale;
      row.midFee = r.value.params.midFee;
      row.outFee = r.value.params.outFee;
      row.pairType = r.value.pairType && r.value.pairType.custom ? r.value.pairType.custom : JSON.stringify(r.value.pairType);
      row.priceInQuote = M().deepstateInQuote(row.priceScale);
      row.quoteUsd = M().quoteUsd(asset, ctx);
      row.priceUsd = row.quoteUsd != null ? row.priceInQuote * row.quoteUsd : null;
      row.tvlUsd = M().poolTvlUsd(row.deepstate, row.quoteAmount, row.quoteUsd, row.priceUsd);
      row.deepstateInfo = res.deepstateInfo;
      row.quoteInfo = res.quoteInfo;
      pools.push(row);
    }

    // Slippage from on-chain swap simulation (includes PCL fees and price impact).
    await Promise.all(pools.map(async (row) => {
      row.slippage = [];
      if (row.error || row.quoteUsd == null || row.priceUsd == null) return;
      const dec = row.quoteDecimals;
      for (const usd of cfg.tradeSizesUsd) {
        const buyIn = Math.floor((usd / row.quoteUsd) * Math.pow(10, dec));
        const sellIn = Math.floor((usd / row.priceUsd) * Math.pow(10, cfg.token.decimals));
        const [b, s] = await Promise.all([
          simulate(row.address, row.quoteInfo, buyIn),
          simulate(row.address, row.deepstateInfo, sellIn),
        ]);
        const item = { usd, buyPct: null, sellPct: null };
        if (b.ok) item.buyPct = M().buyCostPct(buyIn / Math.pow(10, dec), Number(b.out) / 1e6, row.priceScale);
        if (s.ok) item.sellPct = M().sellCostPct(sellIn / 1e6, Number(s.out) / Math.pow(10, dec), row.priceScale);
        row.slippage.push(item);
      }
    }));

    const priced = pools.filter((p) => p.priceUsd != null);
    const totalTvl = pools.reduce((s, p) => s + (p.tvlUsd || 0), 0);
    const refPrice = M().weightedPrice(priced.map((p) => ({ price: p.priceUsd, weight: p.tvlUsd || 0 }))) || (priced[0] && priced[0].priceUsd) || null;

    // Headline spread: pools with at least minTradableTvlUsd.
    const sig = cfg.signals;
    const tradable = priced.filter((p) => (p.tvlUsd || 0) >= sig.minTradableTvlUsd);
    function extremes(list) {
      if (list.length < 2) return null;
      let lo = list[0], hi = list[0];
      for (const p of list) { if (p.priceUsd < lo.priceUsd) lo = p; if (p.priceUsd > hi.priceUsd) hi = p; }
      return { low: lo, high: hi, pct: M().spreadPct(hi.priceUsd, lo.priceUsd) };
    }
    const headline = extremes(tradable);
    const allSpread = extremes(priced);

    // Executable check: simulate the round trip between the cheapest and dearest tradable pools,
    // routed through LUNA/USDC where the quote asset is LUNA. Small probe sizes.
    let arb = null;
    if (headline && lunaUsd != null) {
      arb = await checkArb(headline, lunaUsd, ampRate).catch(() => null);
    }

    const supply = tokenInfo.ok ? Number(tokenInfo.value.total_supply) / Math.pow(10, cfg.token.decimals) : null;

    const model = {
      source: "live",
      fetchedAt: started.toISOString(),
      block,
      lcd: LCD().state.active,
      lunaUsd, lunaUsdSource, ampRate,
      external: ext,
      refPrice,
      pools,
      totalTvl,
      headline,
      allSpread,
      arb,
      supply,
      maxSupply: cfg.token.maxSupply,
      marketCapUsd: supply != null && refPrice != null ? supply * refPrice : null,
      validator: validator.ok ? validator.value : null,
    };
    model.signal = classify(model);
    return model;
  }

  // Round-trip simulation. Supports quote assets USDC, LUNA and ampLUNA.
  async function checkArb(headline, lunaUsd, ampRate) {
    const cfg = C();
    const low = headline.low, high = headline.high;
    const USDC = { native_token: { denom: cfg.assets.USDC.id } };
    const LUNA = { native_token: { denom: "uluna" } };
    const DS = { token: { contract_addr: cfg.token.contract } };
    const poolByKey = {};
    cfg.pools.forEach((p) => (poolByKey[p.key] = p.address));

    async function simOut(addr, info, amt) {
      const r = await simulate(addr, info, Math.floor(amt));
      return r.ok ? Number(r.out) : null;
    }
    // Convert USD worth of USDC into the pool's quote asset (base units), returning [amount, quoteInfo].
    async function usdcToQuote(usdcBase, key) {
      if (key === "USDC") return usdcBase;
      const luna = await simOut(cfg.lunaUsdcPool, USDC, usdcBase);
      if (luna == null) return null;
      if (key === "LUNA") return luna;
      return null; // ampLUNA has no direct route simulated here
    }
    async function quoteToUsd(amountBase, key) {
      if (key === "USDC") return amountBase / 1e6;
      if (key === "LUNA") {
        const u = await simOut(cfg.lunaUsdcPool, LUNA, amountBase);
        return u == null ? null : u / 1e6;
      }
      if (key === "ampLUNA") return ampRate != null ? (amountBase / 1e6) * ampRate * lunaUsd : null;
      return null;
    }
    const probes = [0.5, 1, 2, 5, 10, 25, 50];
    let best = null;
    for (const usd of probes) {
      // Buy DEEPSTATE in the cheaper pool, sell it in the dearer pool.
      const start = await usdcToQuote(usd * 1e6, low.key);
      if (start == null) continue;
      const ds = await simOut(poolByKey[low.key], low.quoteInfo, start);
      if (ds == null) continue;
      const gotQuote = await simOut(poolByKey[high.key], DS, ds);
      if (gotQuote == null) continue;
      const outUsd = await quoteToUsd(gotQuote, high.key);
      if (outUsd == null) continue;
      const gross = outUsd - usd;
      if (!best || gross > best.grossUsd) best = { sizeUsd: usd, grossUsd: gross, route: "buy in " + low.label + ", sell in " + high.label };
    }
    if (!best) return { available: false, reason: "No simulated route between " + low.label + " and " + high.label };
    const swaps = 2 + (low.key === "LUNA" ? 1 : 0) + (high.key === "LUNA" ? 1 : 0) + (low.key === "ampLUNA" || high.key === "ampLUNA" ? 0 : 0);
    const gasUsd = swaps * cfg.signals.gasLunaPerSwap * lunaUsd;
    return { available: true, ...best, swaps, gasUsd, netUsd: best.grossUsd - gasUsd, ampValued: low.key === "ampLUNA" || high.key === "ampLUNA" };
  }

  function classify(model) {
    const s = C().signals;
    const h = model.headline;
    if (!h) return { level: "grey", label: "Not enough priced pools", detail: "Spread needs at least two pools with a USD price." };
    const thin = Math.min(h.low.tvlUsd || 0, h.high.tvlUsd || 0) < s.thinPoolUsd;
    const net = model.arb && model.arb.available ? model.arb.netUsd : null;
    if (net != null && net > 0) {
      return { level: "green", label: "Opportunity", detail: "A simulated round trip nets about $" + net.toFixed(4) + " after fees and estimated gas." };
    }
    if (h.pct >= s.wideSpreadPct) {
      return { level: "red", label: "Wide spread, high risk", detail: "Gap of " + h.pct.toFixed(2) + "% between " + h.low.label + " and " + h.high.label + (thin ? ", and the thinner pool holds under $" + s.thinPoolUsd : "") + ". Simulated round trips do not clear fees." };
    }
    if (h.pct > s.feeFloorPct) {
      return { level: "amber", label: "Marginal", detail: "Gap of " + h.pct.toFixed(2) + "% is above the " + s.feeFloorPct + "% fee floor, but simulated round trips" + (net != null ? " net $" + net.toFixed(4) : "") + " do not beat fees and gas." };
    }
    return { level: "grey", label: "No opportunity", detail: "Gap of " + h.pct.toFixed(2) + "% is within the " + s.feeFloorPct + "% fee floor." };
  }

  const api = { loadModel, classify, readPool, externalPrices };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DS_DATA = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
