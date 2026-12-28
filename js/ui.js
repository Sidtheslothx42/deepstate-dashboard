// UI layer: renders a dashboard model into the page. No chain queries here.
(function (root) {
  const charts = {};
  let slipSide = "buy";
  let lastModel = null;

  const fmtUsd = (v, d) => v == null || !isFinite(v) ? "Unavailable" : "$" + Number(v).toLocaleString("en-US", { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d });
  const fmtPrice = (v) => v == null || !isFinite(v) ? "Unavailable" : "$" + Number(v).toPrecision(5);
  const fmtNum = (v, d) => v == null || !isFinite(v) ? "Unavailable" : Number(v).toLocaleString("en-US", { maximumFractionDigits: d == null ? 2 : d });
  const fmtPct = (v, d) => v == null || !isFinite(v) ? "Unavailable" : Number(v).toFixed(d == null ? 2 : d) + "%";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function awst(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    return new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Perth", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(d) + " AWST";
  }

  function shortAddr(a) { return a.slice(0, 12) + "…" + a.slice(-6); }

  function history() {
    try { return JSON.parse(localStorage.getItem("ds_history") || "[]"); } catch (e) { return []; }
  }
  function pushHistory(model) {
    if (model.source !== "live" || model.refPrice == null) return history();
    const h = history();
    const last = h[h.length - 1];
    if (!last || last.t !== model.fetchedAt) h.push({ t: model.fetchedAt, p: model.refPrice, l: model.lunaUsd });
    while (h.length > 288) h.shift();
    try { localStorage.setItem("ds_history", JSON.stringify(h)); } catch (e) {}
    return h;
  }

  function setStatus(model, error) {
    const badge = document.getElementById("liveBadge");
    if (model && model.source === "live") { badge.textContent = "Live · refreshes every 30s"; badge.className = "badge live"; }
    else if (model) { badge.textContent = "Snapshot · live query failed"; badge.className = "badge snap"; }
    else { badge.textContent = "Unavailable"; badge.className = "badge neutral"; }
    const up = document.getElementById("updated");
    if (model) up.textContent = (model.source === "live" ? "Last updated: " : "Snapshot taken: ") + awst(model.source === "live" ? model.fetchedAt : model.snapshotAt);
    if (error && model && model.source !== "live") up.textContent += " · " + error;
    document.getElementById("blockInfo").textContent = model && model.block ? "Block " + fmtNum(model.block.height, 0) + (model.lcd ? " · " + model.lcd.replace("https://", "") : "") : "Block —";
  }

  function renderKpis(model, hist) {
    const h = model.headline;
    const v = model.validator || {};
    const change = hist.length >= 2 ? (hist[hist.length - 1].p / hist[0].p - 1) * 100 : null;
    const cards = [
      { label: "DEEPSTATE price", value: fmtPrice(model.refPrice), detail: "TVL-weighted across pools" + (change != null ? " · " + (change >= 0 ? "+" : "") + change.toFixed(2) + "% since first reading in this browser" : " · trend builds as readings accrue"), accent: "#e5484d", spark: true },
      { label: "LUNA price", value: model.lunaUsd != null ? fmtUsd(model.lunaUsd, 5) : "Unavailable", detail: model.lunaUsdSource || "", accent: "#4c8dff" },
      { label: "Total liquidity", value: fmtUsd(model.totalTvl), detail: model.pools.filter((p) => p.tvlUsd != null).length + " of 5 pools priced", accent: "#38d1d6" },
      { label: "Headline spread", value: h ? fmtPct(h.pct) : "Unavailable", detail: h ? h.low.label + " → " + h.high.label : "Pools under $1 TVL excluded", accent: h ? ({ green: "#2fd18b", amber: "#f2b63d", red: "#f0525f", grey: "#6b7689" }[model.signal.level]) : "#6b7689" },
      { label: "Validator voting power", value: v.tokensLuna != null ? fmtNum(v.tokensLuna, 0) + " LUNA" : "Unavailable", detail: v.rank ? "Rank " + v.rank + " of " + v.bondedCount + (v.sharePct != null ? " · " + v.sharePct.toFixed(3) + "% of bonded" : "") : "", accent: "#b48cff" },
    ];
    document.getElementById("kpis").innerHTML = cards.map((c, i) =>
      '<div class="kpi" style="--accent:' + c.accent + '"><div class="label">' + esc(c.label) + '</div><div class="value">' + esc(c.value) + '</div><div class="detail">' + esc(c.detail) + "</div>" + (c.spark ? '<canvas id="spark"></canvas>' : "") + "</div>"
    ).join("");
    if (root.Chart && hist.length >= 2) {
      const ctx = document.getElementById("spark");
      if (charts.spark) charts.spark.destroy();
      charts.spark = new root.Chart(ctx, {
        type: "line",
        data: { labels: hist.map((x) => x.t), datasets: [{ data: hist.map((x) => x.p), borderColor: "#e5484d", borderWidth: 1.5, pointRadius: 0, tension: 0.3, fill: false }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { enabled: false } }, scales: { x: { display: false }, y: { display: false } }, animation: false },
      });
    }
  }

  function renderSignal(model) {
    const s = model.signal || { level: "grey", label: "Unavailable", detail: "" };
    document.getElementById("signalLight").className = "signal-light " + s.level;
    document.getElementById("signalLabel").textContent = s.label;
    document.getElementById("signalDetail").textContent = s.detail;
  }

  const POOL_COLORS = { USDC: "#4c8dff", LUNA: "#e5484d", ampLUNA: "#38d1d6", PAXG: "#f2b63d", WBTC: "#b48cff" };

  function renderPrices(model) {
    const pools = model.pools;
    if (root.Chart) {
      const ctx = document.getElementById("priceChart");
      if (charts.price) charts.price.destroy();
      const ref = model.refPrice;
      charts.price = new root.Chart(ctx, {
        type: "bar",
        data: {
          labels: pools.map((p) => p.label.replace("DEEPSTATE/", "")),
          datasets: [{ data: pools.map((p) => p.priceUsd), backgroundColor: pools.map((p) => POOL_COLORS[p.key] || "#6b7689"), borderRadius: 6, barThickness: 38 }],
        },
        options: {
          responsive: true, maintainAspectRatio: false, animation: false,
          plugins: {
            legend: { display: false },
            tooltip: { callbacks: { label: (c) => fmtPrice(c.raw) + (ref ? "  (" + ((c.raw / ref - 1) * 100).toFixed(2) + "% vs weighted)" : "") } },
          },
          scales: {
            x: { ticks: { color: "#8b97ad" }, grid: { display: false } },
            y: { ticks: { color: "#8b97ad", callback: (v) => "$" + Number(v).toPrecision(3) }, grid: { color: "#1b2436" }, beginAtZero: false },
          },
        },
      });
    }
    document.getElementById("priceCards").innerHTML = pools.map((p) => {
      if (p.priceUsd == null) return '<div class="pcard"><div class="name">' + esc(p.label) + '</div><div class="p">Unavailable</div><div class="d muted">' + esc(p.error ? "pool query failed" : "USD price for " + p.quote + " unavailable") + "</div></div>";
      const d = model.refPrice ? (p.priceUsd / model.refPrice - 1) * 100 : null;
      const cls = d == null ? "flat" : Math.abs(d) < 0.5 ? "flat" : d > 0 ? "up" : "down";
      return '<div class="pcard"><div class="name">' + esc(p.label) + '</div><div class="p">' + fmtPrice(p.priceUsd) + '</div><div class="d ' + cls + '">' + (d == null ? "" : (d >= 0 ? "+" : "") + d.toFixed(2) + "% vs weighted") + '</div><div class="d muted">' + fmtNum(p.priceInQuote, 6) + " " + esc(p.quote) + "</div></div>";
    }).join("");
  }

  function renderDepth(model) {
    const pools = model.pools;
    if (root.Chart) {
      const ctx = document.getElementById("tvlChart");
      if (charts.tvl) charts.tvl.destroy();
      charts.tvl = new root.Chart(ctx, {
        type: "bar",
        data: { labels: pools.map((p) => p.label.replace("DEEPSTATE/", "")), datasets: [{ data: pools.map((p) => p.tvlUsd), backgroundColor: pools.map((p) => POOL_COLORS[p.key] || "#6b7689"), borderRadius: 6 }] },
        options: {
          indexAxis: "y", responsive: true, maintainAspectRatio: false, animation: false,
          plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => fmtUsd(c.raw) + (model.totalTvl ? " · " + ((c.raw / model.totalTvl) * 100).toFixed(1) + "% of total" : "") } } },
          scales: { x: { type: "logarithmic", min: 0.001, ticks: { color: "#8b97ad", autoSkip: true, maxTicksLimit: 8, callback: (v) => { const n = Number(v); const e = Math.log10(n); return Math.abs(e - Math.round(e)) < 1e-9 ? "$" + fmtNum(n, 3) : ""; } }, grid: { color: "#1b2436" } }, y: { ticks: { color: "#8b97ad" }, grid: { display: false } } },
        },
      });
    }
    document.getElementById("depthBars").innerHTML = pools.map((p) => {
      if (p.deepstate == null) return '<div class="depth-row"><div class="top"><span>' + esc(p.label) + '</span><span class="muted">Unavailable</span></div></div>';
      const dsUsd = p.priceUsd != null ? p.deepstate * p.priceUsd : null;
      const qUsd = p.quoteUsd != null ? p.quoteAmount * p.quoteUsd : null;
      const tot = (dsUsd || 0) + (qUsd || 0);
      const dsPct = tot > 0 && dsUsd != null ? (dsUsd / tot) * 100 : 50;
      const thin = p.tvlUsd != null && p.tvlUsd < root.DS_CONFIG.signals.thinPoolUsd;
      return '<div class="depth-row"><div class="top"><span>' + esc(p.label) + (thin ? ' <span class="muted">· thin</span>' : "") + '</span><span>' + (p.tvlUsd != null ? fmtUsd(p.tvlUsd) : "USD unavailable") + '</span></div>' +
        '<div class="stack"><span class="ds" style="width:' + dsPct.toFixed(1) + '%"></span><span class="q" style="width:' + (100 - dsPct).toFixed(1) + '%"></span></div>' +
        '<div class="top muted"><span>' + fmtNum(p.deepstate, 2) + ' DEEPSTATE</span><span>' + (p.quoteAmount > 0 && p.quoteAmount < 0.0001 ? p.quoteAmount.toExponential(2) : fmtNum(p.quoteAmount, p.quoteDecimals > 8 ? 8 : 4)) + " " + esc(p.quote) + "</span></div></div>";
    }).join("") + '<div class="legend"><span><i style="background:#e5484d"></i>DEEPSTATE side</span><span><i style="background:#4c8dff"></i>Quote side</span><span>TVL chart uses a log scale</span></div>';
  }

  function cellClass(pct, thin) {
    const s = root.DS_CONFIG.signals;
    const a = Math.abs(pct);
    if (a <= s.feeFloorPct) return "cell-grey";
    if (a >= s.wideSpreadPct) return "cell-red";
    return thin ? "cell-amber" : "cell-green";
  }

  function renderSpread(model) {
    const pools = model.pools;
    let html = "<thead><tr><th>Price in row ÷ column</th>" + pools.map((p) => "<th>" + esc(p.quote) + "</th>").join("") + "</tr></thead><tbody>";
    for (const r of pools) {
      html += "<tr><td>" + esc(r.label) + "</td>";
      for (const c of pools) {
        if (r === c) { html += '<td class="cell-grey">—</td>'; continue; }
        if (r.priceUsd == null || c.priceUsd == null) { html += '<td class="cell-grey">Unavailable</td>'; continue; }
        const pct = (r.priceUsd / c.priceUsd - 1) * 100;
        const thin = Math.min(r.tvlUsd || 0, c.tvlUsd || 0) < root.DS_CONFIG.signals.thinPoolUsd;
        html += '<td class="' + cellClass(pct, thin) + '">' + (pct >= 0 ? "+" : "") + pct.toFixed(2) + "%</td>";
      }
      html += "</tr>";
    }
    html += "</tbody>";
    document.getElementById("spreadTable").innerHTML = html;
    const a = model.arb;
    let line = "";
    if (model.allSpread) line += "Widest gap across all five pools: " + fmtPct(model.allSpread.pct) + " (" + model.allSpread.low.label + " to " + model.allSpread.high.label + "). ";
    if (a && a.available) line += "Best simulated round trip (" + a.route + ", $" + a.sizeUsd + "): gross " + fmtUsd(a.grossUsd, 4) + ", estimated gas " + fmtUsd(a.gasUsd, 4) + ", net " + fmtUsd(a.netUsd, 4) + "." + (a.ampValued ? " ampLUNA proceeds valued at the Eris hub rate." : "");
    else if (a) line += "Round-trip simulation unavailable: " + a.reason + ".";
    document.getElementById("arbLine").textContent = line;
  }

  function slipColor(pct) {
    if (pct == null) return "#6b7689";
    if (pct < 1) return "#2fd18b";
    if (pct < 5) return "#f2b63d";
    return "#f0525f";
  }

  function renderSlippage(model) {
    document.getElementById("slipGrid").innerHTML = model.pools.map((p) => {
      const rows = (p.slippage || []).map((s) => {
        const pct = slipSide === "buy" ? s.buyPct : s.sellPct;
        const w = pct == null ? 0 : Math.max(2, Math.min(100, pct));
        return '<div class="srow"><span class="muted">$' + fmtNum(s.usd, 0) + '</span><div class="meter"><span style="width:' + w.toFixed(1) + "%;background:" + slipColor(pct) + '"></span></div><span class="v">' + (pct == null ? "n/a" : pct.toFixed(2) + "%") + "</span></div>";
      }).join("");
      return '<div class="slip"><h3>' + esc(p.label) + "</h3>" + (rows || '<div class="muted small">Unavailable</div>') + "</div>";
    }).join("") + "";
  }

  function gauge(pct, color) {
    const r = 62, c = 2 * Math.PI * r;
    const v = pct == null ? 0 : Math.max(0, Math.min(100, pct));
    return '<svg width="150" height="150" viewBox="0 0 150 150"><circle cx="75" cy="75" r="' + r + '" stroke="#1b2436" stroke-width="12" fill="none"/><circle cx="75" cy="75" r="' + r + '" stroke="' + color + '" stroke-width="12" fill="none" stroke-linecap="round" stroke-dasharray="' + (c * v / 100).toFixed(2) + " " + c.toFixed(2) + '"/></svg>';
  }

  function renderValidator(model) {
    const v = model.validator;
    document.getElementById("valAddr").textContent = shortAddr(root.DS_CONFIG.validator.operator);
    if (!v) { document.getElementById("validatorBody").innerHTML = '<p class="muted">Validator stats unavailable.</p>'; return; }
    const up = v.uptimePct;
    const stat = (k, val) => '<div class="stat"><div class="k">' + k + '</div><div class="v">' + val + "</div></div>";
    document.getElementById("validatorBody").innerHTML =
      '<div class="gauge">' + gauge(up, up != null && up >= 99 ? "#2fd18b" : "#f2b63d") + '<div class="gv"><b>' + (up != null ? up.toFixed(2) + "%" : "n/a") + '</b><span>uptime</span></div></div>' +
      '<div class="stats">' +
      stat("Moniker", esc(v.moniker || "Unavailable")) +
      stat("Status", v.jailed == null ? "Unavailable" : v.jailed ? '<span class="pill bad">Jailed</span>' : '<span class="pill ok">Bonded · not jailed</span>') +
      stat("Bonded", v.tokensLuna != null ? fmtNum(v.tokensLuna, 2) + " LUNA" : "Unavailable") +
      stat("Rank", v.rank ? v.rank + " of " + v.bondedCount : "Unavailable") +
      stat("Commission", v.commission != null ? fmtPct(v.commission * 100, 1) : "Unavailable") +
      stat("Missed blocks", v.missedBlocks != null ? fmtNum(v.missedBlocks, 0) + " of " + fmtNum(v.signedWindow, 0) : "Unavailable") +
      stat("Delegators", v.delegators != null ? fmtNum(v.delegators, 0) : "Unavailable") +
      stat("Est. APR after commission", v.aprNetEst != null ? fmtPct(v.aprNetEst * 100, 1) : "Unavailable") +
      "</div>";
  }

  function renderSupply(model) {
    const el = document.getElementById("supplyBody");
    if (model.supply == null) { el.innerHTML = '<p class="muted">Supply unavailable.</p>'; return; }
    const max = model.maxSupply;
    const gone = Math.max(0, max - model.supply);
    const pct = (model.supply / max) * 100;
    el.innerHTML =
      '<div class="big">' + fmtNum(model.supply, 2) + ' <span class="muted" style="font-size:14px">DEEPSTATE</span></div>' +
      '<div class="supply-bar"><span class="circ" style="width:' + pct.toFixed(3) + '%"></span><span class="gone" style="width:' + (100 - pct).toFixed(3) + '%"></span></div>' +
      '<div class="legend"><span><i style="background:#e5484d"></i>Current total supply ' + pct.toFixed(3) + '%</span><span><i style="background:#2a3448"></i>Below 80M max ' + (100 - pct).toFixed(3) + "%</span></div>" +
      '<div class="rows"><div class="stat"><div class="k">Max supply</div><div class="v">' + fmtNum(max, 0) + '</div></div>' +
      '<div class="stat"><div class="k">Below max (burned or never issued)</div><div class="v">' + fmtNum(gone, 2) + "</div></div>" +
      '<div class="stat"><div class="k">Market cap at weighted price</div><div class="v">' + fmtUsd(model.marketCapUsd, 0) + "</div></div></div>" +
      '<p class="muted small">Circulating supply is unavailable: no list of non-circulating wallets is published on-chain.</p>';
  }

  function renderAddresses() {
    const c = root.DS_CONFIG;
    const rows = [["DEEPSTATE token (CW20)", c.token.contract]].concat(c.pools.map((p) => [p.label + " pool", p.address]))
      .concat([["LUNA/USDC.inj reference pool", c.lunaUsdcPool], ["Eris hub (ampLUNA rate)", c.erisHub], ["Astroport factory", c.astroportFactory], ["DeepState validator", c.validator.operator]]);
    document.getElementById("addrTable").innerHTML = "<thead><tr><th>Item</th><th style='text-align:left'>Address</th></tr></thead><tbody>" +
      rows.map((r) => "<tr><td>" + esc(r[0]) + "</td><td class='mono' style='text-align:left'>" + esc(r[1]) + "</td></tr>").join("") + "</tbody>";
  }


  function scoreColor(v) {
    if (v == null) return "#6b7689";
    if (v >= 75) return "#2fd18b";
    if (v >= 45) return "#f2b63d";
    return "#f0525f";
  }
  function fmtUsdSmart(v) {
    if (v == null || !isFinite(v)) return "Unavailable";
    if (v !== 0 && Math.abs(v) < 0.01) return "$" + v.toPrecision(2);
    if (Math.abs(v) < 100) return fmtUsd(v, 2);
    return fmtUsd(v, 0);
  }

  function renderHealth(model) {
    const h = model.health;
    const g = document.getElementById("healthGauge");
    if (!h || h.score == null) { g.innerHTML = '<p class="muted">Unavailable</p>'; document.getElementById("healthBars").innerHTML = ""; return; }
    const col = scoreColor(h.score);
    const label = h.score >= 75 ? "Healthy" : h.score >= 45 ? "Needs attention" : "Weak";
    g.innerHTML = '<div class="gauge big-gauge">' + gauge(h.score, col).replace('width="150" height="150"', 'width="150" height="150"') + '<div class="gv"><b>' + Math.round(h.score) + '</b><span>of 100 · ' + label + "</span></div></div>";
    document.getElementById("healthBars").innerHTML = h.components.map((c) => {
      const v = c.score;
      return '<div class="hbar"><div class="hbar-top"><span>' + esc(c.label) + '</span><b style="color:' + scoreColor(v) + '">' + (v == null ? "n/a" : Math.round(v)) + '</b></div>' +
        '<div class="meter"><span style="width:' + (v == null ? 0 : Math.max(1, v)).toFixed(1) + "%;background:" + scoreColor(v) + '"></span></div>' +
        '<div class="hbar-detail muted">' + esc(c.detail) + "</div></div>";
    }).join("");
  }

  function renderLiquidity(model) {
    const L = model.liquidity;
    const rowsEl = document.getElementById("liqRows");
    const bestEl = document.getElementById("bestUse");
    if (!L) { rowsEl.innerHTML = '<p class="muted">Estimate unavailable.</p>'; bestEl.innerHTML = ""; return; }
    const b = L.bestUse;
    let best = "";
    if (b) {
      best = '<div class="best-line"><span class="eyebrow">Best use of next ' + fmtUsdSmart(b.shortfall) + '</span><b>' + esc(b.label) + "</b>" + (b.dust ? ' <span class="tag dust">dust</span>' : "") +
        '<span class="muted"> · smallest top-up that makes a round trip against DEEPSTATE/USDC.inj profitable' + (b.direction ? " (" + esc(b.direction) + ")" : "") + "</span></div>";
      if (b.dust) {
        const nd = L.rows.filter((r) => r.status === "needed" && !r.dust).sort((x, y) => x.shortfall - y.shortfall)[0];
        if (nd) best += '<div class="best-line sub"><span class="eyebrow">Best non-dust pool</span><b>' + esc(nd.label) + '</b><span class="muted"> · needs about ' + fmtUsdSmart(nd.shortfall) + " more</span></div>";
      }
    } else if (L.alreadyArbable && L.alreadyArbable.length) {
      best = '<div class="best-line"><span class="eyebrow">Best use</span><span class="muted">No pool needs more liquidity to become arb-able.</span></div>';
    }
    bestEl.innerHTML = best;
    rowsEl.innerHTML = L.rows.map((r) => {
      const dust = r.dust ? ' <span class="tag dust">dust</span>' : "";
      let status, color, pct, req, short;
      if (r.status === "reference") { status = "Reference pool"; color = "#4c8dff"; pct = 100; req = "—"; short = "—"; }
      else if (r.status === "already") { status = "Already arb-able"; color = "#2fd18b"; pct = 100; req = fmtUsdSmart(r.requiredTvl); short = "$0"; }
      else if (r.status === "needed") {
        pct = Math.max(0, Math.min(100, r.progress * 100));
        color = r.progress >= 0.5 ? "#f2b63d" : "#f0525f";
        status = pct.toFixed(pct < 1 ? 2 : 0) + "% of required";
        req = fmtUsdSmart(r.requiredTvl); short = fmtUsdSmart(r.shortfall);
      } else if (r.status === "unreachable") { status = "Not reachable by liquidity alone"; color = "#6b7689"; pct = 0; req = "Not reachable"; short = "—"; }
      else { status = "Unavailable"; color = "#6b7689"; pct = 0; req = "Unavailable"; short = "—"; }
      return '<div class="liq-row"><div class="liq-name">' + esc(r.label) + dust + '<div class="muted small">' + esc(status) + "</div></div>" +
        '<div class="liq-bar"><div class="meter tall"><span style="width:' + pct.toFixed(2) + "%;background:" + color + '"></span></div></div>' +
        '<div class="liq-num"><span class="muted">Now</span><b>' + fmtUsdSmart(r.currentTvl) + "</b></div>" +
        '<div class="liq-num"><span class="muted">Required</span><b>' + req + "</b></div>" +
        '<div class="liq-num"><span class="muted">Shortfall</span><b>' + short + "</b></div></div>";
    }).join("");
  }

  function renderHelp(model) {
    const c = root.DS_CONFIG;
    const L = model.liquidity;
    const byKey = {};
    if (L) L.rows.forEach((r) => (byKey[r.key] = r));
    document.getElementById("helpGrid").innerHTML = model.pools.map((p) => {
      const r = byKey[p.key];
      let hint = "";
      if (r && r.status === "needed") hint = "Needs about " + fmtUsdSmart(r.shortfall) + " more to make arbs profitable";
      else if (r && r.status === "already") hint = "Already arb-able against USDC.inj";
      else if (r && r.status === "unreachable") hint = "Gap stays below fees at any depth";
      else if (r && r.status === "reference") hint = "Reference pool · holds most liquidity";
      return '<div class="help-card"><div class="help-title">' + esc(p.label) + (r && r.dust ? ' <span class="tag dust">dust</span>' : "") + "</div>" +
        '<div class="muted small">' + fmtUsdSmart(p.tvlUsd) + " TVL" + (hint ? " · " + esc(hint) : "") + "</div>" +
        '<a class="btn link-btn" target="_blank" rel="noopener" href="' + c.links.astroportProvide + p.address + '/provide">Add liquidity</a></div>';
    }).join("") +
      '<div class="help-card"><div class="help-title">DeepState validator</div><div class="muted small">' + (model.validator && model.validator.tokensLuna != null ? fmtNum(model.validator.tokensLuna, 0) + " LUNA bonded" : "Staking") + " · opens Mintscan, connect a wallet there to delegate</div>" +
      '<a class="btn link-btn" target="_blank" rel="noopener" href="' + c.links.mintscanValidator + c.validator.operator + '">Delegate to DeepState</a></div>';

    const callouts = [];
    if (model.signal && model.signal.level === "green" && model.headline) {
      callouts.push("Signal is green: buy DEEPSTATE in " + model.headline.low.label + ", sell in " + model.headline.high.label + ".");
    }
    if (L && L.alreadyArbable) {
      for (const a of L.alreadyArbable) {
        callouts.push("Arb opportunity: " + a.direction + ". Best simulated size about " + fmtUsdSmart(a.sizeUsd) + ", net about " + fmtUsdSmart(a.netUsd) + " after fees and estimated gas.");
      }
    }
    document.getElementById("arbCallout").innerHTML = callouts.length ? callouts.map((t) => '<div class="callout-arb"><span class="dot green"></span>' + esc(t) + "</div>").join("") : "";
  }

  function renderVerify(model) {
    const c = root.DS_CONFIG;
    const rows = [["DEEPSTATE token (CW20)", c.token.contract, c.links.mintscanAddress + c.token.contract]]
      .concat(c.pools.map((p) => [p.label + " pool", p.address, c.links.mintscanAddress + p.address]))
      .concat([
        ["LUNA/USDC.inj reference pool", c.lunaUsdcPool, c.links.mintscanAddress + c.lunaUsdcPool],
        ["Eris hub (ampLUNA rate)", c.erisHub, c.links.mintscanAddress + c.erisHub],
        ["Astroport factory", c.astroportFactory, c.links.mintscanAddress + c.astroportFactory],
        ["DeepState validator", c.validator.operator, c.links.mintscanValidator + c.validator.operator],
      ]);
    document.getElementById("verifyTable").innerHTML = "<thead><tr><th>Item</th><th style='text-align:left'>Address</th><th></th><th></th></tr></thead><tbody>" +
      rows.map((r) => "<tr><td>" + esc(r[0]) + "</td><td class='mono' style='text-align:left'>" + esc(r[1]) + "</td>" +
        "<td><button type='button' class='btn small-btn copy-btn' data-copy='" + esc(r[1]) + "'>Copy</button></td>" +
        "<td><a class='ext' target='_blank' rel='noopener' href='" + esc(r[2]) + "'>Mintscan</a></td></tr>").join("") + "</tbody>";
    document.getElementById("verifyLinks").innerHTML =
      '<span>Source code: <a class="ext" target="_blank" rel="noopener" href="' + c.links.repo + '">GitHub repo</a></span>' +
      "<span>LCD endpoints: " + c.lcds.map((u) => '<a class="ext" target="_blank" rel="noopener" href="' + u + '/cosmos/base/tendermint/v1beta1/blocks/latest">' + u.replace("https://", "") + "</a>").join(" · ") + "</span>" +
      "<span>Prices: CoinGecko (WBTC, PAXG), Astroport LUNA/USDC.inj pool (LUNA), Eris hub (ampLUNA)</span>";
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest(".copy-btn");
    if (!b) return;
    const text = b.dataset.copy;
    const done = () => { b.textContent = "Copied"; setTimeout(() => (b.textContent = "Copy"), 1200); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => {});
    else {
      const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (err) {}
      document.body.removeChild(ta);
    }
  });

  function render(model, error) {
    lastModel = model;
    setStatus(model, error);
    if (!model) return;
    const hist = pushHistory(model);
    renderKpis(model, hist);
    renderSignal(model);
    renderPrices(model);
    renderDepth(model);
    renderSpread(model);
    renderSlippage(model);
    renderValidator(model);
    renderSupply(model);
    renderHealth(model);
    renderLiquidity(model);
    renderHelp(model);
    renderVerify(model);
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("#slipSide button");
    if (!b) return;
    slipSide = b.dataset.side;
    document.querySelectorAll("#slipSide button").forEach((x) => x.classList.toggle("active", x === b));
    if (lastModel) renderSlippage(lastModel);
  });

  root.DS_UI = { render, awst };
})(typeof globalThis !== "undefined" ? globalThis : this);
