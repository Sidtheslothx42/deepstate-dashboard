// Health and spread trend chart from data/metrics.json (snapshots every 30 minutes, about 90 days).
(function (root) {
  "use strict";
  let data = null;
  let range = "7d";
  let chart = null;
  let view = null;
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const pad = (n) => String(n).padStart(2, "0");
  function utc(t, withTime) {
    const d = new Date(t * 1000);
    const s = d.getUTCDate() + " " + MON[d.getUTCMonth()] + " " + d.getUTCFullYear();
    return withTime ? s + " " + pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()) + " UTC" : s;
  }
  const fmtUsd = (v) => (v == null ? "—" : "$" + Number(v).toLocaleString("en-US", { maximumFractionDigits: 2 }));
  const zoomAvailable = () => !!(root.Chart && root.Chart.registry && root.Chart.registry.plugins.get("zoom"));

  async function load() {
    try {
      const res = await fetch("data/metrics.json", { cache: "no-cache" });
      if (res.ok) data = await res.json();
    } catch (e) {}
    render();
  }

  function points() {
    const pts = ((data && data.points) || []).filter((p) => p.score != null);
    if (!pts.length || range === "all") return pts;
    const last = pts[pts.length - 1].t;
    const span = range === "30d" ? 30 * 86400 : 7 * 86400;
    return pts.filter((p) => p.t >= last - span);
  }

  function render() {
    const note = document.getElementById("trendNote");
    const stats = document.getElementById("trendStats");
    const cv = document.getElementById("trendChart");
    if (!cv) return;
    const all = ((data && data.points) || []).filter((p) => p.score != null);
    if (note) {
      if (!all.length) note.textContent = "Collecting: the first snapshot is written by the next 30-minute history update.";
      else {
        const since = utc((data && data.startedAt) || all[0].t, false);
        const spanH = (all[all.length - 1].t - all[0].t) / 3600;
        note.textContent = (all.length < 48 * 7 ? "Collecting since " + since + " UTC · " : "Since " + since + " UTC · ") + all.length + (all.length === 1 ? " snapshot" : " snapshots") + (spanH >= 1 ? " over " + (spanH < 48 ? spanH.toFixed(1) + " h" : (spanH / 24).toFixed(1) + " d") : "") + " · one every 30 minutes, kept for about 90 days";
      }
    }
    const last = all[all.length - 1];
    if (stats) {
      stats.innerHTML = last ? [
        ["Health", last.score == null ? "—" : Math.round(last.score), last.score >= 75 ? "#2fd18b" : last.score >= 45 ? "#f2b63d" : "#f0525f"],
        ["Spread", last.headline == null ? "—" : last.headline.toFixed(2) + "%", "#e6ecf5"],
        ["TVL", fmtUsd(last.tvl), "#e6ecf5"],
        ["Price", last.price == null ? "—" : "$" + Number(last.price).toPrecision(4), "#e6ecf5"],
        ["Snapshot", utc(last.t, true), "#9aa3b3"],
      ].map((c) => '<div class="hist-stat"><span class="muted">' + c[0] + '</span><b style="color:' + c[2] + '">' + c[1] + "</b></div>").join("") : "";
    }
    if (!root.Chart) return;
    const pts = points();
    const allPts = ((data && data.points) || []).filter((p) => p.score != null);
    const lastT = allPts.length ? allPts[allPts.length - 1].t * 1000 : Date.now();
    const spanMs = range === "all" ? Math.max(86400000, allPts.length ? (allPts[allPts.length - 1].t - allPts[0].t) * 1000 * 1.1 : 0) : (range === "30d" ? 30 : 7) * 86400000;
    const xMax = lastT + spanMs * 0.02, xMin = xMax - spanMs * 1.02;
    const ds = (label, key, color, axis, extra) => ({
      type: "line", label, data: pts.map((p) => ({ x: p.t * 1000, y: p[key] })), borderColor: color, backgroundColor: color,
      pointRadius: pts.length < 3 ? 4 : pts.length < 60 ? 2 : 0, pointHoverRadius: 4, borderWidth: label === "Health score" ? 2.4 : 1.4,
      yAxisID: axis, tension: 0.2, spanGaps: true, ...(extra || {}),
    });
    const mobile = root.innerWidth < 600;
    if (chart) chart.destroy();
    chart = new root.Chart(cv, {
      data: { datasets: [
        ds("Health score", "score", "#f5f5f5", "y"),
        ds("Price spread", "spread", "#4c8dff", "y", { borderDash: [4, 3] }),
        ds("Depth", "depth", "#38d1d6", "y", { borderDash: [4, 3] }),
        ds("Validator", "validator", "#b48cff", "y", { borderDash: [4, 3] }),
        ds("Pool balance", "balance", "#f2b63d", "y", { borderDash: [4, 3] }),
        ds("Headline spread %", "headline", "#f0525f", "y2"),
      ] },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false,
        interaction: { mode: "nearest", axis: "x", intersect: false },
        plugins: {
          legend: { labels: { color: "#d5d9e0", boxWidth: 14, font: { size: 11 } } },
          tooltip: { callbacks: {
            title: (it) => utc(it[0].parsed.x / 1000, true),
            label: (c) => c.dataset.label + ": " + (c.parsed.y == null ? "—" : c.dataset.yAxisID === "y2" ? c.parsed.y.toFixed(2) + "%" : c.parsed.y.toFixed(1)),
            afterBody: (it) => { const p = pts.find((q) => q.t * 1000 === it[0].parsed.x); return p ? ["TVL " + fmtUsd(p.tvl), "Price $" + (p.price == null ? "—" : Number(p.price).toPrecision(4))] : []; },
          } },
          ...(zoomAvailable() ? { zoom: {
            pan: { enabled: true, mode: "x", onPanComplete: ({ chart: c }) => { view = { min: c.scales.x.min, max: c.scales.x.max }; } },
            zoom: { wheel: { enabled: true, speed: 0.08 }, pinch: { enabled: true }, mode: "x", onZoomComplete: ({ chart: c }) => { view = { min: c.scales.x.min, max: c.scales.x.max }; } },
          } } : {}),
        },
        scales: {
          x: { type: "linear", ...(view ? { min: view.min, max: view.max } : { min: xMin, max: xMax }), ticks: { color: "#9aa3b3", maxTicksLimit: mobile ? 4 : 8, maxRotation: 0, callback: (v) => { const d = new Date(v); return d.getUTCDate() + " " + MON[d.getUTCMonth()] + " " + pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()); } }, grid: { color: "#1c1c20" } },
          y: { min: 0, max: 100, position: "left", title: { display: !mobile, text: "Score (0–100)", color: "#9aa3b3" }, ticks: { color: "#9aa3b3" }, grid: { color: "#1c1c20" } },
          y2: { position: "right", beginAtZero: true, title: { display: !mobile, text: "Headline spread %", color: "#f0525f" }, ticks: { color: "#f0525f", callback: (v) => Number(v).toFixed(1) + "%" }, grid: { drawOnChartArea: false } },
        },
      },
    });
  }

  function start() {
    const seg = document.getElementById("trendRange");
    if (seg) seg.addEventListener("click", (ev) => {
      const b = ev.target.closest("button");
      if (!b) return;
      range = b.dataset.range; view = null;
      seg.querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
      render();
    });
    const reset = document.getElementById("trendReset");
    if (reset) reset.addEventListener("click", () => { view = null; render(); });
    load();
    setInterval(() => { if (!document.hidden) load(); }, 30 * 60000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  root.DS_TRENDS = { render, load };
})(typeof globalThis !== "undefined" ? globalThis : this);
