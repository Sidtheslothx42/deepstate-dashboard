// Relative price charts (DEEPSTATE in LUNA, BTC, Gold) and validator trend charts.
// Data: swap history (backfill), workflow snapshots in data/metrics.json. Times in UTC.
(function (root) {
  "use strict";
  let hist = null, metrics = null;
  const state = { rel: { unit: "LUNA", range: "30d", view: null }, val: { metric: "bonded", range: "7d", view: null } };
  let charts = {};
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const pad = (n) => String(n).padStart(2, "0");
  function utc(t, time) { const d = new Date(t * 1000); const s = d.getUTCDate() + " " + MON[d.getUTCMonth()] + " " + d.getUTCFullYear(); return time ? s + " " + pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()) + " UTC" : s; }
  const UNITS = { LUNA: { label: "LUNA", pool: "LUNA", color: "#4c8dff" }, WBTC: { label: "BTC", pool: "WBTC", color: "#f2b63d" }, PAXG: { label: "Gold", pool: "PAXG", color: "#e6c76a" } };
  const zoomAvailable = () => !!(root.Chart && root.Chart.registry && root.Chart.registry.plugins.get("zoom"));
  function zoom(onChange) {
    if (!zoomAvailable()) return {};
    return { zoom: { pan: { enabled: true, mode: "x", onPanComplete: onChange }, zoom: { wheel: { enabled: true, speed: 0.08 }, pinch: { enabled: true }, mode: "x", onZoomComplete: onChange } } };
  }

  async function load() {
    const V = root.DS_VISUALS;
    hist = V && V.getHistory ? V.getHistory() : hist;
    if (!hist) {
      try { const r = await fetch("data/history.json", { cache: "no-cache" }); if (r.ok) hist = await r.json(); } catch (e) {}
    }
    try { const r = await fetch("data/metrics.json", { cache: "no-cache" }); if (r.ok) metrics = await r.json(); } catch (e) {}
    renderRel(); renderVal();
  }

  function quoteUsdAt(unit, t) {
    const E = root.DS_EVENTS;
    const series = hist && hist.quoteHistory && hist.quoteHistory[unit];
    if (!series || !series.length || !E) return null;
    if (t < series[0][0] - 2 * 86400) return null; // don't extrapolate far before the series
    return E.interp(series, t);
  }

  // Relative price series: direct swaps in that pool (quote per DEEPSTATE), other pools' swaps converted
  // through the quote asset's USD price, plus workflow snapshots.
  function relSeries(unit) {
    const U = UNITS[unit];
    const pts = [];
    const recs = (hist && hist.records) || [];
    const fb = {};
    for (const r of recs) {
      if (r.kind !== "swap" || !(r.pq > 0)) continue;
      if (r.pool === U.pool) { pts.push({ t: r.t, y: r.pq, src: "pool" }); continue; }
      const E = root.DS_EVENTS;
      const q = E ? E.quoteUsdAt(r.pool, r.t, hist.quoteHistory, fb) : null;
      const u = quoteUsdAt(unit, r.t);
      if (q == null || !(u > 0)) continue;
      pts.push({ t: r.t, y: (r.pq * q) / u, src: "converted" });
    }
    for (const p of (metrics && metrics.points) || []) {
      const pp = p.pools && p.pools[U.pool];
      if (pp && pp.inQuote > 0) pts.push({ t: p.t, y: pp.inQuote, src: "snapshot" });
      else if (p.price > 0 && p.quotes && p.quotes[unit] > 0) pts.push({ t: p.t, y: p.price / p.quotes[unit], src: "snapshot" });
    }
    pts.sort((a, b) => a.t - b.t);
    return pts;
  }

  function rangeStart(range, pts) {
    if (!pts.length || range === "all") return null;
    const last = pts[pts.length - 1].t;
    return (last - (range === "30d" ? 30 : 7) * 86400) * 1000;
  }

  function renderRel() {
    const cv = document.getElementById("relChart");
    if (!cv || !root.Chart) return;
    const st = state.rel;
    const U = UNITS[st.unit];
    const all = relSeries(st.unit);
    const note = document.getElementById("relNote");
    const stats = document.getElementById("relStats");
    const start = rangeStart(st.range, all);
    const pts = start == null ? all : all.filter((p) => p.t * 1000 >= start);
    if (note) {
      if (!all.length) note.textContent = "No price history available for this unit yet.";
      else {
        const direct = all.filter((p) => p.src === "pool").length;
        note.textContent = all.length + " points since " + utc(all[0].t, false) + " UTC · " + direct + " from DEEPSTATE/" + U.pool + " swaps, the rest converted from other pools' swaps using " + U.label + "'s USD price, plus 30-minute snapshots.";
      }
    }
    if (stats) {
      const last = pts[pts.length - 1], first = pts[0];
      const ch = last && first && first.y > 0 ? (last.y / first.y - 1) * 100 : null;
      stats.innerHTML = last ? '<div class="hist-stat"><span class="muted">Latest, in ' + U.label + '</span><b>' + Number(last.y).toPrecision(4) + '</b></div>' +
        '<div class="hist-stat"><span class="muted">Change over range</span><b class="' + (ch > 0 ? "up" : ch < 0 ? "down" : "") + '">' + (ch == null ? "—" : (ch > 0 ? "+" : ch < 0 ? "−" : "") + Math.abs(ch).toFixed(2) + "%") + '</b></div>' +
        '<div class="hist-stat"><span class="muted">Points</span><b>' + pts.length + '</b></div>' : "";
    }
    if (charts.rel) charts.rel.destroy();
    const direct = pts.filter((p) => p.src === "pool").map((p) => ({ x: p.t * 1000, y: p.y }));
    const other = pts.filter((p) => p.src !== "pool").map((p) => ({ x: p.t * 1000, y: p.y }));
    charts.rel = new root.Chart(cv, {
      type: "line",
      data: { datasets: [
        { label: "All observations", data: pts.map((p) => ({ x: p.t * 1000, y: p.y })), borderColor: U.color, backgroundColor: U.color, borderWidth: 1.6, pointRadius: 0, tension: 0.15, order: 2 },
        { label: "DEEPSTATE/" + U.pool + " swaps", data: direct, showLine: false, pointRadius: 2.5, pointBackgroundColor: "#f5f5f5", order: 1 },
        { label: "Converted / snapshots", data: other, showLine: false, pointRadius: 1.6, pointBackgroundColor: U.color, order: 1 },
      ] },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false,
        plugins: {
          legend: { labels: { color: "#d5d9e0", boxWidth: 12, font: { size: 11 } } },
          tooltip: { callbacks: { title: (it) => utc(it[0].parsed.x / 1000, true), label: (c) => Number(c.parsed.y).toPrecision(5) + " " + U.pool + " per DEEPSTATE" } },
          ...zoom((({ chart }) => { st.view = { min: chart.scales.x.min, max: chart.scales.x.max }; })),
        },
        scales: {
          x: { type: "linear", ...(st.view ? { min: st.view.min, max: st.view.max } : start != null ? { min: start } : {}), ticks: { color: "#9aa3b3", maxTicksLimit: root.innerWidth < 600 ? 4 : 8, maxRotation: 0, callback: (v) => { const d = new Date(v); return d.getUTCDate() + " " + MON[d.getUTCMonth()]; } }, grid: { color: "#1c1c20" } },
          y: { ticks: { color: "#9aa3b3", maxTicksLimit: 6, callback: (v) => Number(v).toPrecision(3) }, grid: { color: "#1c1c20" }, title: { display: root.innerWidth >= 600, text: U.pool + " per DEEPSTATE", color: "#9aa3b3" } },
        },
      },
    });
  }

  const VAL = {
    bonded: { label: "Bonded LUNA", color: "#4c8dff", fmt: (v) => Number(v).toLocaleString("en-US", { maximumFractionDigits: 0 }) },
    delegators: { label: "Delegators", color: "#38d1d6", fmt: (v) => String(Math.round(v)) },
    rank: { label: "Rank", color: "#b48cff", fmt: (v) => "#" + Math.round(v), reverse: true },
    commission: { label: "Commission %", color: "#f2b63d", fmt: (v) => Number(v).toFixed(1) + "%" },
    uptime: { label: "Uptime %", color: "#2fd18b", fmt: (v) => Number(v).toFixed(2) + "%" },
  };

  function renderVal() {
    const cv = document.getElementById("valTrendChart");
    if (!cv || !root.Chart) return;
    const st = state.val;
    const M = VAL[st.metric];
    const all = ((metrics && metrics.points) || []).filter((p) => p.val && p.val[st.metric] != null).map((p) => ({ t: p.t, y: p.val[st.metric], src: p.src === "backfill" ? "backfill" : "live" }));
    if (st.metric === "delegators" && root.DS_DELEGATORS) {
      // Fill gaps and extend the series with the delegator snapshot history.
      let dh = [];
      try {
        const ds = root.DS_DELEGATORS;
        dh = ds.getHistory ? ds.getHistory() : [];
      } catch (e) {}
      for (const point of dh) {
        if (!all.some((p) => Math.abs(p.t - point[0]) < 15 * 60)) all.push({ t: point[0], y: point[1], src: "delegators" });
      }
      all.sort((a, b) => a.t - b.t);
    }
    const note = document.getElementById("valTrendNote");
    const ptsAll = (metrics && metrics.points) || [];
    const back = ptsAll.filter((p) => p.src === "backfill" && p.val);
    const live = ptsAll.filter((p) => p.src !== "backfill" && p.val);
    if (note) {
      if (back.length) {
        const uptimeBit = st.metric === "uptime"
          ? " Uptime history is not available before the live snapshots" + (live.length ? " (from " + utc(live[0].t, false) + " UTC)" : "") + ", so earlier uptime is not shown."
          : " Uptime history is not available before the live snapshots.";
        note.textContent = "Daily archive backfill " + utc(back[0].t, false) + " to " + utc(back[back.length - 1].t, false) + " UTC (" + back.length + " days), then " + live.length + " live snapshot" + (live.length === 1 ? "" : "s") + ". Backfilled points are the lighter markers." + uptimeBit;
      } else {
        const firstVal = ptsAll.find((p) => p.val);
        note.textContent = firstVal ? "Collecting since " + utc(firstVal.t, false) + " UTC · " + all.length + (all.length === 1 ? " snapshot" : " snapshots") + " · one every 30 minutes, kept for about 90 days" : "Collecting: validator snapshots start with the next 30-minute history update.";
      }
    }
    const start = rangeStart(st.range, all);
    const pts = start == null ? all : all.filter((p) => p.t * 1000 >= start);
    if (charts.val) charts.val.destroy();
    const lastT = all.length ? all[all.length - 1].t * 1000 : Date.now();
    const spanMs = st.range === "all" ? Math.max(86400000, all.length ? (all[all.length - 1].t - all[0].t) * 1000 * 1.1 : 0) : (st.range === "30d" ? 30 : 7) * 86400000;
    charts.val = new root.Chart(cv, {
      type: "line",
      data: { datasets: [{ label: M.label, data: pts.map((p) => ({ x: p.t * 1000, y: p.y, src: p.src })), borderColor: M.color, backgroundColor: pts.map((p) => p.src === "backfill" ? "#d7dde8" : M.color), pointBorderColor: pts.map((p) => p.src === "backfill" ? "#d7dde8" : M.color), borderWidth: 2, pointRadius: pts.length < 120 ? 3 : 0, tension: 0.2, segment: { borderDash: (ctx) => (pts[ctx.p0DataIndex] && pts[ctx.p0DataIndex].src === "backfill" ? [5, 4] : undefined) } }] },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { title: (it) => utc(it[0].parsed.x / 1000, true), label: (c) => M.label + ": " + M.fmt(c.parsed.y) + (c.raw && c.raw.src === "backfill" ? " · backfilled" : c.raw && c.raw.src === "delegators" ? " · delegator snapshot" : " · live snapshot") } },
          ...zoom((({ chart }) => { st.view = { min: chart.scales.x.min, max: chart.scales.x.max }; })),
        },
        scales: {
          x: { type: "linear", ...(st.view ? { min: st.view.min, max: st.view.max } : { min: lastT - spanMs, max: lastT + spanMs * 0.02 }), ticks: { color: "#9aa3b3", maxTicksLimit: root.innerWidth < 600 ? 4 : 8, maxRotation: 0, callback: (v) => { const d = new Date(v); return d.getUTCDate() + " " + MON[d.getUTCMonth()] + " " + pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()); } }, grid: { color: "#1c1c20" } },
          y: { reverse: !!M.reverse, ticks: { color: "#9aa3b3", precision: st.metric === "uptime" ? undefined : 0, callback: (v) => M.fmt(v) }, grid: { color: "#1c1c20" } },
        },
      },
    });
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
    bindSeg("relUnit", (d) => { state.rel.unit = d.unit; state.rel.view = null; renderRel(); });
    bindSeg("relRange", (d) => { state.rel.range = d.range; state.rel.view = null; renderRel(); });
    bindSeg("valMetric", (d) => { state.val.metric = d.metric; state.val.view = null; renderVal(); });
    bindSeg("valRange", (d) => { state.val.range = d.range; state.val.view = null; renderVal(); });
    const rr = document.getElementById("relReset"); if (rr) rr.addEventListener("click", () => { state.rel.view = null; renderRel(); });
    const vr = document.getElementById("valReset"); if (vr) vr.addEventListener("click", () => { state.val.view = null; renderVal(); });
    setTimeout(load, 2500);
    setTimeout(load, 8000);
    setInterval(() => { if (!document.hidden) load(); }, 30 * 60000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  document.addEventListener("ds-delegators", () => { if (state.val.metric === "delegators") renderVal(); });
  root.DS_RELVAL = { load, relSeries };
})(typeof globalThis !== "undefined" ? globalThis : this);
