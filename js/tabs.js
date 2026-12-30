// Tab layout: groups the existing panels into six hash-routed tabs, adds summary rows,
// and defers chart creation for hidden tabs. Read-only, no wallet.
(function (root) {
  "use strict";
  const KEY = "ds_tab_v1";
  const TABS = [
    { id: "overview", label: "Overview", icon: "◉" },
    { id: "trade", label: "Trade", icon: "⇄" },
    { id: "liquidity", label: "Liquidity", icon: "◍" },
    { id: "token", label: "Token", icon: "◎" },
    { id: "validator", label: "Validator", icon: "⛨" },
    { id: "verify", label: "Verify & Help", icon: "✓" },
  ];
  const IDS = TABS.map((t) => t.id);
  // Old section anchors -> [tab, element id]
  const OLD = {
    healthPanel: "overview", networkPanel: "overview", signalPanel: "overview",
    routesSection: "trade", routePanel: "trade", loopPanel: "trade", plannerPanel: "trade", pairsPanel: "trade", feedPanel: "trade",
    poolsSection: "liquidity", curvesPanel: "liquidity", liquidityPanel: "liquidity", rewardsPanel: "liquidity", lpPanel: "liquidity",
    historySection: "token", historyPanel: "token", relPanel: "token", trendPanel: "token", holdersPanel: "token", supplyTimelinePanel: "token",
    validatorPanel: "validator", valTrendPanel: "validator", delegatorsPanel: "validator",
    helpPanel: "verify", verifyPanel: "verify",
  };
  let active = "overview";
  let model = null;
  const panes = {};

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmtUsd = (v, d) => (v == null || !isFinite(v) ? "—" : (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d }));
  const fmtUsdS = (v) => fmtUsd(v, v != null && Math.abs(v) < 1 ? 4 : 2);
  const fmtNum = (v, d) => (v == null || !isFinite(v) ? "—" : Number(v).toLocaleString("en-US", { maximumFractionDigits: d == null ? 2 : d }));
  const fmtPct = (v, d) => (v == null || !isFinite(v) ? "—" : Number(v).toFixed(d == null ? 2 : d) + "%");
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function utc(t) { const d = new Date(t * 1000); const p = (n) => String(n).padStart(2, "0"); return d.getUTCDate() + " " + MON[d.getUTCMonth()] + " " + d.getUTCFullYear() + " " + p(d.getUTCHours()) + ":" + p(d.getUTCMinutes()) + " UTC"; }

  // ---------- Chart deferral for hidden tabs ----------
  const RealChart = root.Chart;
  const deferred = new Map(); // canvas -> { args, proxy }
  function canvasOf(item) { return item && item.canvas ? item.canvas : item; }
  function hiddenTabOf(el) {
    const pane = el && el.closest ? el.closest(".tab-pane") : null;
    return pane && pane.hidden ? pane : null;
  }
  function stubScales() {
    const axis = () => ({ min: 0, max: 1, getPixelForValue() { return 0; }, getValueForPixel() { return 0; } });
    return { x: axis(), y: axis() };
  }
  function makeProxy(canvas, args) {
    const cfg = args[1] || {};
    const proxy = {
      __deferred: true, canvas, ctx: canvas.getContext ? canvas.getContext("2d") : null,
      data: cfg.data || { datasets: [] }, options: cfg.options || {},
      scales: stubScales(),
      chartArea: { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 },
      update() {}, resize() {}, destroy() { if (deferred.get(canvas) && deferred.get(canvas).proxy === proxy) deferred.delete(canvas); },
      getDatasetMeta() { return { data: [] }; },
      resetZoom() {},
    };
    if (cfg.candleIntervalSec) proxy.candleIntervalSec = cfg.candleIntervalSec;
    if (cfg.mini) proxy.mini = cfg.mini;
    return proxy;
  }
  if (RealChart) {
    const Wrapped = function (item, config) {
      const c = canvasOf(item);
      if (c && hiddenTabOf(c)) {
        const prev = deferred.get(c);
        if (prev) deferred.delete(c);
        const proxy = makeProxy(c, [item, config]);
        deferred.set(c, { args: [item, config], proxy });
        return proxy;
      }
      return new RealChart(item, config);
    };
    Object.setPrototypeOf(Wrapped, RealChart);
    Wrapped.prototype = RealChart.prototype;
    for (const k of Object.getOwnPropertyNames(RealChart)) {
      if (["length", "name", "prototype", "arguments", "caller"].includes(k)) continue;
      try { Object.defineProperty(Wrapped, k, Object.getOwnPropertyDescriptor(RealChart, k)); } catch (e) {}
    }
    Wrapped.getChart = function (key) {
      const c = typeof key === "string" ? $(key) : canvasOf(key);
      if (c && deferred.has(c)) return deferred.get(c).proxy;
      return RealChart.getChart(key);
    };
    root.Chart = Wrapped;
  }
  if (RealChart && RealChart.prototype && RealChart.prototype.update) {
    const realUpdate = RealChart.prototype.update;
    RealChart.prototype.update = function (...a) {
      if (this.canvas && hiddenTabOf(this.canvas)) { this.$dsDirty = true; return; }
      this.$dsDirty = false;
      return realUpdate.apply(this, a);
    };
  }
  function flushDeferred(pane) {
    for (const [canvas, d] of [...deferred.entries()]) {
      if (!pane.contains(canvas)) continue;
      deferred.delete(canvas);
      try {
        const real = new RealChart(d.args[0], d.args[1]);
        // Keep references held by modules working: modules store the proxy, so forward through it.
        const p = d.proxy;
        p.__real = real;
        for (const k of ["update", "resize", "destroy", "getDatasetMeta", "resetZoom"]) p[k] = (...a) => real[k](...a);
        for (const k of ["data", "options", "scales", "ctx"]) Object.defineProperty(p, k, { get: () => real[k], set: (v) => { real[k] = v; }, configurable: true });
      } catch (e) { console.warn("chart init", e); }
    }
  }
  function realUpdateSafe(ch) { ch.update("none"); }
  function resizePane(pane) {
    if (!root.Chart) return;
    pane.querySelectorAll("canvas").forEach((cv) => {
      const ch = RealChart.getChart(cv);
      if (ch) { try { ch.resize(); ch.$dsDirty = false; realUpdateSafe(ch); } catch (e) {} }
    });
    root.dispatchEvent(new Event("resize"));
  }

  // ---------- Layout ----------
  function pane(id) { return panes[id]; }
  function move(el, tab) { if (el) pane(tab).appendChild(el); }
  function splitGrid(section, firstTab, secondTab) {
    if (!section) return;
    const kids = [...section.children];
    if (kids[0]) move(kids[0], firstTab);
    if (kids[1]) move(kids[1], secondTab);
    section.remove();
  }
  function summaryRow(tab, n) {
    const row = document.createElement("section");
    row.className = "tab-summary";
    row.id = "sum_" + tab;
    row.setAttribute("aria-label", "Summary");
    return row;
  }

  function build() {
    const main = document.querySelector("main");
    const nav = $("secnav");
    // Tab bar replaces the section nav.
    const bar = document.createElement("nav");
    bar.className = "tabbar";
    bar.id = "tabbar";
    bar.setAttribute("aria-label", "Tabs");
    bar.innerHTML = '<div class="tabbar-inner" role="tablist">' + TABS.map((t) => '<a role="tab" href="#' + t.id + '" data-tab="' + t.id + '"><span class="ni" aria-hidden="true">' + t.icon + '</span>' + t.label + "</a>").join("") + "</div>";
    if (nav) nav.replaceWith(bar); else document.querySelector(".sticky-top").appendChild(bar);

    for (const t of TABS) {
      const p = document.createElement("div");
      p.className = "tab-pane";
      p.id = "tab-" + t.id;
      p.dataset.tab = t.id;
      p.setAttribute("role", "tabpanel");
      p.hidden = true;
      panes[t.id] = p;
    }
    const footer = main.querySelector("footer");
    const health = $("healthPanel"), kpis = $("kpis"), signal = $("signalPanel");
    const routes = $("routesSection"), pools = $("poolsSection"), lp = $("lpPanel"), rewards = $("rewardsPanel");
    const history = $("historySection"), pairs = $("pairsPanel"), rel = $("relPanel"), trend = $("trendPanel");
    const planner = $("plannerPanel"), liq = $("liquidityPanel"), help = $("helpPanel");
    const matrix = $("heatGrid") && $("heatGrid").closest("section");
    const slip = $("slipGrid") && $("slipGrid").closest("section");
    const curves = $("curvesPanel");
    const feed = $("feedPanel"), supplyTl = $("supplyTimelinePanel");
    const validator = $("validatorPanel"), supply = $("supplyBody") && $("supplyBody").closest(".panel");
    const valTrend = $("valTrendPanel"), holders = $("holdersPanel"), verify = $("verifyPanel");

    // Overview
    move(health, "overview"); move(kpis, "overview"); move(signal, "overview");
    const strip = document.createElement("section");
    strip.className = "headline-strip";
    strip.id = "headlineStrip";
    strip.setAttribute("aria-label", "Highlights from each tab");
    move(strip, "overview");
    // Trade
    move(summaryRow("trade"), "trade");
    move(routes, "trade"); move(planner, "trade"); move(matrix, "trade"); move(slip, "trade"); move(pairs, "trade");
    // Liquidity
    move(summaryRow("liquidity"), "liquidity");
    move(pools, "liquidity"); move(curves, "liquidity"); move(liq, "liquidity"); move(rewards, "liquidity"); move(lp, "liquidity");
    // Token
    move(summaryRow("token"), "token");
    // History grid holds network + price history
    if (history) {
      const net = $("networkPanel"), hp = $("historyPanel");
      move(hp, "token");
      move(net, "overview");
      history.remove();
    }
    move(rel, "token");
    // Validator grid holds validator + supply meter
    if (validator) {
      const grid = validator.parentElement;
      move(supply, "token");
      move(validator, "validator");
      if (grid && grid !== main && !grid.children.length) grid.remove();
    }
    if (feed) {
      const grid = feed.parentElement;
      move(feed, "trade");
      move(supplyTl, "token");
      if (grid && grid !== main && !grid.children.length) grid.remove();
    }
    move(holders, "token"); move(trend, "token");
    // Validator
    move($("delegatorsPanel"), "validator");
    panes.validator.insertBefore(summaryRow("validator"), panes.validator.firstChild);
    const delSummary = document.createElement("section");
    delSummary.id = "delegatorSummary";
    delSummary.setAttribute("aria-label", "Delegator summary");
    panes.validator.insertBefore(delSummary, panes.validator.children[1] || null);
    move(valTrend, "validator");
    // Verify & Help
    move(summaryRow("verify"), "verify");
    move(help, "verify"); move(verify, "verify");
    // Method explainers: collect explanatory notes into a methods panel on Verify & Help.
    const methods = document.createElement("section");
    methods.className = "panel";
    methods.id = "methodsPanel";
    methods.innerHTML = '<div class="panel-head"><h2>Method notes</h2><span class="muted">How the figures are calculated</span></div><div id="methodsBody" class="methods-body"></div>';
    move(methods, "verify");
    const mb = methods.querySelector("#methodsBody");
    const collectMethods = () => document.querySelectorAll("details.method").forEach((d) => { if (d.parentElement !== mb) mb.appendChild(d); });
    collectMethods();
    setTimeout(collectMethods, 0);
    setTimeout(collectMethods, 1500);
    const notes = [
      [signal && signal.querySelector("#signalNote"), "Opportunity signal"],
      [routes && routes.querySelector(".route-foot"), "Swap route finder"],
      [planner && planner.querySelector("#plannerBody"), null],
      [liq && liq.querySelector("p.muted.small"), "Liquidity needed to close the spread"],
      [slip && slip.querySelector("p.muted.small"), "Slippage by trade size"],
      [curves && curves.querySelector("p.muted.small"), "Liquidity depth curves"],
      [feed && feed.querySelector("p.muted.small"), "Live activity"],
    ];
    for (const [el, title] of notes) {
      if (!el || !title) continue;
      const d = document.createElement("details");
      d.className = "method";
      d.innerHTML = "<summary>ⓘ " + esc(title) + "</summary>";
      d.appendChild(el);
      mb.appendChild(d);
    }
    // Planner note is the last paragraph inside plannerBody and is re-rendered; leave it.

    for (const t of TABS) main.insertBefore(panes[t.id], footer);

    // Panel header icons + info expanders for subtitles.
    const ICONS = {
      "Token health": "◉", "Swap route finder": "⇄", "Profit loops": "↻", "Spread fix planner": "⚖", "Spread matrix": "▦",
      "Slippage by trade size": "↘", "Pair candlesticks": "◫", "Live activity": "≡", "DEEPSTATE price by pool": "$", "Pool depth": "▤",
      "Liquidity depth curves": "∿", "Liquidity needed to close the spread": "＋", "Pool rewards and real APR": "★", "LP earnings calculator": "≈",
      "Price history": "⌁", "Relative price": "⇆", Supply: "◔", "Supply and burns": "◔", "Holder distribution": "☷", "Health and spread trend": "∿",
      "DeepState validator": "⛨", "Validator trends": "☼", "Delegated wallets": "☷", "How you can help": "?", "Verify it yourself": "✓", "Method notes": "ⓘ", "Pool network": "⬡",
    };
    document.querySelectorAll(".panel-head h2").forEach((h) => {
      const t = h.textContent.trim();
      if (ICONS[t] && !h.querySelector(".ph-icon")) h.insertAdjacentHTML("afterbegin", '<span class="ph-icon" aria-hidden="true">' + ICONS[t] + "</span>");
      const head = h.parentElement;
      const sub = head.querySelector(":scope > span.muted");
      if (sub && sub.textContent.trim().length > 24 && !head.querySelector(".info-btn")) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "info-btn";
        b.title = sub.textContent.trim();
        b.setAttribute("aria-label", "About this panel");
        b.setAttribute("aria-expanded", "false");
        b.textContent = "ⓘ";
        b.addEventListener("click", () => { const open = sub.classList.toggle("show"); b.setAttribute("aria-expanded", String(open)); });
        h.insertAdjacentElement("afterend", b);
        sub.classList.add("ph-sub");
      }
    });
    const cta = $("findRouteBtn");
    if (cta) cta.setAttribute("href", "#trade");
  }

  // ---------- Routing ----------
  function tabFromHash() {
    const h = decodeURIComponent((location.hash || "").slice(1));
    if (!h) return null;
    if (IDS.includes(h)) return { tab: h };
    if (OLD[h]) return { tab: OLD[h], scroll: h };
    const el = $(h);
    if (el) { const p = el.closest(".tab-pane"); if (p) return { tab: p.dataset.tab, scroll: h }; }
    return null;
  }
  function show(tab, scrollId, push) {
    if (!IDS.includes(tab)) tab = "overview";
    const changed = tab !== active || panes[tab].hidden;
    active = tab;
    for (const t of TABS) panes[t.id].hidden = t.id !== tab;
    document.querySelectorAll("#tabbar a").forEach((a) => {
      const on = a.dataset.tab === tab;
      a.classList.toggle("active", on);
      a.setAttribute("aria-selected", String(on));
    });
    try { localStorage.setItem(KEY, tab); } catch (e) {}
    const p = panes[tab];
    flushDeferred(p);
    // History may have been built while this tab was hidden (stub scales), so redraw it now that the charts are real.
    if (tab === "token" && root.DS_VISUALS && root.DS_VISUALS.onModel) {
      const m = model || (root.DS_ROUTES && root.DS_ROUTES.getModel && root.DS_ROUTES.getModel());
      if (m) { model = model || m; try { root.DS_VISUALS.onModel(m); } catch (e) { console.warn("tabs", e); } }
    }
    requestAnimationFrame(() => {
      resizePane(p);
      collapseAll();
      if (scrollId && $(scrollId)) $(scrollId).scrollIntoView({ block: "start" });
      else if (changed) window.scrollTo({ top: 0 });
    });
    const a = document.querySelector('#tabbar a[data-tab="' + tab + '"]');
    if (a && a.parentElement.scrollWidth > a.parentElement.clientWidth) a.scrollIntoView({ inline: "center", block: "nearest" });
    document.dispatchEvent(new CustomEvent("ds-tab", { detail: { tab } }));
  }
  function route() {
    const r = tabFromHash();
    if (r) { show(r.tab, r.scroll); return; }
    let saved = null;
    try { saved = localStorage.getItem(KEY); } catch (e) {}
    show(IDS.includes(saved) ? saved : "overview");
  }

  // ---------- Collapsible long lists ----------
  const LIMITS = [
    ["#feedList", ".feed-row, .feed-item, :scope > *", 8],
    ["#loopResults", ".loop-row", 5],
    ["#routeResults", ".route-row", 4],
    [".holders-table tbody", "tr", 10],
    ["#burnList", ".burn-row", 6],
    ["#liqRows", ":scope > *", 5],
  ];
  const expanded = new Set();
  function collapseAll() {
    for (const [sel, itemSel, n] of LIMITS) {
      const box = document.querySelector(sel);
      if (!box) continue;
      const items = [...box.querySelectorAll(itemSel)].filter((e) => !e.classList.contains("show-more-row"));
      let btn = box.parentElement.querySelector(':scope > .show-more[data-for="' + CSS.escape(sel) + '"]');
      if (items.length <= n) { if (btn) btn.remove(); items.forEach((e) => e.classList.remove("collapsed-hidden")); continue; }
      const open = expanded.has(sel);
      items.forEach((e, i) => e.classList.toggle("collapsed-hidden", !open && i >= n));
      if (!btn) {
        btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn small-btn show-more";
        btn.dataset.for = sel;
        btn.addEventListener("click", () => { if (expanded.has(sel)) expanded.delete(sel); else expanded.add(sel); collapseAll(); });
        box.insertAdjacentElement("afterend", btn);
      }
      btn.textContent = open ? "Show less" : "Show " + (items.length - n) + " more";
    }
  }

  // ---------- Summaries ----------
  function card(label, value, sub, href, cls) {
    const tag = href ? "a" : "div";
    return "<" + tag + ' class="sum-card' + (href ? " link" : "") + (cls ? " " + cls : "") + '"' + (href ? ' href="' + href + '"' : "") + '><span class="muted">' + label + "</span><b>" + value + '</b><span class="muted small">' + (sub || "") + "</span>" + (href ? '<span class="go" aria-hidden="true">→</span>' : "") + "</" + tag + ">";
  }
  function bestLoop() {
    const R = root.DS_ROUTES;
    try {
      const m = R && R.getModel && R.getModel(), ex = R && R.getExtra && R.getExtra();
      if (!m || !ex) return null;
      const { loops } = R.scanLoops(m, ex);
      return loops && loops.length ? loops[0] : null;
    } catch (e) { return null; }
  }
  const NAMES = { DS: "DEEPSTATE", USDC: "USDC.inj", LUNA: "LUNA", ampLUNA: "ampLUNA", WBTC: "WBTC", PAXG: "PAXG" };
  const loopName = (l) => l.steps.map((s) => NAMES[s.from] || s.from).concat([NAMES[l.start] || l.start]).join(" → ");

  function renderSummaries() {
    const m = model;
    if (!m) return;
    const loop = bestLoop();
    const aprs = root.DS_REWARDS && root.DS_REWARDS.aprs ? root.DS_REWARDS.aprs() : [];
    const bestApr = aprs.filter((a) => a.total != null).sort((a, b) => b.total - a.total)[0];
    const hd = root.DS_HOLDERS && root.DS_HOLDERS.getData && root.DS_HOLDERS.getData();
    const v = m.validator || {};
    const H = root.DS_VISUALS && root.DS_VISUALS.getHistory && root.DS_VISUALS.getHistory();
    const burns = H && H.records ? H.records.filter((r) => r.kind === "burn").sort((a, b) => b.t - a.t) : [];
    const sig = m.signal || {};
    const pools = m.pools || [];
    const deepest = pools.slice().sort((a, b) => (b.tvlUsd || 0) - (a.tvlUsd || 0))[0];

    const strip = $("headlineStrip");
    if (strip) {
      strip.innerHTML =
        card("Best loop", loop ? fmtUsdS(loop.best.net) : "—", loop ? esc(loopName(loop)) : "net after fees and gas", "#trade", loop && loop.best.net > 0 ? "good" : "") +
        card("Best pool APR", bestApr ? fmtPct(bestApr.total) : "—", bestApr ? esc(bestApr.label) + " · fees + rewards" : "", "#liquidity") +
        card("Holders", hd ? fmtNum(hd.holderCount, 0) : "—", hd ? "top holder " + fmtPct(hd.top && hd.top[0] ? hd.top[0].pct : null, 1) : "", "#token") +
        card("Validator", v.aprNetEst != null ? fmtPct(v.aprNetEst * 100, 1) : "—", "est. APR · uptime " + fmtPct(v.uptimePct), "#validator") +
        card("Last burn", burns.length ? "−" + fmtNum(burns[0].amount, 0) : "—", burns.length ? utc(burns[0].t) : "no burns recorded", "#token");
    }
    const set = (tab, html) => { const el = $("sum_" + tab); if (el) el.innerHTML = html; };

    const finder = root.DS_ROUTES && root.DS_ROUTES.getLastFinder && root.DS_ROUTES.getLastFinder();
    const bestRoute = finder && finder.routes && finder.routes.length ? (finder.routes.find((r) => !r.delayed) || finder.routes[0]) : null;
    const plan = root.DS_PLANNER && root.DS_PLANNER.getLast && root.DS_PLANNER.getLast();
    const planGood = plan ? plan.rows.filter((r) => r.profitable).length : null;
    set("trade",
      card("Signal", esc(sig.label || "—"), "headline spread " + fmtPct(m.headline && m.headline.pct), null, "sig-" + (sig.level || "neutral")) +
      card("Best route", bestRoute ? fmtUsdS(bestRoute.outUsd) : "—", bestRoute ? esc((NAMES[bestRoute.from] || "") + " → " + (NAMES[bestRoute.to] || "")) + " output for " + fmtUsd(finder.inUsd) : "") +
      card("Best loop", loop ? fmtUsdS(loop.best.net) : "—", loop ? "best size " + fmtUsdS(loop.best.inUsd) : "", null, loop && loop.best.net > 0 ? "good" : "") +
      card("Profitable fixes", planGood == null ? "—" : String(planGood), "pools whose closing trade pays an arbitrageur"));

    const totalTvl = m.totalTvl;
    set("liquidity",
      card("Total liquidity", fmtUsd(totalTvl, 0), pools.length + " pools") +
      card("Deepest pool", deepest ? esc(deepest.label) : "—", deepest ? fmtUsd(deepest.tvlUsd, 0) : "") +
      card("Best pool APR", bestApr ? fmtPct(bestApr.total) : "—", bestApr ? esc(bestApr.label) : "") +
      card("Headline spread", fmtPct(m.headline && m.headline.pct), "traded prices"));

    set("token",
      card("Price", m.refPrice != null ? "$" + Number(m.refPrice).toPrecision(4) : "—", "TVL-weighted") +
      card("Supply", fmtNum(m.supply, 0), burns.length ? burns.length + " burns recorded" : "") +
      card("Holders", hd ? fmtNum(hd.holderCount, 0) : "—", hd ? "top 10 hold " + fmtPct(hd.top10Pct, 1) : "") +
      card("Health", m.health && m.health.score != null ? String(Math.round(m.health.score)) : "—", "0–100"));

    set("validator",
      card("Bonded", v.tokensLuna != null ? fmtNum(v.tokensLuna, 0) + " LUNA" : "—", v.sharePct != null ? fmtPct(v.sharePct, 3) + " of bonded LUNA" : "") +
      card("Rank", v.rank != null ? "#" + v.rank : "—", v.bondedCount ? "of " + v.bondedCount + " bonded" : "") +
      card("Delegators", v.delegators != null ? fmtNum(v.delegators, 0) : "—", "") +
      card("Uptime", fmtPct(v.uptimePct), "est. APR " + (v.aprNetEst != null ? fmtPct(v.aprNetEst * 100, 1) : "—")));

    set("verify",
      card("Network", "Terra 2.0", "phoenix-1") +
      card("Pools", String(pools.length), "Astroport concentrated liquidity") +
      card("Data", m.source === "live" ? "Live" : "Snapshot", m.source === "live" ? "refreshes every 30 s" : "live query failed") +
      card("Wallet", "None", "read-only, no address input"));
  }

  function start() {
    build();
    const bar = $("tabbar");
    bar.addEventListener("click", (ev) => {
      const a = ev.target.closest("a[data-tab]");
      if (!a) return;
      ev.preventDefault();
      const tab = a.dataset.tab;
      if (location.hash !== "#" + tab) history.pushState(null, "", "#" + tab);
      show(tab);
    });
    window.addEventListener("hashchange", route);
    window.addEventListener("popstate", route);
    // Links to other tabs (headline strip, route button) use normal hashes; hashchange handles them.
    route();
    if (root.DS_UI && root.DS_UI.render) {
      const orig = root.DS_UI.render;
      root.DS_UI.render = function (m, err) { orig(m, err); if (m) { model = m; setTimeout(() => { try { renderSummaries(); collapseAll(); } catch (e) { console.warn("tabs", e); } }, 60); } };
    }
    ["ds-routes", "ds-rewards", "ds-sized"].forEach((ev) => document.addEventListener(ev, () => setTimeout(() => { try { renderSummaries(); collapseAll(); } catch (e) {} }, 80)));
    setInterval(() => { try { renderSummaries(); collapseAll(); } catch (e) {} }, 15000);
    const late = () => { if (!model && root.DS_ROUTES && root.DS_ROUTES.getModel) { model = root.DS_ROUTES.getModel(); } try { renderSummaries(); collapseAll(); } catch (e) {} };
    setTimeout(late, 2000); setTimeout(late, 6000);
  }
  // Runs immediately: defer scripts execute after parsing, before other modules' DOMContentLoaded handlers.
  start();
  root.DS_TABS = { show, getActive: () => active, deferredCount: () => deferred.size };
})(typeof globalThis !== "undefined" ? globalThis : this);
