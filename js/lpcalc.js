// LP earnings calculator: estimated fee earnings per pool and an impermanent-loss curve.
// Estimates only. Read-only, no wallet, no address input.
(function (root) {
  "use strict";
  const C = () => root.DS_CONFIG;
  let model = null;
  let poolKey = "USDC";
  let deposit = 100;
  let move = 0; // percent price change of DEEPSTATE vs the quote asset
  const fmtUsd = (v, d) => (v == null || !isFinite(v) ? "—" : (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d }));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function fallbackPrices() {
    const fb = {};
    if (!model) return fb;
    fb.ampRate = model.ampRate;
    for (const p of model.pools || []) if (p.quoteUsd != null) fb[p.key] = p.quoteUsd;
    return fb;
  }

  function volumes() {
    const H = root.DS_VISUALS && root.DS_VISUALS.getHistory && root.DS_VISUALS.getHistory();
    const out = {};
    for (const p of C().pools) out[p.key] = { v24: 0, v7: 0, n24: 0, n7: 0 };
    if (!H || !H.records) return { out, ready: false };
    const E = root.DS_EVENTS;
    const now = Math.max(Date.now() / 1000, ...H.records.map((r) => r.t));
    const fb = fallbackPrices();
    for (const r of H.records) {
      if (r.kind !== "swap" || !out[r.pool]) continue;
      const q = E.quoteUsdAt(r.pool, r.t, H.quoteHistory, fb);
      if (q == null) continue;
      const vol = r.quote * q;
      if (!(vol >= 0)) continue;
      if (r.t >= now - 7 * 86400) { out[r.pool].v7 += vol; out[r.pool].n7++; }
      if (r.t >= now - 86400) { out[r.pool].v24 += vol; out[r.pool].n24++; }
    }
    return { out, ready: true };
  }

  // Standard 50/50 constant-product impermanent loss for a price ratio r.
  const il = (r) => (r > 0 ? (2 * Math.sqrt(r)) / (1 + r) - 1 : -1);

  function drawIL(cv) {
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    const W = cv.clientWidth || 400, H = cv.clientHeight || 220;
    cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const padL = 46, padR = 12, padT = 12, padB = 26;
    const x0 = Math.log(0.1), x1 = Math.log(6); // -90% .. +500%
    const pts = [];
    for (let i = 0; i <= 160; i++) {
      const lr = x0 + ((x1 - x0) * i) / 160;
      pts.push({ r: Math.exp(lr), y: il(Math.exp(lr)) * 100 });
    }
    const ymin = Math.min(-5, ...pts.map((p) => p.y)) * 1.05;
    const X = (r) => padL + ((Math.log(r) - x0) / (x1 - x0)) * (W - padL - padR);
    const Y = (y) => padT + (1 - (y - ymin) / (0 - ymin)) * (H - padT - padB);
    ctx.strokeStyle = "#1c1c20"; ctx.lineWidth = 1;
    ctx.fillStyle = "#9aa3b3"; ctx.font = "10px system-ui, sans-serif"; ctx.textAlign = "right";
    const step = ymin < -60 ? 20 : ymin < -25 ? 10 : 5;
    for (let y = 0; y >= ymin; y -= step) {
      ctx.beginPath(); ctx.moveTo(padL, Y(y)); ctx.lineTo(W - padR, Y(y)); ctx.stroke();
      ctx.fillText(y + "%", padL - 6, Y(y) + 3);
    }
    ctx.textAlign = "center";
    for (const pc of [-90, -50, 0, 100, 200, 500]) {
      const r = 1 + pc / 100;
      ctx.fillText((pc > 0 ? "+" : pc < 0 ? "−" : "") + Math.abs(pc) + "%", X(r), H - 8);
    }
    // no-change marker
    ctx.strokeStyle = "#3a3a42"; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(X(1), padT); ctx.lineTo(X(1), H - padB); ctx.stroke(); ctx.setLineDash([]);
    const grad = ctx.createLinearGradient(0, padT, 0, H - padB);
    grad.addColorStop(0, "rgba(180,140,255,0.35)"); grad.addColorStop(1, "rgba(180,140,255,0.02)");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.moveTo(X(pts[0].r), Y(0));
    for (const p of pts) ctx.lineTo(X(p.r), Y(p.y));
    ctx.lineTo(X(pts[pts.length - 1].r), Y(0)); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#b48cff"; ctx.lineWidth = 2;
    ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(X(p.r), Y(p.y)) : ctx.moveTo(X(p.r), Y(p.y)))); ctx.stroke();
    const r = 1 + move / 100;
    const yv = il(r) * 100;
    ctx.strokeStyle = "rgba(245,245,245,0.5)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X(r), padT); ctx.lineTo(X(r), H - padB); ctx.stroke();
    ctx.fillStyle = "#f5f5f5"; ctx.strokeStyle = "#0b0b0d"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(X(r), Y(yv), 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  function render() {
    const host = document.getElementById("lpBody");
    if (!host || !model) return;
    const pools = model.pools || [];
    const pool = pools.find((p) => p.key === poolKey) || pools[0];
    if (!pool) return;
    poolKey = pool.key;
    const { out, ready } = volumes();
    const v = out[pool.key] || { v24: 0, v7: 0 };
    const fee = pool.pclParams && pool.pclParams.midFee != null ? pool.pclParams.midFee : 0.0026;
    const outFee = pool.pclParams && pool.pclParams.outFee != null ? pool.pclParams.outFee : null;
    const tvl = pool.tvlUsd || 0;
    const share = deposit > 0 ? deposit / (tvl + deposit) : 0;
    const daily = v.v24 * fee * share;
    const weekly = v.v7 * fee * share;
    const yearly = (v.v7 / 7) * 365 * fee * share;
    const apr = deposit > 0 ? (yearly / deposit) * 100 : null;
    const sel = host.querySelector("#lpPool");
    if (!sel) {
      host.innerHTML =
        '<div class="lp-form">' +
        '<label>Pool<select id="lpPool"></select></label>' +
        '<label>Deposit (USD)<span class="amount-row"><span>$</span><input id="lpDeposit" type="number" min="0" step="any" inputmode="decimal"></span></label>' +
        '<div class="seg" id="lpQuick"><button type="button" data-amt="10">$10</button><button type="button" data-amt="100" class="active">$100</button><button type="button" data-amt="1000">$1k</button></div>' +
        "</div>" +
        '<div class="lp-cards" id="lpCards"></div>' +
        '<div class="lp-cards lp-rewards" id="lpRewards"></div>' +
        '<div class="lp-il">' +
        '<div class="lp-il-head"><h3>Impermanent loss estimate</h3><label class="il-slider">DEEPSTATE price move <input id="ilRange" type="range" min="-90" max="500" step="1" value="0"><output id="ilOut"></output></label></div>' +
        '<div class="chart-wrap il-wrap"><canvas id="ilChart" aria-label="Impermanent loss by price move"></canvas></div>' +
        '<div class="lp-cards il-cards" id="ilCards"></div>' +
        "</div>" +
        '<div class="lp-foot"><a class="ext" id="lpProvide" target="_blank" rel="noopener" href="#">Provide liquidity on Astroport ↗</a>' +
        '<span class="muted small" id="lpNote"></span></div>';
    }
    const selEl = host.querySelector("#lpPool");
    selEl.innerHTML = pools.map((p) => '<option value="' + p.key + '"' + (p.key === poolKey ? " selected" : "") + ">" + esc(p.label) + "</option>").join("");
    const dep = host.querySelector("#lpDeposit");
    if (document.activeElement !== dep) dep.value = deposit;
    host.querySelector("#ilRange").value = move;
    const cards = [
      ["Pool TVL", fmtUsd(tvl), ""],
      ["Your share", (share * 100).toFixed(share < 0.001 ? 4 : 2) + "%", "of pool after deposit"],
      ["24h volume", ready ? fmtUsd(v.v24) : "…", v.n24 + " swaps"],
      ["7d volume", ready ? fmtUsd(v.v7) : "…", v.n7 + " swaps"],
      ["Est. daily fees", ready ? fmtUsd(daily, daily < 1 ? 4 : 2) : "…", "from 24h volume"],
      ["Est. weekly fees", ready ? fmtUsd(weekly, weekly < 1 ? 4 : 2) : "…", "from 7d volume"],
      ["Est. yearly fees", ready ? fmtUsd(yearly, yearly < 1 ? 4 : 2) : "…", apr != null ? "≈ " + apr.toFixed(2) + "% of deposit" : ""],
    ];
    host.querySelector("#lpCards").innerHTML = cards.map((c, i) => '<div class="lp-card' + (i >= 4 ? " earn" : "") + '"><span class="muted">' + c[0] + "</span><b>" + c[1] + '</b><span class="muted small">' + c[2] + "</span></div>").join("");
    const r = 1 + move / 100;
    const ilv = il(r) * 100;
    const hold = deposit; // value if held, relative comparison uses deposit as the starting value
    host.querySelector("#ilOut").textContent = (move > 0 ? "+" : move < 0 ? "−" : "") + Math.abs(move) + "%";
    host.querySelector("#ilCards").innerHTML =
      '<div class="lp-card"><span class="muted">Price move</span><b>' + (move > 0 ? "+" : move < 0 ? "−" : "") + Math.abs(move) + '%</b><span class="muted small">DEEPSTATE vs ' + esc(pool.quote === "USDC" ? "USDC.inj" : pool.quote) + "</span></div>" +
      '<div class="lp-card"><span class="muted">Impermanent loss</span><b class="' + (ilv < -0.005 ? "down" : "") + '">' + (ilv < 0 ? "−" : "") + Math.abs(ilv).toFixed(2) + '%</b><span class="muted small">vs holding both assets</span></div>' +
      '<div class="lp-card"><span class="muted">Value gap on deposit</span><b>' + fmtUsd((hold * ilv) / 100, 2) + '</b><span class="muted small">estimate, before fees earned</span></div>';
    const rwBox = host.querySelector("#lpRewards");
    if (rwBox) {
      const rr = root.DS_REWARDS && root.DS_REWARDS.aprs ? root.DS_REWARDS.aprs().find((x) => x.key === pool.key) : null;
      if (rr) {
        const rew = rr.rewardApr != null && yearly != null && deposit > 0 ? deposit * rr.rewardApr / 100 : null;
        rwBox.innerHTML = '<div class="lp-card"><span class="muted">Fee APR (est.)</span><b>' + (rr.feeApr == null ? "—" : rr.feeApr.toFixed(2) + "%") + '</b><span class="muted small">from 7d volume</span></div>' +
          '<div class="lp-card"><span class="muted">Reward APR</span><b>' + (rr.rewardApr == null ? "—" : rr.rewardApr.toFixed(2) + "%") + '</b><span class="muted small">' + (rr.rewardApr === 0 ? "no incentives on this pool" : rr.rewardNote || "Astroport incentives") + '</span></div>' +
          '<div class="lp-card earn"><span class="muted">Est. yearly fees + rewards</span><b>' + (yearly == null ? "—" : fmtUsd(yearly + (rew || 0), yearly + (rew || 0) < 1 ? 4 : 2)) + '</b><span class="muted small">total APR ' + (rr.total == null ? "—" : rr.total.toFixed(2) + "%") + '</span></div>';
      }
    }
    host.querySelector("#lpProvide").href = "https://app.astroport.fi/pools/" + pool.address + "/provide";
    host.querySelector("#lpNote").textContent = "Estimates only. Fees = volume × the pool's mid fee (" + (fee * 100).toFixed(2) + "%" + (outFee != null ? ", rising toward " + (outFee * 100).toFixed(2) + "% when the pool is imbalanced" : "") + ") × your share after the deposit. Yearly uses the 7-day average. Impermanent loss uses the standard 50/50 formula, an approximation for concentrated pools. Past volume does not predict future volume.";
    drawIL(host.querySelector("#ilChart"));

    if (!host.dataset.bound) {
      host.dataset.bound = "1";
      host.addEventListener("change", (ev) => {
        if (ev.target.id === "lpPool") { poolKey = ev.target.value; render(); }
        if (ev.target.id === "lpDeposit") { const x = Number(ev.target.value); deposit = isFinite(x) && x >= 0 ? x : 0; render(); }
      });
      host.addEventListener("input", (ev) => {
        if (ev.target.id === "lpDeposit") { const x = Number(ev.target.value); deposit = isFinite(x) && x >= 0 ? x : 0; render(); }
        if (ev.target.id === "ilRange") { move = Number(ev.target.value); render(); }
      });
      host.addEventListener("click", (ev) => {
        const b = ev.target.closest("#lpQuick button");
        if (!b) return;
        deposit = Number(b.dataset.amt);
        host.querySelectorAll("#lpQuick button").forEach((x) => x.classList.toggle("active", x === b));
        render();
      });
    }
  }

  function start() {
    if (root.DS_UI && root.DS_UI.render) {
      const orig = root.DS_UI.render;
      root.DS_UI.render = function (m, err) { orig(m, err); if (m) { model = m; try { render(); } catch (e) { console.warn("lp", e); } } };
    }
    setInterval(() => { try { render(); } catch (e) {} }, 15000);
    setTimeout(() => { try { render(); } catch (e) {} }, 3000);
    // The model may already have rendered before this script wrapped DS_UI.render.
    const late = () => { const m = root.DS_ROUTES && root.DS_ROUTES.getModel && root.DS_ROUTES.getModel(); if (m && m !== model) { model = m; try { render(); } catch (e) { console.warn("lp", e); } } else if (model) { try { render(); } catch (e) {} } };
    setTimeout(late, 500); setTimeout(late, 4000); setInterval(late, 15000);
    root.addEventListener("resize", () => { const cv = document.getElementById("ilChart"); if (cv) drawIL(cv); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  root.DS_LP = { render, il };
})(typeof globalThis !== "undefined" ? globalThis : this);
