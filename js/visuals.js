// Iteration 4 visuals: health ring, pool network map, price history, depth curves,
// spread heatmap, activity feed and supply/burn timeline.
// Reads the dashboard model produced by js/data.js and the event history from data/history.json.
(function (root) {
  const C = () => root.DS_CONFIG;
  const M = () => root.DS_MATH;
  const E = () => root.DS_EVENTS;
  const POOL_COLORS = { USDC: "#4c8dff", LUNA: "#e5484d", ampLUNA: "#38d1d6", PAXG: "#f2b63d", WBTC: "#b48cff" };
  const LEVEL_COLORS = { green: "#2fd18b", amber: "#f2b63d", red: "#f0525f", grey: "#6b7689" };
  const charts = {};
  let model = null;
  let hist = null; // { records, quoteHistory, generatedAt, coverage, source }
  let histRange = "24h", histStyle = "line";
  const reduced = root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmtPrice = (v) => v == null || !isFinite(v) ? "—" : "$" + Number(v).toPrecision(5);
  const fmtNum = (v, d) => v == null || !isFinite(v) ? "—" : Number(v).toLocaleString("en-US", { maximumFractionDigits: d == null ? 2 : d });
  function fmtUsd(v) {
    if (v == null || !isFinite(v)) return "—";
    const a = Math.abs(v);
    const sign = v < 0 ? "-" : "";
    if (a !== 0 && a < 0.01) return sign + "$" + a.toPrecision(2);
    if (a < 1000) return sign + "$" + a.toFixed(2);
    return sign + "$" + a.toLocaleString("en-US", { maximumFractionDigits: 0 });
  }
  function awst(sec) {
    const d = new Date(sec * 1000 + 8 * 3600 * 1000);
    const p = (n) => String(n).padStart(2, "0");
    return p(d.getUTCDate()) + "/" + p(d.getUTCMonth() + 1) + " " + p(d.getUTCHours()) + ":" + p(d.getUTCMinutes());
  }
  function ago(sec) {
    const s = Math.max(0, Date.now() / 1000 - sec);
    if (s < 3600) return Math.round(s / 60) + " min ago";
    if (s < 86400) return (s / 3600).toFixed(1) + " h ago";
    return (s / 86400).toFixed(1) + " d ago";
  }
  const txUrl = (tx) => "https://www.mintscan.io/terra/tx/" + tx;
  const poolLabel = (k) => { const p = C().pools.find((x) => x.key === k); return p ? p.label : k; };
  const quoteName = (k) => { const p = C().pools.find((x) => x.key === k); return p ? (p.quote === "USDC" ? "USDC.inj" : p.quote) : k; };

  // ---------- Health ring ----------
  let lastScore = null;
  const COMP_COLORS = { spread: "#4c8dff", depth: "#38d1d6", validator: "#b48cff", balance: "#f2b63d" };
  function renderRing(m) {
    const el = document.getElementById("healthRing");
    const h = m && m.health;
    if (!el) return;
    if (!h || h.score == null) { el.innerHTML = ""; return; }
    const size = 210, cx = size / 2, cy = size / 2;
    const R = 92, sw = 14, r2 = 72, sw2 = 9;
    const circ = 2 * Math.PI * R;
    const score = Math.max(0, Math.min(100, h.score));
    const col = score >= 75 ? "#2fd18b" : score >= 45 ? "#f2b63d" : "#f0525f";
    const label = score >= 75 ? "Healthy" : score >= 45 ? "Needs attention" : "Weak";
    const comps = h.components || [];
    const n = comps.length || 4;
    const c2 = 2 * Math.PI * r2;
    const gap = 6;
    const segLen = c2 / n - gap;
    let segs = "";
    comps.forEach((c, i) => {
      const v = c.score == null ? 0 : Math.max(0, Math.min(100, c.score));
      const rot = -90 + (360 / n) * i + (gap / c2) * 180;
      segs += '<circle class="ring-track" cx="' + cx + '" cy="' + cy + '" r="' + r2 + '" stroke-width="' + sw2 + '" stroke-dasharray="' + segLen.toFixed(2) + " " + (c2 - segLen).toFixed(2) + '" transform="rotate(' + rot.toFixed(2) + " " + cx + " " + cy + ')"/>';
      segs += '<circle class="ring-seg" data-len="' + (segLen * v / 100).toFixed(2) + '" data-rest="' + (c2 - segLen * v / 100).toFixed(2) + '" cx="' + cx + '" cy="' + cy + '" r="' + r2 + '" stroke="' + (COMP_COLORS[c.key] || "#8b97ad") + '" stroke-width="' + sw2 + '" stroke-dasharray="0 ' + c2.toFixed(2) + '" transform="rotate(' + rot.toFixed(2) + " " + cx + " " + cy + ')"><title>' + esc(c.label) + ": " + (c.score == null ? "n/a" : Math.round(c.score)) + "</title></circle>";
    });
    const changed = lastScore != null && Math.round(lastScore) !== Math.round(score);
    const from = lastScore == null ? 0 : lastScore;
    el.innerHTML = '<svg viewBox="0 0 ' + size + " " + size + '" width="' + size + '" height="' + size + '" role="img" aria-label="Token health ' + Math.round(score) + ' of 100">' +
      '<circle class="ring-track" cx="' + cx + '" cy="' + cy + '" r="' + R + '" stroke-width="' + sw + '"/>' +
      '<circle class="ring-main' + (changed && !reduced ? " pulse" : "") + '" cx="' + cx + '" cy="' + cy + '" r="' + R + '" stroke="' + col + '" stroke-width="' + sw + '" stroke-linecap="round" stroke-dasharray="' + circ.toFixed(2) + " " + circ.toFixed(2) + '" stroke-dashoffset="' + (circ * (1 - from / 100)).toFixed(2) + '" transform="rotate(-90 ' + cx + " " + cy + ')"/>' +
      segs +
      '<text x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle" class="ring-score" fill="' + col + '">' + Math.round(from) + "</text>" +
      '<text x="' + cx + '" y="' + (cy + 26) + '" text-anchor="middle" class="ring-label">' + label + "</text></svg>" +
      '<div class="ring-legend">' + comps.map((c) => '<span><i style="background:' + (COMP_COLORS[c.key] || "#8b97ad") + '"></i>' + esc(c.label) + "</span>").join("") + "</div>";
    const main = el.querySelector(".ring-main");
    const txt = el.querySelector(".ring-score");
    requestAnimationFrame(() => requestAnimationFrame(() => {
      main.style.strokeDashoffset = (circ * (1 - score / 100)).toFixed(2);
      el.querySelectorAll(".ring-seg").forEach((s) => { s.style.strokeDasharray = s.dataset.len + " " + s.dataset.rest; });
    }));
    if (reduced || from === score) txt.textContent = Math.round(score);
    else {
      const t0 = performance.now(), dur = 900;
      const step = (now) => {
        const k = Math.min(1, (now - t0) / dur);
        const e = 1 - Math.pow(1 - k, 3);
        txt.textContent = Math.round(from + (score - from) * e);
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
    lastScore = score;
  }

  // ---------- Pool network map ----------
  function pairLevel(m, a, b) {
    const P = m.routes && m.routes.pairs;
    if (!P) return null;
    return P[a + "|" + b] || P[b + "|" + a] || null;
  }
  function renderNetwork(m) {
    const el = document.getElementById("networkMap");
    if (!el || !m) return;
    const W = 640, H = 440, cx = W / 2, cy = H / 2 + 6;
    const pools = m.pools;
    const tvls = pools.map((p) => Math.max(p.tvlUsd || 0, 0.001));
    const lg = (v) => Math.log10(Math.max(v, 0.001));
    const lo = Math.min(...tvls.map(lg)), hi = Math.max(...tvls.map(lg));
    const thick = (v) => { const k = hi > lo ? (lg(v) - lo) / (hi - lo) : 1; return 2 + 12 * k; };
    let edges = "", nodes = "";
    pools.forEach((p, i) => {
      const ang = -Math.PI / 2 + (2 * Math.PI * i) / pools.length;
      const rx = 225, ry = 160;
      const x = cx + rx * Math.cos(ang), y = cy + ry * Math.sin(ang);
      const e = p.key === "USDC" ? null : pairLevel(m, p.key, "USDC");
      const lvl = p.key === "USDC" ? "ref" : e ? e.level : "grey";
      const col = lvl === "ref" ? "#4c8dff" : LEVEL_COLORS[lvl] || "#6b7689";
      const gap = p.key !== "USDC" && m.routes && m.routes.traded && m.routes.traded[p.key] != null && m.routes.traded.USDC != null ? M().spreadPct(m.routes.traded[p.key], m.routes.traded.USDC) : null;
      const tip = p.label + " · TVL " + fmtUsd(p.tvlUsd) + " · traded " + fmtPrice(p.tradedUsd != null ? p.tradedUsd : p.priceUsd) + (p.key === "USDC" ? " · reference pool" : gap != null ? " · gap vs USDC.inj " + gap.toFixed(2) + "%" : "");
      edges += '<line class="net-edge" x1="' + cx + '" y1="' + cy + '" x2="' + x.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="' + col + '" stroke-width="' + thick(p.tvlUsd || 0).toFixed(1) + '" data-tip="' + esc(tip) + '"><title>' + esc(tip) + "</title></line>";
      const r = 30 + 10 * ((thick(p.tvlUsd || 0) - 2) / 12);
      nodes += '<g class="net-node" tabindex="0" data-tip="' + esc(tip) + '"><circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + r.toFixed(1) + '" fill="#111827" stroke="' + (POOL_COLORS[p.key] || "#8b97ad") + '" stroke-width="3"/>' +
        '<text x="' + x.toFixed(1) + '" y="' + (y - 2).toFixed(1) + '" text-anchor="middle" class="net-q">' + esc(quoteName(p.key)) + "</text>" +
        '<text x="' + x.toFixed(1) + '" y="' + (y + 14).toFixed(1) + '" text-anchor="middle" class="net-tvl">' + fmtUsd(p.tvlUsd) + "</text><title>" + esc(tip) + "</title></g>";
    });
    el.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Pool network map">' + edges + nodes +
      '<circle cx="' + cx + '" cy="' + cy + '" r="52" fill="#1a1020" stroke="#e5484d" stroke-width="3"/>' +
      '<text x="' + cx + '" y="' + (cy - 2) + '" text-anchor="middle" class="net-center">DEEPSTATE</text>' +
      '<text x="' + cx + '" y="' + (cy + 16) + '" text-anchor="middle" class="net-tvl">' + fmtPrice(m.refPrice) + "</text></svg>";
  }
  function bindTips() {
    const map = document.getElementById("networkMap");
    const tip = document.getElementById("networkTip");
    if (!map || !tip) return;
    const show = (target, x, y) => {
      const t = target.closest && target.closest("[data-tip]");
      if (!t) { tip.hidden = true; return; }
      tip.textContent = t.getAttribute("data-tip");
      const box = map.getBoundingClientRect();
      tip.style.left = Math.max(4, Math.min(box.width - 200, x - box.left + 10)) + "px";
      tip.style.top = Math.max(4, y - box.top + 12) + "px";
      tip.hidden = false;
    };
    map.addEventListener("pointermove", (ev) => show(ev.target, ev.clientX, ev.clientY));
    map.addEventListener("pointerdown", (ev) => show(ev.target, ev.clientX, ev.clientY));
    map.addEventListener("pointerleave", () => { tip.hidden = true; });
    map.addEventListener("focusin", (ev) => { const t = ev.target.closest("[data-tip]"); if (t) { const r = t.getBoundingClientRect(); show(t, r.left + r.width / 2, r.bottom); } });
  }

  // ---------- Spread heatmap ----------
  function renderHeat(m) {
    const el = document.getElementById("heatGrid");
    if (!el || !m) return;
    const pools = m.pools;
    const n = pools.length;
    let html = '<div class="heat-row" style="grid-template-columns: minmax(110px, 1.4fr) repeat(' + n + ', 1fr)"><div class="heat-h"></div>' + pools.map((p) => '<div class="heat-h">' + esc(quoteName(p.key)) + "</div>").join("") + "</div>";
    for (const r of pools) {
      html += '<div class="heat-row" style="grid-template-columns: minmax(110px, 1.4fr) repeat(' + n + ', 1fr)"><div class="heat-h row">' + esc(quoteName(r.key)) + "</div>";
      for (const c of pools) {
        if (r === c) { html += '<div class="heat-cell diag"></div>'; continue; }
        if (r.tradedUsd == null || c.tradedUsd == null) { html += '<div class="heat-cell lvl-grey"><span>n/a</span></div>'; continue; }
        const pct = (r.tradedUsd / c.tradedUsd - 1) * 100;
        const e = pairLevel(m, r.key, c.key);
        const lvl = e ? e.level : "grey";
        const tip = quoteName(r.key) + " vs " + quoteName(c.key) + ": " + (pct >= 0 ? "+" : "") + pct.toFixed(2) + "%" + (e && e.route ? " · best route buy in " + quoteName(e.route.buyKey) + ", sell in " + quoteName(e.route.sellKey) + ", net " + fmtUsd(e.route.net) : "");
        const op = Math.min(1, 0.35 + Math.abs(pct) / 12);
        html += '<div class="heat-cell lvl-' + lvl + '" tabindex="0" style="--op:' + op.toFixed(2) + '" title="' + esc(tip) + '" data-tip="' + esc(tip) + '"><span>' + (pct >= 0 ? "+" : "") + pct.toFixed(1) + "%</span></div>";
      }
      html += "</div>";
    }
    html += '<div class="heat-tip muted small" id="heatTip">Hover or tap a cell to see the gap and best route.</div>';
    el.innerHTML = html;
  }
  function bindHeat() {
    const el = document.getElementById("heatGrid");
    if (!el) return;
    const set = (ev) => { const c = ev.target.closest("[data-tip]"); const t = document.getElementById("heatTip"); if (c && t) t.textContent = c.getAttribute("data-tip"); };
    el.addEventListener("pointerover", set);
    el.addEventListener("pointerdown", set);
    el.addEventListener("focusin", set);
  }

  // ---------- Depth curves ----------
  function renderCurves(m) {
    const cv = document.getElementById("curvesChart");
    if (!cv || !root.Chart || !m) return;
    const sizes = [];
    for (let e = 0; e <= 40; e++) sizes.push(Math.pow(10, e / 10)); // $1 .. $10,000
    const ds = [];
    for (const p of m.pools) {
      if (!p.pclParams || p.deepstate == null || p.quoteUsd == null) continue;
      const pool = { xs: [p.deepstate, p.quoteAmount], p: p.pclParams };
      let traded;
      try { traded = 1 / M().tradedPriceInQuote({ pool }); } catch (err) { continue; } // quote per DS
      if (!(traded > 0)) continue;
      const buy = [], sell = [];
      for (const usd of sizes) {
        const q = usd / p.quoteUsd;
        try {
          const out = M().pclSwap(pool, 1, q);
          const imp = out >= M().MIN_TRADE && q >= M().MIN_TRADE ? ((q / out) / traded - 1) * 100 : null;
          buy.push({ x: usd, y: imp != null && isFinite(imp) ? Math.max(imp, 0.001) : null });
        } catch (e) { buy.push({ x: usd, y: null }); }
        try {
          const dsIn = usd / (traded * p.quoteUsd);
          const qOut = M().pclSwap(pool, 0, dsIn);
          const imp = qOut >= M().MIN_TRADE && dsIn >= M().MIN_TRADE ? (1 - (qOut / dsIn) / traded) * 100 : null;
          sell.push({ x: usd, y: imp != null && isFinite(imp) ? Math.max(imp, 0.001) : null });
        } catch (e) { sell.push({ x: usd, y: null }); }
      }
      const col = POOL_COLORS[p.key] || "#8b97ad";
      ds.push({ label: quoteName(p.key) + " buy", data: buy, borderColor: col, backgroundColor: col, borderWidth: 2, pointRadius: 0, tension: 0.2 });
      ds.push({ label: quoteName(p.key) + " sell", data: sell, borderColor: col, backgroundColor: col, borderWidth: 2, borderDash: [6, 4], pointRadius: 0, tension: 0.2 });
    }
    if (charts.curves) charts.curves.destroy();
    charts.curves = new root.Chart(cv, {
      type: "line",
      data: { datasets: ds },
      options: {
        responsive: true, maintainAspectRatio: false, animation: reduced ? false : { duration: 500 }, parsing: false,
        interaction: { mode: "nearest", intersect: false },
        plugins: { legend: { labels: { color: "#c3ccdd", boxWidth: 18, font: { size: 11 } } }, tooltip: { callbacks: { title: (it) => "$" + fmtNum(it[0].parsed.x, 2) + " trade", label: (c) => c.dataset.label + ": " + (c.parsed.y == null ? "cannot fill" : c.parsed.y.toFixed(2) + "% impact") } } },
        scales: {
          x: { type: "logarithmic", min: 1, max: 10000, title: { display: true, text: "Trade size (USD)", color: "#8b97ad" }, ticks: { color: "#8b97ad", callback: (v) => { const n = Number(v); return [1, 10, 100, 1000, 10000].includes(n) ? "$" + fmtNum(n, 0) : ""; } }, grid: { color: "#1b2436" } },
          y: { type: "logarithmic", min: 0.1, max: 100, title: { display: true, text: "Price impact + fee (%)", color: "#8b97ad" }, ticks: { color: "#8b97ad", callback: (v) => [0.1, 1, 10, 100].includes(Number(v)) ? v + "%" : "" }, grid: { color: "#1b2436" } },
        },
      },
    });
  }

  // ---------- History loading ----------
  const CACHE_KEY = "ds_events_v1";
  function readCache() { try { const s = localStorage.getItem(CACHE_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
  function writeCache(h) { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), records: h.records, quoteHistory: h.quoteHistory, generatedAt: h.generatedAt, coverage: h.coverage })); } catch (e) {} }

  function fallbackPrices() {
    const fb = {};
    if (!model) return fb;
    fb.LUNA = model.lunaUsd;
    fb.ampRate = model.ampRate;
    for (const p of model.pools) if (p.quoteUsd != null) fb[p.key] = p.quoteUsd;
    return fb;
  }

  async function loadHistory(topUpOnly) {
    const cached = readCache();
    if (!hist && cached && cached.records) { hist = { ...cached, source: "cache" }; renderHistoryAll(); }
    if (!topUpOnly || !hist || !hist.coverage) {
      try {
        const res = await fetch("data/history.json", { cache: "no-cache" });
        if (res.ok) {
          const d = await res.json();
          const merged = E().dedupe([...(hist ? hist.records : []), ...(d.records || [])]);
          hist = { records: merged, quoteHistory: d.quoteHistory || (hist && hist.quoteHistory), generatedAt: d.generatedAt, coverage: d.coverage, tokenCreatedAt: d.tokenCreatedAt, source: "file" };
        }
      } catch (e) {}
    }
    // Client-side top-up: newest page (100 txs) for each pool and the token.
    const fresh = [];
    let okCount = 0;
    const addrs = C().pools.map((p) => p.address).concat([C().token.contract]);
    await Promise.all(addrs.map(async (a) => {
      try { const pg = await E().fetchPage(a, 1); okCount++; for (const r of pg.txs) fresh.push(...E().parseTx(r)); } catch (e) {}
    }));
    if (okCount) {
      hist = hist || { records: [], quoteHistory: null, source: "live" };
      hist.records = E().dedupe([...hist.records, ...fresh]);
      hist.topUpAt = new Date().toISOString();
      hist.topUpOk = okCount === addrs.length;
    }
    if (hist) {
      const qh = hist.quoteHistory;
      const newest = qh && qh.LUNA && qh.LUNA.length ? qh.LUNA[qh.LUNA.length - 1][0] : 0;
      if (Date.now() / 1000 - newest > 3 * 3600) {
        try { const q = await E().fetchQuoteHistory(8); if (q && q.LUNA) hist.quoteHistory = q; } catch (e) {}
      }
      writeCache(hist);
      renderHistoryAll();
    } else {
      const note = document.getElementById("histNote");
      if (note) note.textContent = "Swap history unavailable right now.";
    }
  }

  function swapUsd(r) {
    const q = E().quoteUsdAt(r.pool, r.t, hist && hist.quoteHistory, fallbackPrices());
    if (q == null) return { price: null, vol: null };
    return { price: r.pq * q, vol: r.quote * q };
  }

  const candlePlugin = {
    id: "candles",
    afterDatasetsDraw(chart) {
      const di = chart.data.datasets.findIndex((d) => d.candle === true);
      if (di < 0) return;
      const meta = chart.getDatasetMeta(di);
      const xs = chart.scales.x, ys = chart.scales.y;
      const ctx = chart.ctx;
      const w = Math.max(3, Math.min(18, (xs.width / Math.max(1, chart.data.labels.length)) * 0.6));
      ctx.save();
      meta.data.forEach((el, i) => {
        const r = chart.data.datasets[di].data[i];
        if (!r) return;
        const x = xs.getPixelForValue(r.x);
        const up = r.c >= r.o;
        const col = up ? "#2fd18b" : "#f0525f";
        ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(x, ys.getPixelForValue(r.h)); ctx.lineTo(x, ys.getPixelForValue(r.l)); ctx.stroke();
        const y1 = ys.getPixelForValue(Math.max(r.o, r.c)), y2 = ys.getPixelForValue(Math.min(r.o, r.c));
        ctx.fillRect(x - w / 2, y1, w, Math.max(1.5, y2 - y1));
      });
      ctx.restore();
    },
  };

  function renderHistory() {
    const cv = document.getElementById("histChart");
    const note = document.getElementById("histNote");
    const stats = document.getElementById("histStats");
    if (!cv || !hist || !root.Chart) return;
    const span = histRange === "24h" ? 86400 : 7 * 86400;
    const now = Date.now() / 1000;
    const start = now - span;
    const swaps = hist.records.filter((r) => r.kind === "swap" && r.t >= start).map((r) => ({ ...r, ...swapUsd(r) })).filter((r) => r.price != null);
    const bucket = histRange === "24h" ? 3600 : 6 * 3600;
    const nb = Math.ceil(span / bucket);
    const b0 = Math.floor(start / bucket) * bucket;
    const vol = new Array(nb + 1).fill(0);
    const ohlc = new Array(nb + 1).fill(null);
    for (const s of swaps) {
      const i = Math.min(nb, Math.max(0, Math.floor((s.t - b0) / bucket)));
      vol[i] += s.vol || 0;
      const c = ohlc[i];
      if (!c) ohlc[i] = { o: s.price, h: s.price, l: s.price, c: s.price };
      else { c.h = Math.max(c.h, s.price); c.l = Math.min(c.l, s.price); c.c = s.price; }
    }
    const labels = vol.map((_, i) => awst(b0 + i * bucket));
    const totalVol = swaps.reduce((a, s) => a + (s.vol || 0), 0);
    const buys = swaps.filter((s) => s.side === "buy").length;
    stats.innerHTML = '<div><span class="muted">Swaps ' + histRange + '</span><b>' + swaps.length + '</b><span class="muted small">' + buys + " buys · " + (swaps.length - buys) + " sells</span></div>" +
      '<div><span class="muted">Volume ' + histRange + '</span><b>' + fmtUsd(totalVol) + '</b><span class="muted small">quote side, USD</span></div>' +
      '<div><span class="muted">Last swap</span><b>' + (swaps.length ? fmtPrice(swaps[swaps.length - 1].price) : "—") + '</b><span class="muted small">' + (swaps.length ? ago(swaps[swaps.length - 1].t) : "none in window") + "</span></div>";
    const datasets = [{ type: "bar", label: "Volume (USD)", data: vol.map((v, i) => ({ x: i, y: v })), backgroundColor: "rgba(76, 141, 255, 0.35)", yAxisID: "v", order: 3, barPercentage: 0.9, categoryPercentage: 1 }];
    if (histStyle === "line") {
      for (const p of C().pools) {
        const pts = swaps.filter((s) => s.pool === p.key).map((s) => ({ x: (s.t - b0) / bucket - 0.5, y: s.price, s }));
        if (pts.length) datasets.push({ type: "line", label: quoteName(p.key), data: pts, borderColor: POOL_COLORS[p.key], backgroundColor: POOL_COLORS[p.key], pointRadius: 3, borderWidth: 1.5, showLine: true, tension: 0.15, yAxisID: "y", order: 1 });
      }
      // combined line through all swaps in time order, faint
      datasets.push({ type: "line", label: "All pools", data: swaps.map((s) => ({ x: (s.t - b0) / bucket - 0.5, y: s.price })), borderColor: "rgba(230, 236, 245, 0.35)", pointRadius: 0, borderWidth: 1, yAxisID: "y", order: 2 });
    } else {
      const cs = [];
      ohlc.forEach((c, i) => { if (c) cs.push({ x: i, y: c.c, o: c.o, h: c.h, l: c.l, c: c.c }); });
      datasets.push({ type: "scatter", candle: true, label: "Price (USD)", data: cs, pointRadius: 0, pointHoverRadius: 4, yAxisID: "y", order: 1 });
    }
    if (charts.hist) charts.hist.destroy();
    charts.hist = new root.Chart(cv, {
      plugins: [candlePlugin],
      data: { labels, datasets },
      options: {
        responsive: true, maintainAspectRatio: false, animation: reduced ? false : { duration: 500 },
        plugins: {
          legend: { labels: { color: "#c3ccdd", boxWidth: 14, font: { size: 11 }, filter: (l) => l.text !== "All pools" } },
          tooltip: { callbacks: {
            title: (it) => it[0].dataset.type === "bar" ? labels[it[0].parsed.x] + " AWST" : "",
            label: (c) => {
              if (c.dataset.type === "bar") return "Volume " + fmtUsd(c.parsed.y);
              if (c.dataset.candle) { const r = c.raw; return "O " + fmtPrice(r.o) + " H " + fmtPrice(r.h) + " L " + fmtPrice(r.l) + " C " + fmtPrice(r.c); }
              const s = c.raw.s;
              return s ? quoteName(s.pool) + " " + s.side + " · " + fmtPrice(s.price) + " · " + fmtUsd(s.vol) + " · " + awst(s.t) + " AWST" : "";
            },
          } },
        },
        scales: {
          x: { type: "linear", min: -0.5, max: nb + 0.5, ticks: { color: "#8b97ad", maxTicksLimit: histRange === "24h" ? 8 : 7, callback: (v) => { const i = Math.round(v + 0.5); return labels[i] ? (histRange === "24h" ? labels[i].slice(6) : labels[i].slice(0, 5)) : ""; } }, grid: { color: "#1b2436" } },
          y: { position: "left", beginAtZero: false, ticks: { color: "#8b97ad", callback: (v) => "$" + Number(v).toPrecision(4) }, grid: { color: "#1b2436" } },
          v: { position: "right", beginAtZero: true, grid: { display: false }, ticks: { color: "#5f7fb8", callback: (v) => fmtUsd(v) } },
        },
      },
    });
    const gen = hist.generatedAt ? new Date(hist.generatedAt) : null;
    note.textContent = "Built from on-chain swap events in the five pools" + (swaps.length ? "" : " (no swaps in this window)") + ". Each point is a swap's execution price (fees included), converted to USD: USDC.inj at $1; LUNA at the CoinGecko hourly LUNA price for that time; ampLUNA at that LUNA price × the current Eris exchange rate; WBTC and PAXG at their CoinGecko hourly USD price. If a historical price is missing, the current price is used. Volume is the quote side of each swap in USD. History file updated " + (gen ? awst(gen.getTime() / 1000) + " AWST" : "—") + (hist.topUpAt ? ", topped up live in your browser" : "") + ".";
    note.textContent = note.textContent.replace("in your browser", "in this browser");
  }

  // ---------- Activity feed ----------
  function renderFeed() {
    const el = document.getElementById("feedList");
    if (!el || !hist) return;
    const rows = hist.records.filter((r) => r.kind !== "burn").slice().sort((a, b) => b.t - a.t).slice(0, 30);
    const fb = fallbackPrices();
    el.innerHTML = rows.map((r) => {
      let cls = "neutral", icon = "•", title = "", detail = "";
      const q = E().quoteUsdAt(r.pool, r.t, hist.quoteHistory, fb);
      if (r.kind === "swap") {
        const u = swapUsd(r);
        cls = r.side === "buy" ? "buy" : "sell";
        icon = r.side === "buy" ? "▲" : "▼";
        title = (r.side === "buy" ? "Buy" : "Sell") + " DEEPSTATE · " + poolLabel(r.pool);
        detail = fmtNum(r.ds, 2) + " DEEPSTATE for " + fmtNum(r.quote, r.quote < 0.001 ? 8 : 4) + " " + quoteName(r.pool) + " · " + fmtUsd(u.vol) + " · " + fmtPrice(u.price);
      } else {
        cls = r.kind === "provide" ? "provide" : "withdraw";
        icon = r.kind === "provide" ? "+" : "−";
        const usd = (fb[r.pool] != null || r.pool === "USDC") ? r.ds * (model && model.refPrice || 0) + r.quote * (r.pool === "USDC" ? 1 : fb[r.pool] || 0) : null;
        title = (r.kind === "provide" ? "Add liquidity" : "Remove liquidity") + " · " + poolLabel(r.pool);
        detail = fmtNum(r.ds, 2) + " DEEPSTATE + " + fmtNum(r.quote, r.quote < 0.001 ? 8 : 4) + " " + quoteName(r.pool) + (usd != null ? " · ≈ " + fmtUsd(usd) + " at current prices" : "");
      }
      return '<div class="feed-row ' + cls + '"><span class="feed-ico">' + icon + '</span><div class="feed-main"><div class="feed-title">' + esc(title) + '</div><div class="feed-detail muted">' + esc(detail) + '</div></div>' +
        '<div class="feed-time"><span title="' + awst(r.t) + ' AWST">' + ago(r.t) + '</span><a class="ext" target="_blank" rel="noopener" href="' + txUrl(r.tx) + '">tx ' + esc(r.tx.slice(0, 6)) + "</a></div></div>";
    }).join("") || '<p class="muted">No recent activity found.</p>';
    const st = document.getElementById("feedStatus");
    if (st) st.textContent = "Swaps and liquidity changes · newest first · updated " + awst(Date.now() / 1000) + " AWST";
  }

  // ---------- Supply / burn timeline ----------
  function renderSupplyTimeline() {
    const cv = document.getElementById("supplyChart");
    if (!cv || !hist || !root.Chart) return;
    const max = C().token.maxSupply;
    const burns = hist.records.filter((r) => r.kind === "burn").sort((a, b) => a.t - b.t);
    const created = Date.parse(hist.tokenCreatedAt || C().token.createdAt) / 1000;
    const pts = [{ x: created * 1000, y: max }];
    let supply = max;
    for (const b of burns) {
      pts.push({ x: b.t * 1000, y: supply });
      supply -= b.amount;
      pts.push({ x: b.t * 1000, y: supply, burn: b });
    }
    const current = model && model.supply != null ? model.supply : null;
    pts.push({ x: Date.now(), y: current != null ? current : supply });
    if (charts.supply) charts.supply.destroy();
    charts.supply = new root.Chart(cv, {
      type: "line",
      data: { datasets: [
        { label: "Total supply", data: pts, borderColor: "#e5484d", backgroundColor: "rgba(229,72,77,0.12)", fill: true, stepped: "before", pointRadius: pts.map((p) => (p.burn ? 5 : 0)), pointBackgroundColor: "#f2b63d", borderWidth: 2 },
      ] },
      options: {
        responsive: true, maintainAspectRatio: false, animation: reduced ? false : { duration: 500 },
        plugins: { legend: { display: false }, tooltip: { callbacks: { title: (it) => awst(it[0].parsed.x / 1000) + " AWST", label: (c) => c.raw.burn ? "Burn " + fmtNum(c.raw.burn.amount, 2) + " · supply " + fmtNum(c.parsed.y, 2) : "Supply " + fmtNum(c.parsed.y, 2) } } },
        scales: {
          x: { type: "linear", ticks: { color: "#8b97ad", maxTicksLimit: 6, callback: (v) => awst(v / 1000).slice(0, 5) }, grid: { color: "#1b2436" } },
          y: { ticks: { color: "#8b97ad", callback: (v) => fmtNum(v, 0) }, grid: { color: "#1b2436" } },
        },
      },
    });
    const burned = burns.reduce((a, b) => a + b.amount, 0);
    document.getElementById("burnList").innerHTML = burns.slice().reverse().map((b) => '<div class="burn-row"><span class="burn-amt">−' + fmtNum(b.amount, 2) + ' DEEPSTATE</span><span class="muted">' + awst(b.t) + ' AWST</span><a class="ext" target="_blank" rel="noopener" href="' + txUrl(b.tx) + '">tx ' + esc(b.tx.slice(0, 6)) + "</a></div>").join("");
    const complete = current != null && Math.abs(max - burned - current) < 0.01;
    const cov = hist.coverage && hist.coverage.TOKEN;
    document.getElementById("supplyNote").textContent = burns.length + " burn" + (burns.length === 1 ? "" : "s") + " found, " + fmtNum(burned, 2) + " DEEPSTATE in total. " +
      (complete ? "Verified complete: " + fmtNum(max, 0) + " maximum minus all burns equals the current on-chain supply of " + fmtNum(current, 2) + "." : "Supply check: " + fmtNum(max, 0) + " minus burns = " + fmtNum(max - burned, 2) + (current != null ? ", current supply " + fmtNum(current, 2) : "") + ". Some burns may be missing.") +
      (cov && cov.complete === false ? " The token transaction index was only partly readable." : "");
  }

  function renderHistoryAll() {
    renderHistory();
    renderFeed();
    renderSupplyTimeline();
  }

  function onModel(m) {
    model = m;
    if (!m) return;
    renderRing(m);
    renderNetwork(m);
    renderHeat(m);
    lazyCurves(m);
    if (hist) renderHistoryAll();
  }

  // Depth curves are drawn when the panel approaches the viewport.
  let curvesDone = false;
  function lazyCurves(m) {
    const panel = document.getElementById("curvesPanel");
    if (!panel) return;
    if (curvesDone || !("IntersectionObserver" in root)) { renderCurves(m); curvesDone = true; return; }
    if (panel.dataset.watching) return;
    panel.dataset.watching = "1";
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); curvesDone = true; renderCurves(model); }
    }, { rootMargin: "300px" });
    io.observe(panel);
  }

  function bindControls() {
    document.addEventListener("click", (ev) => {
      const b = ev.target.closest && ev.target.closest("#histRange button, #histStyle button");
      if (!b) return;
      if (b.parentElement.id === "histRange") { histRange = b.dataset.range; }
      else { histStyle = b.dataset.style; }
      b.parentElement.querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
      renderHistory();
    });
  }

  function start() {
    bindControls();
    bindTips();
    bindHeat();
    // Hook into the existing UI render without changing its internals.
    if (root.DS_UI && root.DS_UI.render) {
      const orig = root.DS_UI.render;
      root.DS_UI.render = function (m, err) { orig(m, err); try { onModel(m); } catch (e) { console.warn("visuals", e); } };
    }
    const kick = () => loadHistory(false).catch((e) => console.warn("history", e));
    if ("requestIdleCallback" in root) root.requestIdleCallback(kick, { timeout: 2500 }); else setTimeout(kick, 800);
    setInterval(() => { if (!document.hidden) loadHistory(true).catch(() => {}); }, C().refreshMs || 30000);
  }
  start();

  root.DS_VISUALS = { onModel, loadHistory, getHistory: () => hist };
})(typeof globalThis !== "undefined" ? globalThis : this);
