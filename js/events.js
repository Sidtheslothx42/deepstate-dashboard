// On-chain event history: swaps, liquidity changes and burns, parsed from tx search results.
// Only pool, direction, sizes, price, time and tx hash are kept. Trader addresses are never stored.
// Works in the browser and in Node (used by scripts/build-history.mjs).
(function (root) {
  const C = () => root.DS_CONFIG;

  function poolByAddress() {
    const m = {};
    for (const p of C().pools) m[p.address] = p;
    return m;
  }
  function assetDecimals() {
    const cfg = C();
    const m = { [cfg.token.contract]: cfg.token.decimals };
    for (const k of Object.keys(cfg.assets)) {
      const a = cfg.assets[k];
      m[a.id] = a.decimals;
    }
    return m;
  }
  function parseAssets(str, decs) {
    const out = {};
    if (!str) return out;
    for (const part of String(str).split(",")) {
      const mm = part.trim().match(/^(\d+)(.+)$/);
      if (!mm) continue;
      const d = decs[mm[2]];
      out[mm[2]] = d == null ? Number(mm[1]) : Number(mm[1]) / Math.pow(10, d);
    }
    return out;
  }

  // Extract compact records from one tx response. Returns [] for failed txs.
  function parseTx(r) {
    const cfg = C();
    if (!r || (r.code && r.code !== 0)) return [];
    const pools = poolByAddress();
    const decs = assetDecimals();
    const token = cfg.token.contract;
    const t = Math.floor(Date.parse(r.timestamp) / 1000);
    const out = [];
    let idx = 0;
    for (const e of r.events || []) {
      if (e.type !== "wasm") continue;
      const a = {};
      for (const x of e.attributes || []) a[x.key] = x.value;
      const addr = a._contract_address;
      const pool = pools[addr];
      if (pool && a.action === "swap") {
        const offerIsDs = a.offer_asset === token;
        const dsBase = offerIsDs ? a.offer_amount : a.return_amount;
        const qBase = offerIsDs ? a.return_amount : a.offer_amount;
        const qd = cfg.assets[pool.quote] ? cfg.assets[pool.quote].decimals : 6;
        const ds = Number(dsBase) / Math.pow(10, cfg.token.decimals);
        const quote = Number(qBase) / Math.pow(10, qd);
        if (!(ds > 0) || !(quote > 0)) continue;
        out.push({ id: r.txhash + ":" + idx++, t, h: Number(r.height), tx: r.txhash, pool: pool.key, kind: "swap", side: offerIsDs ? "sell" : "buy", ds, quote, pq: quote / ds });
      } else if (pool && (a.action === "provide_liquidity" || a.action === "withdraw_liquidity")) {
        const assets = parseAssets(a.action === "provide_liquidity" ? a.assets : a.refund_assets, decs);
        const quoteId = cfg.assets[pool.quote] ? cfg.assets[pool.quote].id : null;
        out.push({ id: r.txhash + ":" + idx++, t, h: Number(r.height), tx: r.txhash, pool: pool.key, kind: a.action === "provide_liquidity" ? "provide" : "withdraw", ds: assets[token] || 0, quote: quoteId ? assets[quoteId] || 0 : 0 });
      } else if (addr === token && a.action === "burn") {
        out.push({ id: r.txhash + ":" + idx++, t, h: Number(r.height), tx: r.txhash, kind: "burn", amount: Number(a.amount) / Math.pow(10, cfg.token.decimals) });
      }
    }
    return out;
  }

  async function fetchJson(url, timeoutMs) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs || 30000) : null;
    try {
      const res = await fetch(url, { signal: ctrl ? ctrl.signal : undefined, headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  // One page (100 txs) of transactions touching a contract, newest first.
  async function fetchPage(address, page) {
    const q = encodeURIComponent("wasm._contract_address='" + address + "'");
    let lastErr = null;
    for (const base of C().lcds) {
      try {
        const d = await fetchJson(base + "/cosmos/tx/v1beta1/txs?query=" + q + "&order_by=ORDER_BY_DESC&limit=100&page=" + page);
        if (!Array.isArray(d.tx_responses)) throw new Error(d.message || "no tx_responses");
        return { txs: d.tx_responses, total: Number(d.total) || null };
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error("tx search failed");
  }

  // All pages for a contract (the LCD allows pages 1..100 at 100 txs each).
  async function fetchAll(address, maxPages) {
    const recs = [];
    let pages = 0, complete = false, total = null;
    for (let p = 1; p <= (maxPages || 100); p++) {
      let res;
      try { res = await fetchPage(address, p); } catch (e) { break; }
      pages++;
      total = res.total;
      for (const r of res.txs) recs.push(...parseTx(r));
      if (res.txs.length < 100) { complete = true; break; }
    }
    return { records: recs, pages, complete, total };
  }

  function dedupe(list) {
    const m = new Map();
    for (const r of list) if (r && r.id && !m.has(r.id)) m.set(r.id, r);
    return [...m.values()].sort((a, b) => a.t - b.t || (a.h - b.h));
  }

  // External USD price history (hourly) for quote assets. CoinGecko market_chart, CORS enabled.
  async function fetchQuoteHistory(days) {
    const ids = { LUNA: "terra-luna-2", WBTC: "wrapped-bitcoin", PAXG: "pax-gold" };
    const out = {};
    await Promise.all(Object.keys(ids).map(async (k) => {
      try {
        const d = await fetchJson("https://api.coingecko.com/api/v3/coins/" + ids[k] + "/market_chart?vs_currency=usd&days=" + (days || 8));
        out[k] = (d.prices || []).map((p) => [Math.floor(p[0] / 1000), p[1]]);
      } catch (e) { out[k] = null; }
    }));
    return out;
  }

  function interp(series, t) {
    if (!series || !series.length) return null;
    if (t <= series[0][0]) return series[0][1];
    if (t >= series[series.length - 1][0]) return series[series.length - 1][1];
    let lo = 0, hi = series.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (series[mid][0] <= t) lo = mid; else hi = mid; }
    const a = series[lo], b = series[hi];
    return a[1] + (b[1] - a[1]) * ((t - a[0]) / (b[0] - a[0] || 1));
  }

  // USD value of one unit of a pool's quote asset at time t.
  function quoteUsdAt(poolKey, t, hist, fallback) {
    const fb = fallback || {};
    if (poolKey === "USDC") return 1;
    if (poolKey === "LUNA") return interp(hist && hist.LUNA, t) ?? fb.LUNA ?? null;
    if (poolKey === "ampLUNA") { const l = interp(hist && hist.LUNA, t) ?? fb.LUNA ?? null; return l != null && fb.ampRate != null ? l * fb.ampRate : fb.ampLUNA ?? null; }
    if (poolKey === "WBTC") return interp(hist && hist.WBTC, t) ?? fb.WBTC ?? null;
    if (poolKey === "PAXG") return interp(hist && hist.PAXG, t) ?? fb.PAXG ?? null;
    return null;
  }

  const api = { parseTx, fetchPage, fetchAll, dedupe, fetchQuoteHistory, quoteUsdAt, interp };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DS_EVENTS = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
