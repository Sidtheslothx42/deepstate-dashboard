// Spread fix planner: the trade in each DEEPSTATE pool that brings its traded DEEPSTATE price
// in line with the deepest pool, and the round-trip result of doing it. Read-only, no wallet.
(function (root) {
  "use strict";
  const C = () => root.DS_CONFIG;
  const M = () => root.DS_MATH;
  const NAMES = { DS: "DEEPSTATE", USDC: "USDC.inj", LUNA: "LUNA", ampLUNA: "ampLUNA", WBTC: "WBTC", PAXG: "PAXG" };
  let model = null;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmtUsd = (v, d) => (v == null || !isFinite(v) ? "—" : (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d }));
  const fmtUsdSmart = (v) => fmtUsd(v, v != null && Math.abs(v) < 1 ? 4 : 2);
  const fmtAmt = (v, k) => {
    if (v == null || !isFinite(v)) return "—";
    const d = k === "WBTC" ? 8 : k === "PAXG" ? 6 : k === "DS" ? 2 : 4;
    if (v !== 0 && Math.abs(v) < Math.pow(10, -d)) return Number(v).toPrecision(3);
    return Number(v).toLocaleString("en-US", { maximumFractionDigits: d });
  };
  const fmtPrice = (v) => (v == null ? "—" : "$" + Number(v).toPrecision(4));
  const pct = (v) => (v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(2) + "%");
  const assetId = (k) => (k === "DS" ? C().token.contract : C().assets[k].id);
  const swapLink = (from, to) => "https://app.astroport.fi/swap?chain=terra&from=" + encodeURIComponent(assetId(from)) + "&to=" + encodeURIComponent(assetId(to));

  const poolOf = (p) => (p && p.pclParams && p.deepstate != null && p.quoteAmount != null ? { xs: [p.deepstate, p.quoteAmount], p: p.pclParams } : null);

  // Traded price (quote per DEEPSTATE, before fees) of a pool state.
  function tradedQuote(pool) {
    return M().tradedPriceInQuote({ pool });
  }

  // Apply a swap to a copy of the pool (reserves only; price_scale unchanged). offerInd 0 = DEEPSTATE, 1 = quote.
  function afterSwap(pool, offerInd, amt) {
    const out = M().pclSwap(pool, offerInd, amt);
    if (!isFinite(out) || out <= 0) return null;
    const xs = pool.xs.slice();
    xs[offerInd] += amt;
    xs[1 - offerInd] -= out;
    if (!(xs[0] > 0) || !(xs[1] > 0)) return null;
    return { pool: { xs, p: pool.p }, out };
  }

  function lunaUsdcPool() {
    const ex = root.DS_ROUTES && root.DS_ROUTES.getExtra && root.DS_ROUTES.getExtra();
    const addr = C().lunaUsdcPool;
    const p = ex && ex.pools && ex.pools.find((x) => x.address === addr);
    if (!p) return null;
    const keys = p.assets.map((a) => a.key);
    const xs = p.assets.map((a) => Number(a.amount) / Math.pow(10, a.key === "USDC" ? 6 : 6));
    // orient as [LUNA, USDC]
    return keys[0] === "LUNA" ? { xs, p: p.params } : { xs: [xs[1], xs[0]], p: p.params, flipped: true };
  }

  // Input of the reference pool needed to receive exactly dsOut DEEPSTATE (offer USDC.inj).
  function refInputForDs(ref, dsOut) {
    let lo = 0, hi = Math.max(1e-6, dsOut * ref.p.priceScale * 2 / ref.p.priceScale);
    hi = Math.max(1e-9, (dsOut / ref.xs[0]) * ref.xs[1] * 4);
    for (let i = 0; i < 80 && M().pclSwap(ref, 1, hi) < dsOut; i++) hi *= 2;
    if (M().pclSwap(ref, 1, hi) < dsOut) return null;
    for (let i = 0; i < 100; i++) { const mid = (lo + hi) / 2; if (M().pclSwap(ref, 1, mid) < dsOut) lo = mid; else hi = mid; }
    return hi;
  }

  function plan(m) {
    const pools = (m.pools || []).filter((p) => poolOf(p) && p.quoteUsd != null && p.tradedUsd != null);
    if (pools.length < 2) return null;
    const ref = pools.slice().sort((a, b) => (b.tvlUsd || 0) - (a.tvlUsd || 0))[0];
    const refPool = poolOf(ref);
    const refPrice = ref.tradedUsd;
    const gasUsd = C().signals.gasLunaPerSwap * (m.lunaUsd || 0);
    const lu = lunaUsdcPool();
    const rows = [];
    for (const p of pools) {
      const gapBefore = (p.tradedUsd / refPrice - 1) * 100;
      if (p === ref) { rows.push({ key: p.key, label: p.label, reference: true, gapBefore: 0, gapAfter: 0, price: p.tradedUsd, tvl: p.tvlUsd }); continue; }
      const pool = poolOf(p);
      const expensive = p.tradedUsd > refPrice; // DEEPSTATE costs more here: sell DEEPSTATE into this pool
      const offerInd = expensive ? 0 : 1;
      const target = refPrice; // USD
      const priceAfter = (st) => p.quoteUsd / tradedQuote(st);
      // Find input amount where post-trade traded USD price equals the reference.
      const f = (amt) => { const a = afterSwap(pool, offerInd, amt); return a ? priceAfter(a.pool) - target : null; };
      let hi = offerInd === 0 ? pool.xs[0] * 0.5 : pool.xs[1] * 0.5;
      let reached = false;
      for (let i = 0; i < 60; i++) {
        const v = f(hi);
        if (v != null && (expensive ? v <= 0 : v >= 0)) { reached = true; break; }
        hi *= 1.6;
        if (offerInd === 0 ? hi > pool.xs[0] * 50 : hi > pool.xs[1] * 50) break;
      }
      const row = { key: p.key, label: p.label, quote: p.quote, gapBefore, price: p.tradedUsd, tvl: p.tvlUsd, dust: (p.tvlUsd || 0) < C().signals.dustTvlUsd };
      if (!reached) { row.status = "unreachable"; rows.push(row); continue; }
      let lo = 0;
      for (let i = 0; i < 120; i++) {
        const mid = (lo + hi) / 2, v = f(mid);
        if (v == null) { hi = mid; continue; }
        if (expensive ? v > 0 : v < 0) lo = mid; else hi = mid;
      }
      const amt = hi;
      const a = afterSwap(pool, offerInd, amt);
      row.gapAfter = (priceAfter(a.pool) / refPrice - 1) * 100;
      row.sellAsset = expensive ? "DS" : p.quote;
      row.receiveAsset = expensive ? p.quote : "DS";
      row.amountIn = amt;
      row.amountOut = a.out;
      row.inputUsd = amt * (expensive ? p.tradedUsd : p.quoteUsd);
      // Round trip that performs this trade.
      let net = null, gross = null, swaps = 2, costUsd = null, proceedsUsd = null;
      try {
        if (expensive) {
          // Buy amt DEEPSTATE in the reference pool, sell it into this pool.
          const usdcIn = refInputForDs(refPool, amt);
          const quoteOut = a.out;
          proceedsUsd = p.key === "LUNA" && lu ? M().pclSwap(lu, 0, quoteOut) : quoteOut * p.quoteUsd;
          costUsd = usdcIn;
          swaps = 2 + (p.key === "LUNA" && lu ? 1 : 0);
        } else {
          // Sell amt quote into this pool, sell the DEEPSTATE received into the reference pool.
          const ds = a.out;
          proceedsUsd = M().pclSwap(refPool, 0, ds);
          costUsd = p.key === "LUNA" && lu ? (() => { // USDC needed to obtain amt LUNA
            let lo2 = 0, hi2 = amt * (m.lunaUsd || 1) * 2;
            for (let i = 0; i < 100; i++) { const mid = (lo2 + hi2) / 2; if (M().pclSwap(lu, 1, mid) < amt) lo2 = mid; else hi2 = mid; }
            return hi2;
          })() : amt * p.quoteUsd;
          swaps = 2 + (p.key === "LUNA" && lu ? 1 : 0);
        }
        gross = proceedsUsd - costUsd;
        net = gross - swaps * gasUsd;
      } catch (e) { net = null; }
      row.swaps = swaps;
      row.gasUsd = swaps * gasUsd;
      row.gross = gross;
      row.net = net;
      row.costUsd = costUsd;
      row.proceedsUsd = proceedsUsd;
      row.profitable = net != null && net > 0;
      row.status = "planned";
      rows.push(row);
    }
    return { refKey: ref.key, refLabel: ref.label, refPrice, rows, gasUsd };
  }

  function gapBar(before, after, maxAbs) {
    const W = 100;
    const pos = (g) => 50 + Math.max(-50, Math.min(50, (g / maxAbs) * 50));
    const b = pos(before), a = pos(after);
    return '<div class="gap-track" aria-hidden="true"><i class="gap-zero"></i>' +
      '<i class="gap-before" style="left:' + Math.min(50, b) + '%;width:' + Math.abs(b - 50) + '%"></i>' +
      '<i class="gap-after-dot" style="left:' + a + '%"></i></div>';
  }

  let lastPlan = null;
  function render() {
    const host = document.getElementById("plannerBody");
    if (!host || !model) return;
    const pl = plan(model);
    lastPlan = pl;
    if (!pl) { host.innerHTML = '<p class="muted">Pool data unavailable.</p>'; return; }
    const maxAbs = Math.max(1, ...pl.rows.map((r) => Math.abs(r.gapBefore || 0))) * 1.1;
    const head = '<div class="plan-ref muted small">Reference: <b>' + esc(pl.refLabel) + '</b> (deepest pool), traded price ' + fmtPrice(pl.refPrice) + '</div>';
    const rows = pl.rows.map((r) => {
      if (r.reference) {
        return '<div class="plan-row ref"><div class="plan-name"><b>' + esc(r.label) + '</b><span class="muted small">Reference pool</span></div>' +
          '<div class="plan-gap">' + gapBar(0, 0, maxAbs) + '<span class="muted small">gap 0.00%</span></div><div class="plan-action muted small">Already the reference.</div></div>';
      }
      if (r.status === "unreachable") {
        return '<div class="plan-row"><div class="plan-name"><b>' + esc(r.label) + '</b><span class="muted small">' + fmtPrice(r.price) + '</span></div>' +
          '<div class="plan-gap">' + gapBar(r.gapBefore, r.gapBefore, maxAbs) + '<span class="muted small">gap ' + pct(r.gapBefore) + '</span></div><div class="plan-action muted small">No trade within the pool\'s reserves brings it in line.</div></div>';
      }
      const action = "Sell " + fmtAmt(r.amountIn, r.sellAsset) + " " + NAMES[r.sellAsset] + " into " + r.label;
      const verdict = r.profitable
        ? '<span class="plan-verdict good">Worth it: an arbitrageur doing the round trip profits about ' + fmtUsdSmart(r.net) + ' after fees and gas.</span>'
        : '<span class="plan-verdict bad">Not worth it at the current size: the round trip ends ' + fmtUsdSmart(r.net) + ' after fees and gas, so nobody profits from closing this gap.</span>';
      return '<div class="plan-row' + (r.profitable ? " good" : "") + '">' +
        '<div class="plan-name"><b>' + esc(r.label) + '</b><span class="muted small">' + fmtPrice(r.price) + (r.dust ? ' · <span class="dust-tag">dust</span>' : "") + '</span></div>' +
        '<div class="plan-gap">' + gapBar(r.gapBefore, r.gapAfter, maxAbs) + '<span class="small"><span class="muted">gap</span> ' + pct(r.gapBefore) + ' <span class="muted">→</span> ' + pct(r.gapAfter) + '</span></div>' +
        '<div class="plan-action"><b>' + esc(action) + '</b><span class="muted small">≈ ' + fmtUsdSmart(r.inputUsd) + ' · receives ' + fmtAmt(r.amountOut, r.receiveAsset) + ' ' + esc(NAMES[r.receiveAsset]) + '</span>' +
        '<span class="small">Round trip: pays ' + fmtUsdSmart(r.costUsd) + ', gets back ' + fmtUsdSmart(r.proceedsUsd) + ', gas ≈ ' + fmtUsdSmart(r.gasUsd) + ' (' + r.swaps + ' swaps) · net <b class="' + (r.profitable ? "up" : "down") + '">' + fmtUsdSmart(r.net) + '</b></span>' +
        verdict +
        '<a class="ext small" target="_blank" rel="noopener" href="' + swapLink(r.sellAsset, r.receiveAsset) + '">Swap ' + esc(NAMES[r.sellAsset]) + ' → ' + esc(NAMES[r.receiveAsset]) + ' on Astroport ↗</a></div>' +
        '</div>';
    }).join("");
    host.innerHTML = head + '<div class="plan-rows">' + rows + '</div>' +
      '<div class="legend plan-legend"><span><i style="background:#4c8dff"></i>Gap before</span><span><i class="dot-after"></i>Gap after the trade</span><span class="muted">Centre line = reference price</span></div>' +
      '<p class="muted small">Pool math: the trade size is found by simulation on each pool\'s concentrated-liquidity curve until its traded price (before fees) matches the reference. The round trip buys DEEPSTATE where it is cheaper and sells it where it is dearer, using the same size; LUNA legs convert through the LUNA/USDC.inj pool, and ampLUNA, WBTC and PAXG are valued at their USD price. Estimates, not advice.</p>';
  }

  function hook() {
    if (root.DS_UI && root.DS_UI.render && !root.DS_UI.__planner) {
      const orig = root.DS_UI.render;
      root.DS_UI.__planner = true;
      root.DS_UI.render = function (m, err) { orig(m, err); if (m) { model = m; try { render(); } catch (e) { console.warn("planner", e); } } };
    }
    const late = () => { const m = root.DS_ROUTES && root.DS_ROUTES.getModel && root.DS_ROUTES.getModel(); if (m && m !== model) { model = m; try { render(); } catch (e) { console.warn("planner", e); } } else if (model) { try { render(); } catch (e) {} } };
    setTimeout(late, 800); setTimeout(late, 5000); setInterval(late, 30000);
  }
  if (typeof document !== "undefined") { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", hook); else hook(); }
  root.DS_PLANNER = { plan, getLast: () => lastPlan };
})(typeof globalThis !== "undefined" ? globalThis : this);
