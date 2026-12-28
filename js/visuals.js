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
  // UTC, 24h: dd/mm hh:mm
  function awst(sec) {
    const d = new Date(sec * 1000);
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
      '<defs><linearGradient id="ringSilver" gradientUnits="userSpaceOnUse" x1="' + cx + '" y1="0" x2="' + cx + '" y2="' + size + '"><stop offset="0" stop-color="#f5f5f5"/><stop offset="0.55" stop-color="#c4c4c4"/><stop offset="1" stop-color="#8a8a8a"/></linearGradient></defs>' +
      '<circle class="ring-track" cx="' + cx + '" cy="' + cy + '" r="' + R + '" stroke-width="' + sw + '"/>' +
      '<circle class="ring-main' + (changed && !reduced ? " pulse" : "") + '" cx="' + cx + '" cy="' + cy + '" r="' + R + '" stroke="url(#ringSilver)" stroke-width="' + sw + '" stroke-linecap="round" stroke-dasharray="' + circ.toFixed(2) + " " + circ.toFixed(2) + '" stroke-dashoffset="' + (circ * (1 - from / 100)).toFixed(2) + '" transform="rotate(-90 ' + cx + " " + cy + ')"/>' +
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
  // ---------- Brand octopus centre ----------
  // The DeepState brand octopus (traced to SVG, js/octopus.js) sits in the centre.
  // Five tentacles flow from it to the five pools: thickness = pool TVL (log), colour = traded-price gap vs USDC.inj.
  function tentaclePath(pts, w0, w1) {
    const L = [], R = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let tx = b.x - a.x, ty = b.y - a.y;
      const len = Math.hypot(tx, ty) || 1;
      tx /= len; ty /= len;
      const k = i / (n - 1);
      const w = (w0 + (w1 - w0) * Math.pow(k, 0.85)) / 2;
      L.push({ x: pts[i].x - ty * w, y: pts[i].y + tx * w });
      R.push({ x: pts[i].x + ty * w, y: pts[i].y - tx * w });
    }
    const f = (p) => p.x.toFixed(1) + " " + p.y.toFixed(1);
    let d = "M " + f(L[0]);
    for (let i = 1; i < n; i++) d += " L " + f(L[i]);
    const tip = pts[n - 1], prev = pts[n - 2];
    d += " Q " + f({ x: tip.x + (tip.x - prev.x) * 0.8, y: tip.y + (tip.y - prev.y) * 0.8 }) + " " + f(R[n - 1]);
    for (let i = n - 2; i >= 0; i--) d += " L " + f(R[i]);
    return d + " Z";
  }
  function bez(p0, p1, p2, p3, n) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      out.push({ x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x, y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y });
    }
    return out;
  }
  // Inline brand octopus placed with its centre at (cx, cy), width w. prefix keeps ids unique per placement.
  function brandOctopus(cx, cy, w, prefix, cls) {
    const O = root.DS_OCTOPUS;
    if (!O) return "";
    const s = w / 681;
    const tx = cx - (681 * s) / 2, ty = cy - (606 * s) / 2;
    return '<g class="' + (cls || "brand-oct") + '" transform="translate(' + tx.toFixed(2) + " " + ty.toFixed(2) + ") scale(" + s.toFixed(4) + ')">' +
      '<g transform="' + O.transform + '" fill="#e6e9ee">' + O.body.map((d) => '<path d="' + d + '"/>').join("") + "</g>" +
      '<g transform="' + O.transform + '" class="brand-eyes" fill="#e0242f">' + O.eyes.map((d) => '<path d="' + d + '"/>').join("") + "</g></g>";
  }
  function renderNetwork(m) {
    const el = document.getElementById("networkMap");
    if (!el || !m) return;
    const W = 640, H = 500, cx = W / 2, cy = 215;
    const pools = m.pools;
    const tvls = pools.map((p) => Math.max(p.tvlUsd || 0, 0.001));
    const lg = (v) => Math.log10(Math.max(v, 0.001));
    const lo = Math.min(...tvls.map(lg)), hi = Math.max(...tvls.map(lg));
    const thick = (v) => { const k = hi > lo ? (lg(v) - lo) / (hi - lo) : 1; return 6 + 16 * k; };
    const pos = pools.map((p, i) => {
      const ang = -Math.PI / 2 + (2 * Math.PI * i) / pools.length;
      return { x: cx + 236 * Math.cos(ang), y: cy + 158 * Math.sin(ang) + 10, r: 0 };
    });
    let tent = "", nodes = "";
    pools.forEach((p, i) => {
      const P = pos[i];
      const e = p.key === "USDC" ? null : pairLevel(m, p.key, "USDC");
      const lvl = p.key === "USDC" ? "ref" : e ? e.level : "grey";
      const col = lvl === "ref" ? "#d9dde4" : LEVEL_COLORS[lvl] || "#6b7689";
      const gap = p.key !== "USDC" && m.routes && m.routes.traded && m.routes.traded[p.key] != null && m.routes.traded.USDC != null ? M().spreadPct(m.routes.traded[p.key], m.routes.traded.USDC) : null;
      const tip = p.label + " · TVL " + fmtUsd(p.tvlUsd) + " · traded " + fmtPrice(p.tradedUsd != null ? p.tradedUsd : p.priceUsd) + (p.key === "USDC" ? " · reference pool" : gap != null ? " · gap vs USDC.inj " + gap.toFixed(2) + "%" : "");
      const w = thick(p.tvlUsd || 0);
      P.r = 30 + 10 * ((w - 6) / 16);
      const dx = P.x - cx, dy = P.y - cy, dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist, uy = dy / dist;
      // start hidden under the octopus body so the tentacle appears to flow out of it
      const base = { x: cx + ux * 40, y: cy + 20 + uy * 30 };
      const end = { x: P.x - ux * (P.r - 2), y: P.y - uy * (P.r - 2) };
      const side = i % 2 === 0 ? 1 : -1;
      const bend = 30 * side;
      const c1 = { x: base.x + (end.x - base.x) * 0.35 - uy * bend, y: base.y + (end.y - base.y) * 0.35 + ux * bend };
      const c2 = { x: base.x + (end.x - base.x) * 0.72 + uy * bend * 0.7, y: base.y + (end.y - base.y) * 0.72 - ux * bend * 0.7 };
      const pts = bez(base, c1, c2, end, 40);
      const d = tentaclePath(pts, w + 8, Math.max(3.5, w * 0.45));
      let cups = "";
      for (let k = 14; k < 38; k += 4) {
        const a = pts[k];
        const b = pts[Math.min(pts.length - 1, k + 1)];
        let tx = b.x - a.x, ty = b.y - a.y; const len = Math.hypot(tx, ty) || 1; tx /= len; ty /= len;
        const off = Math.max(1.5, w * 0.28);
        const rr = Math.max(1.1, w * 0.13);
        cups += '<circle cx="' + (a.x - ty * off).toFixed(1) + '" cy="' + (a.y + tx * off).toFixed(1) + '" r="' + rr.toFixed(1) + '" fill="rgba(5,5,5,0.45)"/>';
        cups += '<circle cx="' + (a.x + ty * off).toFixed(1) + '" cy="' + (a.y - tx * off).toFixed(1) + '" r="' + rr.toFixed(1) + '" fill="rgba(5,5,5,0.45)"/>';
      }
      tent += '<g class="oct-tent" style="animation-delay:' + (-i * 0.9).toFixed(1) + 's">' +
        '<path class="net-edge oct-tent-fill" d="' + d + '" fill="' + col + '" fill-opacity="0.9" data-tip="' + esc(tip) + '"><title>' + esc(tip) + "</title></path>" +
        '<g pointer-events="none">' + cups + "</g></g>";
      nodes += '<g class="net-node" tabindex="0" data-tip="' + esc(tip) + '"><circle cx="' + P.x.toFixed(1) + '" cy="' + P.y.toFixed(1) + '" r="' + P.r.toFixed(1) + '" fill="#0b0b0d" stroke="' + (POOL_COLORS[p.key] || "#8b97ad") + '" stroke-width="3"/>' +
        '<text x="' + P.x.toFixed(1) + '" y="' + (P.y - 2).toFixed(1) + '" text-anchor="middle" class="net-q">' + esc(quoteName(p.key)) + "</text>" +
        '<text x="' + P.x.toFixed(1) + '" y="' + (P.y + 14).toFixed(1) + '" text-anchor="middle" class="net-tvl">' + fmtUsd(p.tvlUsd) + "</text><title>" + esc(tip) + "</title></g>";
    });
    const label = '<g class="oct-label"><rect x="' + (cx - 64) + '" y="' + (H - 48) + '" width="128" height="40" rx="6" fill="rgba(5,5,5,0.9)" stroke="#3a3a40"/>' +
      '<text x="' + cx + '" y="' + (H - 31) + '" text-anchor="middle" class="net-center">DEEPSTATE</text>' +
      '<text x="' + cx + '" y="' + (H - 15) + '" text-anchor="middle" class="net-tvl">' + fmtPrice(m.refPrice) + "</text></g>";
    el.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Pool network map: the DeepState octopus with tentacles reaching each pool">' +
      '<defs><radialGradient id="octGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="rgba(193,18,31,0.22)"/><stop offset="0.55" stop-color="rgba(120,120,130,0.06)"/><stop offset="1" stop-color="rgba(0,0,0,0)"/></radialGradient>' +
      '<filter id="octShadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="4" flood-color="#000" flood-opacity="0.8"/></filter></defs>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="170" fill="url(#octGlow)"/>' +
      tent + nodes +
      '<g filter="url(#octShadow)">' + '<g class="oct-idle">' + brandOctopus(cx, cy, 190, "net", "brand-oct") + '</g>' + "</g>" +
      label + "</svg>";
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
        plugins: { legend: { labels: { color: "#c3ccdd", boxWidth: 18, font: { size: 11 } } }, tooltip: { callbacks: { title: (it) => "$" + fmtNum(it[0].parsed.x, 2) + " trade", label: (c) => c.dataset.label + ": " + (c.parsed.y == null ? "cannot fill" : c.parsed.y.toFixed(2) + "% impact") } }, ...zoomOpts("xy") },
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
        const res = await fetch("data/history.json?v=793805b4b6", { cache: "no-cache" });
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
      const w = Math.max(3, Math.min(18, Math.abs(xs.getPixelForValue((candlePlugin.bucketMs || 3600000)) - xs.getPixelForValue(0)) * 0.6));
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

  // ---------- Price history with zoom, pan, volume pane and range brush ----------
  let histScale = "lin";
  let histView = null; // {min, max} in ms when zoomed
  const RANGE_SEC = { "24h": 86400, "7d": 7 * 86400, "30d": 30 * 86400 };
  function historyStart(now) {
    if (histRange === "all") {
      const ts = hist.records.filter((r) => r.kind === "swap").map((r) => r.t);
      const first = ts.length ? Math.min(...ts) : now - 30 * 86400;
      return Math.min(first - 3600, now - 86400);
    }
    return now - RANGE_SEC[histRange];
  }
  function bucketFor(span) {
    if (span <= 2 * 86400) return 3600;
    if (span <= 10 * 86400) return 6 * 3600;
    if (span <= 45 * 86400) return 86400;
    return 2 * 86400;
  }
  function fmtTick(ms, spanSec) {
    const t = awst(ms / 1000); // dd/mm hh:mm
    return spanSec <= 2 * 86400 ? t.slice(0, 5) + " " + t.slice(6) : t.slice(0, 5);
  }
  const zoomAvailable = () => !!(root.Chart && root.Chart.registry && root.Chart.registry.plugins.get("zoom"));

  function zoomOpts(axis, onChange) {
    if (!zoomAvailable()) return {};
    return { zoom: {
      pan: { enabled: true, mode: axis, onPanComplete: onChange },
      zoom: { wheel: { enabled: true, speed: 0.08 }, pinch: { enabled: true }, mode: axis, onZoomComplete: onChange },
      limits: { [axis]: { minRange: undefined } },
    } };
  }

  // Rescale the price axis to points visible in the current x window.
  function rescaleY(chart, pts, logScale) {
    const ox = chart.options.scales.x || {};
    const xs = { min: ox.min != null ? ox.min : chart.scales.x.min, max: ox.max != null ? ox.max : chart.scales.x.max };
    const vis = pts.filter((p) => p.x >= xs.min && p.x <= xs.max && p.y > 0);
    if (!vis.length) return;
    let lo = Math.min(...vis.map((p) => p.lo != null ? p.lo : p.y));
    let hi = Math.max(...vis.map((p) => p.hi != null ? p.hi : p.y));
    if (lo === hi) { lo *= 0.995; hi *= 1.005; }
    const pad = (hi - lo) * 0.08;
    const y = chart.options.scales.y;
    if (logScale) { y.min = lo * 0.97; y.max = hi * 1.03; }
    else { y.min = Math.max(0, lo - pad); y.max = hi + pad; }
  }

  function renderHistory() {
    const cv = document.getElementById("histChart");
    const note = document.getElementById("histNote");
    const stats = document.getElementById("histStats");
    if (!cv || !hist || !root.Chart) return;
    const now = Date.now() / 1000;
    const start = historyStart(now);
    const span = now - start;
    const swaps = hist.records.filter((r) => r.kind === "swap" && r.t >= start).map((r) => ({ ...r, ...swapUsd(r) })).filter((r) => r.price != null);
    const bucket = bucketFor(span);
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
    const totalVol = swaps.reduce((a, s) => a + (s.vol || 0), 0);
    const buys = swaps.filter((s) => s.side === "buy").length;
    const rangeLabel = histRange === "all" ? "all" : histRange;
    stats.innerHTML = '<div><span class="muted">Swaps ' + rangeLabel + '</span><b>' + swaps.length + '</b><span class="muted small">' + buys + " buys · " + (swaps.length - buys) + " sells</span></div>" +
      '<div><span class="muted">Volume ' + rangeLabel + '</span><b>' + fmtUsd(totalVol) + '</b><span class="muted small">quote side, USD</span></div>' +
      '<div><span class="muted">Last swap</span><b>' + (swaps.length ? fmtPrice(swaps[swaps.length - 1].price) : "—") + '</b><span class="muted small">' + (swaps.length ? ago(swaps[swaps.length - 1].t) : "none in window") + "</span></div>";

    const xMin = histView ? histView.min : start * 1000;
    const xMax = histView ? histView.max : now * 1000;
    const pricePts = [];
    const datasets = [];
    if (histStyle === "line") {
      for (const p of C().pools) {
        const pts = swaps.filter((s) => s.pool === p.key).map((s) => ({ x: s.t * 1000, y: s.price, s }));
        pricePts.push(...pts);
        if (pts.length) datasets.push({ type: "line", label: quoteName(p.key), data: pts, borderColor: POOL_COLORS[p.key], backgroundColor: POOL_COLORS[p.key], pointRadius: 3, borderWidth: 1.5, showLine: true, tension: 0.15, yAxisID: "y", order: 1 });
      }
      const all = swaps.map((s) => ({ x: s.t * 1000, y: s.price }));
      datasets.push({ type: "line", label: "All pools", data: all, borderColor: "rgba(230, 236, 245, 0.35)", pointRadius: 0, borderWidth: 1, yAxisID: "y", order: 2 });
    } else {
      const cs = [];
      ohlc.forEach((c, i) => { if (c) { const x = (b0 + i * bucket + bucket / 2) * 1000; cs.push({ x, y: c.c, o: c.o, h: c.h, l: c.l, c: c.c, lo: c.l, hi: c.h }); } });
      pricePts.push(...cs);
      datasets.push({ type: "scatter", candle: true, label: "Price (USD)", data: cs, pointRadius: 0, pointHoverRadius: 4, yAxisID: "y", order: 1 });
    }
    candlePlugin.bucketMs = bucket * 1000;

    const mobile = root.innerWidth < 600;
    const xTicks = (spanSec) => ({ color: "#9aa3b3", maxTicksLimit: mobile ? 4 : 8, maxRotation: 0, autoSkip: true, callback: (v) => fmtTick(v, spanSec) });

    if (charts.hist) charts.hist.destroy();
    const onChange = ({ chart }) => {
      histView = { min: chart.scales.x.min, max: chart.scales.x.max };
      rescaleY(chart, pricePts, histScale === "log");
      chart.update("none");
      if (charts.vol) { charts.vol.options.scales.x.min = chart.scales.x.min; charts.vol.options.scales.x.max = chart.scales.x.max; charts.vol.update("none"); }
      drawBrush();
    };
    charts.hist = new root.Chart(cv, {
      plugins: [candlePlugin],
      data: { datasets },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false,
        plugins: {
          legend: { labels: { color: "#d5d9e0", boxWidth: 14, font: { size: 11 } , filter: (l) => l.text !== "All pools" } },
          tooltip: { callbacks: {
            title: (it) => awst(it[0].parsed.x / 1000) + " UTC",
            label: (c) => {
              if (c.dataset.candle) { const r = c.raw; return "O " + fmtPrice(r.o) + " H " + fmtPrice(r.h) + " L " + fmtPrice(r.l) + " C " + fmtPrice(r.c); }
              const s = c.raw.s;
              return s ? quoteName(s.pool) + " " + s.side + " · " + fmtPrice(s.price) + " · " + fmtUsd(s.vol) : "";
            },
          } },
          ...zoomOpts("x", onChange),
        },
        scales: {
          x: { type: "linear", min: xMin, max: xMax, ticks: xTicks(span), grid: { color: "#1c1c20" } },
          y: { type: histScale === "log" ? "logarithmic" : "linear", position: "left", ticks: { color: "#9aa3b3", callback: (v) => "$" + Number(v).toPrecision(4) }, grid: { color: "#1c1c20" } },
        },
      },
    });
    rescaleY(charts.hist, pricePts, histScale === "log");
    charts.hist.update("none");

    // Volume pane, sharing the x window.
    const vcv = document.getElementById("histVolChart");
    if (vcv) {
      if (charts.vol) charts.vol.destroy();
      charts.vol = new root.Chart(vcv, {
        type: "bar",
        data: { datasets: [{ label: "Volume (USD)", data: vol.map((v, i) => ({ x: (b0 + i * bucket + bucket / 2) * 1000, y: v })), backgroundColor: "rgba(170, 178, 192, 0.55)", barPercentage: 0.85, categoryPercentage: 1, barThickness: undefined }] },
        options: {
          responsive: true, maintainAspectRatio: false, animation: false,
          plugins: { legend: { display: false }, tooltip: { callbacks: { title: (it) => awst(it[0].parsed.x / 1000) + " UTC", label: (c) => "Volume " + fmtUsd(c.parsed.y) } }, ...zoomOpts("x", ({ chart }) => {
            histView = { min: chart.scales.x.min, max: chart.scales.x.max };
            charts.hist.options.scales.x.min = chart.scales.x.min; charts.hist.options.scales.x.max = chart.scales.x.max;
            rescaleY(charts.hist, pricePts, histScale === "log"); charts.hist.update("none"); drawBrush();
          }) },
          scales: {
            x: { type: "linear", min: xMin, max: xMax, offset: false, ticks: { display: false }, grid: { display: false } },
            y: { beginAtZero: true, ticks: { color: "#8b93a3", maxTicksLimit: 3, callback: (v) => fmtUsd(v) }, grid: { color: "#1c1c20" }, title: { display: true, text: "Volume", color: "#8b93a3", font: { size: 10 } } },
          },
        },
      });
      // bar width in pixels based on bucket
      const setBars = () => {
        const xs = charts.vol.scales.x;
        const px = Math.abs(xs.getPixelForValue(bucket * 1000) - xs.getPixelForValue(0)) * 0.8;
        charts.vol.data.datasets[0].barThickness = Math.max(2, Math.min(40, px));
      };
      setBars(); charts.vol.update("none");
    }
    brushState = { start: start * 1000, end: now * 1000, swaps: swaps.map((s) => ({ x: s.t * 1000, y: s.price })) };
    drawBrush();

    const gen = hist.generatedAt ? new Date(hist.generatedAt) : null;
    note.textContent = "Built from on-chain swap events in the five pools" + (swaps.length ? "" : " (no swaps in this window)") + ". Each point is a swap's execution price (fees included), converted to USD: USDC.inj at $1; LUNA at the CoinGecko hourly LUNA price for that time; ampLUNA at that LUNA price × the current Eris exchange rate; WBTC and PAXG at their CoinGecko hourly USD price. If a historical price is missing, the current price is used. Volume is the quote side of each swap in USD, shown in the pane below the price. Times are UTC. History file updated " + (gen ? awst(gen.getTime() / 1000) + " UTC" : "—") + (hist.topUpAt ? ", topped up live in this browser" : "") + ".";
  }

  // ---------- Range brush ----------
  let brushState = null;
  function drawBrush() {
    const cv = document.getElementById("histBrush");
    if (!cv || !brushState) return;
    const dpr = root.devicePixelRatio || 1;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const { start, end, swaps } = brushState;
    const X = (t) => ((t - start) / (end - start || 1)) * w;
    if (swaps.length) {
      const lo = Math.min(...swaps.map((s) => s.y)), hi = Math.max(...swaps.map((s) => s.y));
      const Y = (v) => h - 6 - ((v - lo) / (hi - lo || 1)) * (h - 12);
      ctx.strokeStyle = "rgba(220,224,232,0.7)"; ctx.lineWidth = 1; ctx.beginPath();
      swaps.forEach((s, i) => { const x = X(s.x), y = Y(s.y); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.stroke();
      ctx.fillStyle = "rgba(220,224,232,0.8)";
      swaps.forEach((s) => { ctx.beginPath(); ctx.arc(X(s.x), Y(s.y), 1.6, 0, Math.PI * 2); ctx.fill(); });
    }
    const vmin = histView ? histView.min : start, vmax = histView ? histView.max : end;
    const x1 = Math.max(0, X(vmin)), x2 = Math.min(w, X(vmax));
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(0, 0, x1, h); ctx.fillRect(x2, 0, w - x2, h);
    ctx.strokeStyle = "#c1121f"; ctx.lineWidth = 1.5;
    ctx.strokeRect(x1 + 0.75, 0.75, Math.max(2, x2 - x1 - 1.5), h - 1.5);
    ctx.fillStyle = "#c1121f";
    ctx.fillRect(x1 - 2, h / 2 - 8, 4, 16); ctx.fillRect(x2 - 2, h / 2 - 8, 4, 16);
  }
  function applyView(min, max) {
    if (!brushState) return;
    const span = brushState.end - brushState.start;
    const minRange = span / 200;
    if (max - min < minRange) { const c = (min + max) / 2; min = c - minRange / 2; max = c + minRange / 2; }
    if (min < brushState.start) { max += brushState.start - min; min = brushState.start; }
    if (max > brushState.end) { min -= max - brushState.end; max = brushState.end; }
    min = Math.max(min, brushState.start);
    histView = (min <= brushState.start + 1 && max >= brushState.end - 1) ? null : { min, max };
    if (charts.hist) {
      charts.hist.options.scales.x.min = min; charts.hist.options.scales.x.max = max;
      const pts = charts.hist.data.datasets.filter((d) => d.type !== "bar").flatMap((d) => d.data);
      rescaleY(charts.hist, pts, histScale === "log");
      charts.hist.update("none");
    }
    if (charts.vol) { charts.vol.options.scales.x.min = min; charts.vol.options.scales.x.max = max; charts.vol.update("none"); }
    drawBrush();
  }
  function bindBrush() {
    const cv = document.getElementById("histBrush");
    if (!cv) return;
    let drag = null;
    const tAt = (ev) => { const r = cv.getBoundingClientRect(); return brushState.start + ((ev.clientX - r.left) / r.width) * (brushState.end - brushState.start); };
    cv.addEventListener("pointerdown", (ev) => {
      if (!brushState) return;
      cv.setPointerCapture(ev.pointerId);
      const t = tAt(ev);
      const vmin = histView ? histView.min : brushState.start, vmax = histView ? histView.max : brushState.end;
      const r = cv.getBoundingClientRect();
      const tol = ((brushState.end - brushState.start) / r.width) * 10;
      if (Math.abs(t - vmin) < tol) drag = { mode: "l", vmin, vmax };
      else if (Math.abs(t - vmax) < tol) drag = { mode: "r", vmin, vmax };
      else if (t > vmin && t < vmax && histView) drag = { mode: "move", t0: t, vmin, vmax };
      else drag = { mode: "new", t0: t };
      ev.preventDefault();
    });
    cv.addEventListener("pointermove", (ev) => {
      if (!drag || !brushState) return;
      const t = tAt(ev);
      if (drag.mode === "l") applyView(Math.min(t, drag.vmax), drag.vmax);
      else if (drag.mode === "r") applyView(drag.vmin, Math.max(t, drag.vmin));
      else if (drag.mode === "move") { const d = t - drag.t0; applyView(drag.vmin + d, drag.vmax + d); }
      else applyView(Math.min(drag.t0, t), Math.max(drag.t0, t));
    });
    const end = () => { drag = null; };
    cv.addEventListener("pointerup", end);
    cv.addEventListener("pointercancel", end);
    root.addEventListener("resize", drawBrush);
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
        '<div class="feed-time"><span title="' + awst(r.t) + ' UTC">' + ago(r.t) + '</span><a class="ext" target="_blank" rel="noopener" href="' + txUrl(r.tx) + '">tx ' + esc(r.tx.slice(0, 6)) + "</a></div></div>";
    }).join("") || '<p class="muted">No recent activity found.</p>';
    const st = document.getElementById("feedStatus");
    if (st) st.textContent = "Swaps and liquidity changes · newest first · updated " + awst(Date.now() / 1000) + " UTC";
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
        plugins: { legend: { display: false }, tooltip: { callbacks: { title: (it) => awst(it[0].parsed.x / 1000) + " UTC", label: (c) => c.raw.burn ? "Burn " + fmtNum(c.raw.burn.amount, 2) + " · supply " + fmtNum(c.parsed.y, 2) : "Supply " + fmtNum(c.parsed.y, 2) } }, ...zoomOpts("x") },
        scales: {
          x: { type: "linear", ticks: { color: "#8b97ad", maxTicksLimit: 6, callback: (v) => awst(v / 1000).slice(0, 5) }, grid: { color: "#1b2436" } },
          y: { ticks: { color: "#8b97ad", callback: (v) => fmtNum(v, 0) }, grid: { color: "#1b2436" } },
        },
      },
    });
    const burned = burns.reduce((a, b) => a + b.amount, 0);
    document.getElementById("burnList").innerHTML = burns.slice().reverse().map((b) => '<div class="burn-row"><span class="burn-amt">−' + fmtNum(b.amount, 2) + ' DEEPSTATE</span><span class="muted">' + awst(b.t) + ' UTC</span><a class="ext" target="_blank" rel="noopener" href="' + txUrl(b.tx) + '">tx ' + esc(b.tx.slice(0, 6)) + "</a></div>").join("");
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
      if (ev.target.closest && ev.target.closest("#histReset")) { histView = null; renderHistory(); return; }
      const b = ev.target.closest && ev.target.closest("#histRange button, #histStyle button, #histScale button");
      if (!b) return;
      const pid = b.parentElement.id;
      if (pid === "histRange") { histRange = b.dataset.range; histView = null; }
      else if (pid === "histScale") { histScale = b.dataset.scale; }
      else { histStyle = b.dataset.style; }
      b.parentElement.querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
      renderHistory();
    });
  }

  function start() {
    bindControls();
    bindTips();
    bindHeat();
    bindBrush();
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
