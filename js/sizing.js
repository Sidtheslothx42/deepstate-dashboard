// Best trade size: profit-by-size curves for route-finder routes and profit loops.
// Uses the route finder's own simulation (DS_ROUTES.runPath). Read-only, no wallet.
(function (root) {
  "use strict";
  const R = () => root.DS_ROUTES;
  const NAMES = { DS: "DEEPSTATE", USDC: "USDC.inj", LUNA: "LUNA", ampLUNA: "ampLUNA", WBTC: "WBTC", PAXG: "PAXG" };
  const LO = 0.1, HI = 100000, N = 72;
  const fmtUsd = (v) => (v == null || !isFinite(v) ? "—" : (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: Math.abs(v) < 1 ? 4 : 2, maximumFractionDigits: Math.abs(v) < 1 ? 4 : 2 }));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Net profit in USD for an input worth inUsd. kind: "loop" | "route".
  function netAt(item, kind, inUsd, usd) {
    const start = kind === "loop" ? item.start : item.from;
    const p0 = usd[start];
    if (!(p0 > 0)) return null;
    const amt = inUsd / p0;
    const out = R().runPath(item.steps, amt);
    if (out == null || !(out > 0)) return null;
    const end = kind === "loop" ? start : item.to;
    const outUsd = out * usd[end];
    if (!isFinite(outUsd)) return null;
    return outUsd - inUsd - item.steps.length * item._gas;
  }

  function scan(item, kind, usd, gasUsd) {
    item._gas = gasUsd;
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const x = Math.pow(10, Math.log10(LO) + ((Math.log10(HI) - Math.log10(LO)) * i) / N);
      pts.push({ x, y: netAt(item, kind, x, usd) });
    }
    let bi = -1;
    pts.forEach((p, i) => { if (p.y != null && (bi < 0 || p.y > pts[bi].y)) bi = i; });
    if (bi < 0) return { pts, best: null };
    // Golden-section refinement in log space around the best sample.
    let a = Math.log10(pts[Math.max(0, bi - 1)].x), b = Math.log10(pts[Math.min(N, bi + 1)].x);
    const g = (Math.sqrt(5) - 1) / 2;
    let c = b - g * (b - a), d = a + g * (b - a);
    const f = (lx) => { const y = netAt(item, kind, Math.pow(10, lx), usd); return y == null ? -Infinity : y; };
    let fc = f(c), fd = f(d);
    for (let k = 0; k < 40 && b - a > 1e-6; k++) {
      if (fc > fd) { b = d; d = c; fd = fc; c = b - g * (b - a); fc = f(c); }
      else { a = c; c = d; fc = fd; d = a + g * (b - a); fd = f(d); }
    }
    let best = { x: pts[bi].x, y: pts[bi].y };
    const lx = (a + b) / 2, ly = f(lx);
    if (ly > best.y) best = { x: Math.pow(10, lx), y: ly };
    // Break-even: zero crossings of net profit (log-interpolated).
    const zeros = [];
    for (let i = 1; i <= N; i++) {
      const p = pts[i - 1], q = pts[i];
      if (p.y == null || q.y == null) continue;
      if ((p.y < 0 && q.y >= 0) || (p.y >= 0 && q.y < 0)) {
        const t = p.y / (p.y - q.y);
        zeros.push(Math.pow(10, Math.log10(p.x) + t * (Math.log10(q.x) - Math.log10(p.x))));
      }
    }
    const start = kind === "loop" ? item.start : item.from;
    return { pts, best, zeros, bestAmt: best.x / usd[start], start, profitable: best.y > 0 };
  }

  function drawCurve(cv, res) {
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    const W = cv.clientWidth || 240, H = cv.clientHeight || 84;
    cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const pts = res.pts.filter((p) => p.y != null);
    if (!pts.length) return;
    const padL = 4, padR = 4, padT = 8, padB = 14;
    const lx0 = Math.log10(LO), lx1 = Math.log10(HI);
    let ymin = Math.min(0, ...pts.map((p) => p.y)), ymax = Math.max(0, ...pts.map((p) => p.y));
    if (ymax - ymin < 1e-9) ymax = ymin + 1;
    const span = ymax - ymin; ymin -= span * 0.08; ymax += span * 0.08;
    const X = (x) => padL + ((Math.log10(x) - lx0) / (lx1 - lx0)) * (W - padL - padR);
    const Y = (y) => padT + (1 - (y - ymin) / (ymax - ymin)) * (H - padT - padB);
    // zero line
    ctx.strokeStyle = "#3a3a42"; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(padL, Y(0)); ctx.lineTo(W - padR, Y(0)); ctx.stroke(); ctx.setLineDash([]);
    // fill above/below zero by segments
    ctx.lineWidth = 1.8;
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i];
      ctx.strokeStyle = (p.y + q.y) / 2 > 0 ? "#2fd18b" : "#8b97ad";
      ctx.beginPath(); ctx.moveTo(X(p.x), Y(p.y)); ctx.lineTo(X(q.x), Y(q.y)); ctx.stroke();
    }
    for (const z of res.zeros || []) {
      ctx.fillStyle = "#f2b63d";
      ctx.beginPath(); ctx.arc(X(z), Y(0), 3, 0, Math.PI * 2); ctx.fill();
    }
    if (res.best) {
      const bx = X(res.best.x), by = Y(res.best.y);
      ctx.strokeStyle = "rgba(245,245,245,0.35)"; ctx.beginPath(); ctx.moveTo(bx, padT - 4); ctx.lineTo(bx, H - padB); ctx.stroke();
      ctx.fillStyle = res.best.y > 0 ? "#2fd18b" : "#f5f5f5";
      ctx.strokeStyle = "#0b0b0d"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(bx, by, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = "#6b7689"; ctx.font = "9px system-ui, sans-serif";
    ctx.textAlign = "left"; ctx.fillText("$0.10", padL, H - 3);
    ctx.textAlign = "right"; ctx.fillText("$100k", W - padR, H - 3);
    ctx.textAlign = "center"; ctx.fillText("$100", X(100), H - 3);
  }

  function summaryHtml(res, kind) {
    if (!res.best) return '<span class="muted">Cannot be priced at any size.</span>';
    const amt = res.bestAmt;
    const d = res.start === "WBTC" ? 8 : res.start === "PAXG" ? 6 : res.start === "DS" ? 2 : 4;
    const sizeTxt = fmtUsd(res.best.x) + " (" + amt.toLocaleString("en-US", { maximumFractionDigits: d }) + " " + esc(NAMES[res.start]) + ")";
    if (res.profitable) {
      return '<b class="up">Best size ' + sizeTxt + ", profit " + fmtUsd(res.best.y) + "</b>";
    }
    let be = "";
    if (res.zeros.length) be = " · break-even near " + res.zeros.map(fmtUsd).join(", ");
    else be = " · never profitable at any size from $0.10 to $100k";
    const label = kind === "route" ? "best net" : "least loss";
    return '<b class="muted-strong">Best size ' + sizeTxt + ", " + label + " " + fmtUsd(res.best.y) + "</b><span class=\"muted\">" + be + "</span>";
  }

  function block(res, kind) {
    const wrap = document.createElement("div");
    wrap.className = "size-block";
    const note = kind === "route" ? "Net = output value − input value − gas, at current USD prices" : "Net = value returned − value in − gas";
    wrap.innerHTML = '<div class="size-summary small">' + summaryHtml(res, kind) + '</div><canvas class="size-curve" aria-label="Profit by trade size"></canvas><div class="muted tiny">' + note + " · profit by size (log)</div>";
    return wrap;
  }

  let last = { routes: [], loops: [] };

  function decorate() {
    const R0 = R();
    if (!R0 || !R0.getModel) return;
    const m = R0.getModel(), ex = R0.getExtra();
    if (!m || !ex) return;
    const usd = R0.usdPrices(m);
    const gasUsd = root.DS_CONFIG.signals.gasLunaPerSwap * (m.lunaUsd || 0);
    const fr = R0.getLastFinder && R0.getLastFinder();
    const routeRows = document.querySelectorAll("#routeResults .route-row");
    last.routes = [];
    if (fr) routeRows.forEach((row, i) => {
      const r = fr.routes[i];
      if (!r || row.querySelector(".size-block")) return;
      const res = scan(r, "route", usd, gasUsd);
      last.routes.push({ r, res });
      row.appendChild(block(res, "route"));
      drawCurve(row.querySelector("canvas.size-curve"), res);
    });
    const lp = R0.getLastLoops && R0.getLastLoops();
    const loopRows = document.querySelectorAll("#loopResults .loop-row");
    last.loops = [];
    if (lp) loopRows.forEach((row, i) => {
      const l = lp.loops[i];
      if (!l || row.querySelector(".size-block")) return;
      const res = scan(l, "loop", usd, gasUsd);
      last.loops.push({ l, res });
      row.appendChild(block(res, "loop"));
      drawCurve(row.querySelector("canvas.size-curve"), res);
    });
    document.dispatchEvent(new CustomEvent("ds-sized", { detail: last }));
  }

  let pending = false;
  function schedule() { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; try { decorate(); } catch (e) { console.warn("sizing", e); } }); }
  document.addEventListener("ds-routes", schedule);
  // Routes may already have rendered before this script ran (snapshot fallback): decorate what is there.
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", schedule); else schedule();
  setTimeout(schedule, 1500);
  root.addEventListener("resize", () => {
    document.querySelectorAll("canvas.size-curve").forEach((cv) => {
      const row = cv.closest(".route-row, .loop-row");
      const list = row && row.classList.contains("loop-row") ? last.loops : last.routes;
      const idx = row ? [...row.parentNode.querySelectorAll(row.classList.contains("loop-row") ? ".loop-row" : ".route-row")].indexOf(row) : -1;
      if (list && list[idx]) drawCurve(cv, list[idx].res);
    });
  });
  root.DS_SIZING = { scan, getLast: () => last };
})(typeof globalThis !== "undefined" ? globalThis : this);
