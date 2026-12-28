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
    renderAddresses();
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
