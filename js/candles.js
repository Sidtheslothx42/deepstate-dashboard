// Candlestick charts for each DEEPSTATE pair, built from that pool's own swaps,
// plus 30-minute reserve/price snapshots for buckets with no swaps. Never fills gaps with invented data.
(function (root) {
  "use strict";
  const C = () => root.DS_CONFIG;
  const PAIRS = ["USDC", "LUNA", "ampLUNA", "WBTC", "PAXG"];
  const LABEL = { USDC: "USDC.inj", LUNA: "LUNA", ampLUNA: "ampLUNA", WBTC: "WBTC", PAXG: "PAXG" };
  const COLORS = { USDC: "#4c8dff", LUNA: "#38d1d6", ampLUNA: "#b48cff", WBTC: "#f2b63d", PAXG: "#e6c76a" };
  let hist = null, metrics = null;
  const st = { pair: "USDC", interval: 3600, range: "7d", unit: "usd", view: null };
  let big = null, vol = null;
  const mini = {};
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const pad = (n) => String(n).padStart(2, "0");
  function utc(t, time) { const d = new Date(t * 1000); const s = d.getUTCDate() + " " + MON[d.getUTCMonth()] + " " + d.getUTCFullYear(); return time ? s + " " + pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()) + " UTC" : s; }
  const fmtP = (v) => (v == null || !isFinite(v) ? "—" : Number(v).toPrecision(4));
  const fmtUsd = (v) => (v == null ? "—" : "$" + Number(v).toLocaleString("en-US", { maximumFractionDigits: 2 }));
  const zoomAvailable = () => !!(root.Chart && root.Chart.registry && root.Chart.registry.plugins.get("zoom"));

  function fallbackPrices() {
    const fb = {};
    const m = root.DS_ROUTES && root.DS_ROUTES.getModel && root.DS_ROUTES.getModel();
    if (m) { fb.ampRate = m.ampRate; for (const p of m.pools || []) if (p.quoteUsd != null) fb[p.key] = p.quoteUsd; }
    return fb;
  }

  // Price observations for one pool: swaps (execution price) and snapshots (pool traded price).
  function observations(pair) {
    const E = root.DS_EVENTS;
    const fb = fallbackPrices();
    const out = [];
    for (const r of (hist && hist.records) || []) {
      if (r.pool !== pair || !(r.pq > 0)) continue;
      if (r.kind === "swap") {
        const q = E.quoteUsdAt(pair, r.t, hist.quoteHistory, fb);
        out.push({ t: r.t, quote: r.pq, usd: q != null ? r.pq * q : null, vol: q != null ? r.quote * q : 0, src: "swap" });
      }
    }
    for (const p of (metrics && metrics.points) || []) {
      const pp = p.pools && p.pools[pair];
      if (pp && pp.inQuote > 0) out.push({ t: p.t, quote: pp.inQuote, usd: pp.usd, vol: 0, src: "snapshot" });
    }
    out.sort((a, b) => a.t - b.t);
    return out;
  }

  function buildCandles(pair) {
    const obs = observations(pair);
    const field = st.unit === "usd" ? "usd" : "quote";
    const swaps = obs.filter((o) => o.src === "swap");
    const buckets = new Map();
    for (const o of obs) {
      const v = o[field];
      if (v == null || !(v > 0)) continue;
      const b = Math.floor(o.t / st.interval) * st.interval;
      if (!buckets.has(b)) buckets.set(b, { swaps: [], snaps: [], vol: 0 });
      const bk = buckets.get(b);
      if (o.src === "swap") { bk.swaps.push(v); bk.vol += o.vol || 0; } else bk.snaps.push(v);
    }
    const candles = [];
    for (const [b, bk] of [...buckets.entries()].sort((a, c) => a[0] - c[0])) {
      const vals = bk.swaps.length ? bk.swaps : bk.snaps;
      if (!vals.length) continue;
      candles.push({ t: b, o: vals[0], c: vals[vals.length - 1], h: Math.max(...vals), l: Math.min(...vals), n: bk.swaps.length, vol: bk.vol, snap: !bk.swaps.length });
    }
    return { candles, swaps: swaps.length, lastSwap: swaps.length ? swaps[swaps.length - 1].t : null };
  }

  function rangeStart(candles) {
    if (st.range === "all" || !candles.length) return null;
    const last = candles[candles.length - 1].t;
    const span = st.range === "24h" ? 86400 : st.range === "7d" ? 7 * 86400 : 30 * 86400;
    return (last - span) * 1000;
  }

  const candlePlugin = {
    id: "pairCandles",
    afterDatasetsDraw(chart) {
      const di = chart.data.datasets.findIndex((d) => d.candle);
      if (di < 0) return;
      const meta = chart.getDatasetMeta(di);
      const xs = chart.scales.x, ys = chart.scales.y;
      const data = chart.data.datasets[di].data;
      if (!data.length) return;
      // Width from the candle interval on the x scale, so sparse candles stay narrow.
      const iv = chart.candleIntervalSec || 3600;
      const pxPer = Math.abs(xs.getPixelForValue(data[0].x + iv * 1000) - xs.getPixelForValue(data[0].x));
      const w = Math.max(2, Math.min(chart.mini ? 7 : 16, pxPer * 0.7));
      const ctx = chart.ctx;
      ctx.save();
      data.forEach((r, i) => {
        const x = meta.data[i] ? meta.data[i].x : xs.getPixelForValue(r.x);
        const up = r.c >= r.o;
        const col = r.snap ? "#8b97ad" : up ? "#2fd18b" : "#f0525f";
        ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(x, ys.getPixelForValue(r.h)); ctx.lineTo(x, ys.getPixelForValue(r.l)); ctx.stroke();
        const y1 = ys.getPixelForValue(Math.max(r.o, r.c)), y2 = ys.getPixelForValue(Math.min(r.o, r.c));
        if (r.snap) { ctx.strokeRect(x - w / 2, y1 - 1, w, Math.max(2, y2 - y1)); }
        else ctx.fillRect(x - w / 2, y1, w, Math.max(1.5, y2 - y1));
      });
      ctx.restore();
    },
  };

  function candleData(candles) {
    return candles.map((c) => ({ x: (c.t + st.interval / 2) * 1000, y: c.c, o: c.o, h: c.h, l: c.l, c: c.c, n: c.n, snap: c.snap }));
  }

  function drawMini(pair) {
    const cv = document.getElementById("mini_" + pair);
    if (!cv || !root.Chart) return;
    const { candles, swaps } = buildCandles(pair);
    const start = rangeStart(candles);
    const cs = start == null ? candles : candles.filter((c) => (c.t + st.interval) * 1000 >= start);
    if (mini[pair]) mini[pair].destroy();
    mini[pair] = new root.Chart(cv, {
      candleIntervalSec: st.interval, mini: true,
      plugins: [candlePlugin],
      data: { datasets: [{ type: "scatter", candle: true, data: candleData(cs), pointRadius: 0 }] },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false, events: [],
        plugins: { legend: { display: false }, tooltip: { enabled: false } },
        scales: { x: { type: "linear", display: false, ...(start != null ? { min: start } : {}) }, y: { display: false } },
      },
    });
    const badge = document.getElementById("miniBadge_" + pair);
    const recent = swapsInRange(pair);
    if (badge) { badge.hidden = recent >= 10; badge.textContent = "low activity"; }
    const cnt = document.getElementById("miniCount_" + pair);
    if (cnt) cnt.textContent = recent + (recent === 1 ? " swap" : " swaps");
    const card = cv.closest(".mini-card");
    if (card) card.classList.toggle("active", pair === st.pair);
  }

  function swapsInRange(pair) {
    const sw = ((hist && hist.records) || []).filter((r) => r.kind === "swap" && r.pool === pair);
    if (!sw.length) return 0;
    if (st.range === "all") return sw.length;
    const now = Math.max(Date.now() / 1000, ...sw.map((r) => r.t));
    const span = st.range === "24h" ? 86400 : st.range === "7d" ? 7 * 86400 : 30 * 86400;
    return sw.filter((r) => r.t >= now - span).length;
  }

  function drawBig() {
    const cv = document.getElementById("pairChart");
    if (!cv || !root.Chart) return;
    const pair = st.pair;
    const { candles } = buildCandles(pair);
    const start = rangeStart(candles);
    const cs = start == null ? candles : candles.filter((c) => (c.t + st.interval) * 1000 >= start);
    const title = document.getElementById("pairChartTitle");
    if (title) title.textContent = "DEEPSTATE/" + LABEL[pair] + (st.unit === "usd" ? " · USD" : " · " + LABEL[pair]);
    const badge = document.getElementById("pairLowBadge");
    const recent = swapsInRange(pair);
    if (badge) { badge.hidden = recent >= 10; }
    const info = document.getElementById("pairInfo");
    if (info) {
      const snapN = cs.filter((c) => c.snap).length;
      const lastSwap = ((hist && hist.records) || []).filter((r) => r.kind === "swap" && r.pool === pair).map((r) => r.t).sort((a, b) => a - b).pop();
      info.textContent = cs.length + (cs.length === 1 ? " candle" : " candles") + " · " + recent + " swaps in range" + (snapN ? " · " + snapN + " from 30-minute snapshots (hollow grey)" : "") + (lastSwap ? " · last swap " + utc(lastSwap, true) : " · no swaps recorded") + " · empty intervals are left blank";
    }
    if (big) big.destroy();
    const onChange = ({ chart }) => {
      st.view = { min: chart.scales.x.min, max: chart.scales.x.max };
      if (vol) { vol.options.scales.x.min = chart.scales.x.min; vol.options.scales.x.max = chart.scales.x.max; vol.update("none"); }
    };
    big = new root.Chart(cv, {
      candleIntervalSec: st.interval,
      plugins: [candlePlugin],
      data: { datasets: [{ type: "scatter", candle: true, label: "Price", data: candleData(cs), pointRadius: 0, pointHoverRadius: 4 }] },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: {
            title: (it) => utc(it[0].raw.x / 1000 - st.interval / 2, true),
            label: (c) => { const r = c.raw; return ["O " + fmtP(r.o) + "  H " + fmtP(r.h), "L " + fmtP(r.l) + "  C " + fmtP(r.c), r.snap ? "snapshot (no swaps)" : r.n + (r.n === 1 ? " swap" : " swaps")]; },
          } },
          ...(zoomAvailable() ? { zoom: { pan: { enabled: true, mode: "x", onPanComplete: onChange }, zoom: { wheel: { enabled: true, speed: 0.08 }, pinch: { enabled: true }, mode: "x", onZoomComplete: onChange } } } : {}),
        },
        scales: {
          x: { type: "linear", ...(st.view ? { min: st.view.min, max: st.view.max } : start != null ? { min: start } : {}), ticks: { color: "#9aa3b3", maxTicksLimit: root.innerWidth < 600 ? 4 : 8, maxRotation: 0, callback: (v) => { const d = new Date(v); return d.getUTCDate() + " " + MON[d.getUTCMonth()] + (st.interval < 86400 ? " " + pad(d.getUTCHours()) + ":00" : ""); } }, grid: { color: "#1c1c20" } },
          y: { ticks: { color: "#9aa3b3", callback: (v) => (st.unit === "usd" ? "$" : "") + Number(v).toPrecision(4) }, grid: { color: "#1c1c20" } },
        },
      },
    });
    const vcv = document.getElementById("pairVolChart");
    if (vcv) {
      if (vol) vol.destroy();
      vol = new root.Chart(vcv, {
        type: "bar",
        data: { datasets: [{ label: "Volume (USD)", data: cs.map((c) => ({ x: (c.t + st.interval / 2) * 1000, y: c.vol })), backgroundColor: cs.map((c) => (c.c >= c.o ? "rgba(47,209,139,0.55)" : "rgba(240,82,95,0.55)")) }] },
        options: {
          responsive: true, maintainAspectRatio: false, animation: false,
          plugins: { legend: { display: false }, tooltip: { callbacks: { title: (it) => utc(it[0].parsed.x / 1000 - st.interval / 2, true), label: (c) => "Volume " + fmtUsd(c.parsed.y) } } },
          scales: {
            x: { type: "linear", ...(st.view ? { min: st.view.min, max: st.view.max } : start != null ? { min: start } : {}), ticks: { display: false }, grid: { display: false } },
            y: { ticks: { color: "#9aa3b3", maxTicksLimit: 3, callback: (v) => "$" + Number(v).toLocaleString("en-US", { maximumFractionDigits: 0 }) }, grid: { color: "#1c1c20" } },
          },
        },
      });
    }
  }

  function renderAll() {
    if (!hist) return;
    PAIRS.forEach(drawMini);
    drawBig();
  }

  async function load() {
    const V = root.DS_VISUALS;
    const h = V && V.getHistory && V.getHistory();
    if (h && h.records) hist = h;
    if (!hist) { try { const r = await fetch("data/history.json", { cache: "no-cache" }); if (r.ok) hist = await r.json(); } catch (e) {} }
    try { const r = await fetch("data/metrics.json", { cache: "no-cache" }); if (r.ok) metrics = await r.json(); } catch (e) {}
    renderAll();
  }

  function bindSeg(id, fn) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("click", (ev) => {
      const b = ev.target.closest("button");
      if (!b) return;
      el.querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
      fn(b.dataset);
    });
  }

  function start() {
    const tabs = document.getElementById("pairTabs");
    if (tabs) tabs.addEventListener("click", (ev) => {
      const b = ev.target.closest("button");
      if (!b) return;
      st.pair = b.dataset.pair; st.view = null;
      tabs.querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
      renderAll();
    });
    const minis = document.getElementById("pairMinis");
    if (minis) minis.addEventListener("click", (ev) => {
      const card = ev.target.closest(".mini-card");
      if (!card) return;
      st.pair = card.dataset.pair; st.view = null;
      document.querySelectorAll("#pairTabs button").forEach((x) => x.classList.toggle("active", x.dataset.pair === st.pair));
      renderAll();
    });
    bindSeg("pairInterval", (d) => { st.interval = Number(d.interval); st.view = null; renderAll(); });
    bindSeg("pairRange", (d) => { st.range = d.range; st.view = null; renderAll(); });
    bindSeg("pairUnit", (d) => { st.unit = d.unit; renderAll(); });
    const rs = document.getElementById("pairReset");
    if (rs) rs.addEventListener("click", () => { st.view = null; renderAll(); });
    setTimeout(load, 3000); setTimeout(load, 9000);
    setInterval(() => { if (!document.hidden) load(); }, 60000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  root.DS_CANDLES = { buildCandles, load };
})(typeof globalThis !== "undefined" ? globalThis : this);
