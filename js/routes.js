// Swap Route Finder and Profit Loops.
// Routing across the six assets DEEPSTATE, USDC.inj, LUNA, ampLUNA, WBTC and PAXG.
// Reads pool state through the LCD layer and prices swaps with the verified PCL math in js/math.js.
// Read-only: no wallet, no signing, no transactions.
(function (root) {
  const C = () => root.DS_CONFIG;
  const LCD = () => root.DS_LCD;
  const M = () => root.DS_MATH;

  const ASSETS = ["DS", "USDC", "LUNA", "ampLUNA", "WBTC", "PAXG"];
  const NAMES = { DS: "DEEPSTATE", USDC: "USDC.inj", LUNA: "LUNA", ampLUNA: "ampLUNA", WBTC: "WBTC", PAXG: "PAXG" };
  const COLORS = { DS: "#e6e9ee", USDC: "#4c8dff", LUNA: "#e5484d", ampLUNA: "#38d1d6", WBTC: "#f2b63d", PAXG: "#b48cff" };

  // Non-DEEPSTATE Astroport pools among the five quote assets, found with the factory
  // pairs_by_assets query and confirmed by listing all 870 factory pairs (2026-12-28).
  // No USDC.inj/PAXG, ampLUNA/WBTC or ampLUNA/PAXG pool exists.
  const EXTRA_POOLS = [
    { a: "LUNA", b: "USDC", address: "terra1heml6j6ewfmjj845vmhm27a4xt9hfgs67uv8qfsjkyza0auelyksmm6cxv", type: "pcl" },
    { a: "ampLUNA", b: "USDC", address: "terra1dqlk6vtuuqdyq2ua8v7yg86dha9kvwsdan73f5y6hnsnmwhmn4hs2wf6nt", type: "pcl" },
    { a: "WBTC", b: "USDC", address: "terra18kh9wmswjdspz2wrgax9f4m3j5695nk25c7lack3f42d275gkwzsf45tk4", type: "pcl" },
    { a: "LUNA", b: "WBTC", address: "terra1mea829xtsnxwv4l9lhzs0tzpnyamjpz5y45a9tpp06jgdhjd48yqc4ales", type: "pcl" },
    { a: "LUNA", b: "PAXG", address: "terra1xgdyzzhs2v2ne3us2kyj5ry47fwc7uk44k035dyyygq42xechwwqlddmcr", type: "pcl" },
    { a: "WBTC", b: "PAXG", address: "terra1g55qjcptzqgdyqfgzu5mj8x82955rvlxy4c37z5t6ldgz7cz033q0xr2lx", type: "pcl" },
  ];
  const LSD_POOL = { a: "LUNA", b: "ampLUNA", address: "terra1mcvywk975jkzz8uthxwuwel437sm29r3yktrfruv9nyecyce9e6q7nuav7", type: "lsd" };
  const ROUTER = "terra1txm8xcy8mete9e5zh5ktqr4jm4cq4ja8djttg3zkqll64x4ksq7qknaesf"; // Astroport Router 2.0

  // Fallback state for the extra pools, captured 2026-12-28, used only if live reads fail.
  const EXTRA_SNAPSHOT = {"pools":[{"a":"LUNA","b":"USDC","address":"terra1heml6j6ewfmjj845vmhm27a4xt9hfgs67uv8qfsjkyza0auelyksmm6cxv","type":"pcl","assets":[{"key":"LUNA","amount":"1710170654532"},{"key":"USDC","amount":"45147659364"}],"params":{"priceScale":36.63176898930375,"midFee":0.0026,"outFee":0.0045,"amp":10,"gamma":0.000145,"feeGamma":0.00023}},{"a":"ampLUNA","b":"USDC","address":"terra1dqlk6vtuuqdyq2ua8v7yg86dha9kvwsdan73f5y6hnsnmwhmn4hs2wf6nt","type":"pcl","assets":[{"key":"ampLUNA","amount":"7304936549106"},{"key":"USDC","amount":"488199891176"}],"params":{"priceScale":13.834001400710436,"midFee":0.0026,"outFee":0.0045,"amp":10,"gamma":0.000145,"feeGamma":0.00023}},{"a":"WBTC","b":"USDC","address":"terra18kh9wmswjdspz2wrgax9f4m3j5695nk25c7lack3f42d275gkwzsf45tk4","type":"pcl","assets":[{"key":"USDC","amount":"127002337648"},{"key":"WBTC","amount":"266740983"}],"params":{"priceScale":48686.05788192757,"midFee":0.0026,"outFee":0.0045,"amp":10,"gamma":0.000145,"feeGamma":0.00023}},{"a":"LUNA","b":"WBTC","address":"terra1mea829xtsnxwv4l9lhzs0tzpnyamjpz5y45a9tpp06jgdhjd48yqc4ales","type":"pcl","assets":[{"key":"LUNA","amount":"161767603972"},{"key":"WBTC","amount":"9057630"}],"params":{"priceScale":1803213.6161245315,"midFee":0.0026,"outFee":0.0045,"amp":10,"gamma":0.000145,"feeGamma":0.00023}},{"a":"LUNA","b":"PAXG","address":"terra1xgdyzzhs2v2ne3us2kyj5ry47fwc7uk44k035dyyygq42xechwwqlddmcr","type":"pcl","assets":[{"key":"LUNA","amount":"43914884059"},{"key":"PAXG","amount":"312229937268604573"}],"params":{"priceScale":131868.78712511275,"midFee":0.0026,"outFee":0.0045,"amp":10,"gamma":0.000145,"feeGamma":0.00023}},{"a":"WBTC","b":"PAXG","address":"terra1g55qjcptzqgdyqfgzu5mj8x82955rvlxy4c37z5t6ldgz7cz033q0xr2lx","type":"pcl","assets":[{"key":"PAXG","amount":"9684138028412388106"},{"key":"WBTC","amount":"72275911"}],"params":{"priceScale":12.986757159227619,"midFee":0.0026,"outFee":0.0045,"amp":10,"gamma":0.000145,"feeGamma":0.00023}}],"lsd":{"address":"terra1mcvywk975jkzz8uthxwuwel437sm29r3yktrfruv9nyecyce9e6q7nuav7","assets":[{"key":"LUNA","amount":"82037556"},{"key":"ampLUNA","amount":"131221822"}],"swappable":false},"hub":{"exchange_rate":"2.554347470884874951","unbond_period":1815000}};

  const decimals = (k) => (k === "DS" ? C().token.decimals : C().assets[k].decimals);
  const assetId = (k) => (k === "DS" ? C().token.contract : C().assets[k].id);
  function keyOfInfo(info) {
    const id = info.token ? info.token.contract_addr : info.native_token.denom;
    if (id === C().token.contract) return "DS";
    for (const [k, a] of Object.entries(C().assets)) if (a.id === id) return k;
    return null;
  }

  // ---------- State ----------
  let extra = null; // { pools: [...with state], lsd: {...}, hub: {...}, source }
  let model = null;
  let extraBusy = false;

  async function readExtraLive() {
    const pools = await Promise.all(EXTRA_POOLS.map(async (p) => {
      const [pool, cfg] = await Promise.all([LCD().smart(p.address, { pool: {} }), LCD().smart(p.address, { config: {} })]);
      return { ...p, assets: pool.assets.map((x) => ({ key: keyOfInfo(x.info), amount: x.amount })), params: M().decodePclParams(cfg, LCD().fromBase64) };
    }));
    let swappable = false;
    try {
      await LCD().smart(LSD_POOL.address, { simulation: { offer_asset: { info: { native_token: { denom: "uluna" } }, amount: "1000000" } } });
      swappable = true;
    } catch (e) { swappable = false; }
    const lp = await LCD().smart(LSD_POOL.address, { pool: {} });
    const [st, cfg] = await Promise.all([LCD().smart(C().erisHub, { state: {} }), LCD().smart(C().erisHub, { config: {} })]);
    return {
      pools,
      lsd: { address: LSD_POOL.address, assets: lp.assets.map((x) => ({ key: keyOfInfo(x.info), amount: x.amount })), swappable },
      hub: { exchange_rate: st.exchange_rate, unbond_period: cfg.unbond_period },
      source: "live",
      at: new Date().toISOString(),
    };
  }

  async function refreshExtra() {
    if (extraBusy) return;
    extraBusy = true;
    try {
      extra = await readExtraLive();
      try { localStorage.setItem("ds_extra_pools", JSON.stringify(extra)); } catch (e) {}
    } catch (e) {
      if (!extra || extra.source === "snapshot") {
        let cached = null;
        try { cached = JSON.parse(localStorage.getItem("ds_extra_pools") || "null"); } catch (x) {}
        extra = cached ? { ...cached, source: "cached" } : { ...EXTRA_SNAPSHOT, source: "snapshot" };
      }
    } finally {
      extraBusy = false;
    }
    renderAll();
  }

  // ---------- Graph ----------
  function usdPrices(m) {
    const luna = m.lunaUsd;
    const ext = (m.external && m.external.values) || {};
    return {
      DS: m.refPrice,
      USDC: 1,
      LUNA: luna,
      ampLUNA: luna != null && m.ampRate != null ? luna * m.ampRate : null,
      WBTC: ext["wrapped-bitcoin"] != null ? ext["wrapped-bitcoin"] : null,
      PAXG: ext["pax-gold"] != null ? ext["pax-gold"] : null,
    };
  }

  function buildGraph(m, ex) {
    const edges = [];
    for (const p of m.pools || []) {
      if (!p.pclParams || p.deepstate == null || p.quoteAmount == null) continue;
      // DEEPSTATE pools list DEEPSTATE first.
      edges.push({ kind: "pcl", id: p.address, label: "DEEPSTATE/" + NAMES[p.quote], keys: ["DS", p.quote], xs: [p.deepstate, p.quoteAmount], params: p.pclParams, ds: true });
    }
    for (const p of (ex && ex.pools) || []) {
      const keys = p.assets.map((a) => a.key);
      const xs = p.assets.map((a) => Number(a.amount) / Math.pow(10, decimals(a.key)));
      edges.push({ kind: "pcl", id: p.address, label: NAMES[keys[0]] + "/" + NAMES[keys[1]], keys, xs, params: p.params, ds: false });
    }
    const rate = ex && ex.hub ? Number(ex.hub.exchange_rate) : m.ampRate;
    if (rate) {
      edges.push({ kind: "stake", id: "eris-stake", label: "Eris stake", from: "LUNA", to: "ampLUNA", rate, delayed: false });
      const days = ex && ex.hub && ex.hub.unbond_period ? ex.hub.unbond_period / 86400 : 21;
      edges.push({ kind: "unbond", id: "eris-unbond", label: "Eris unbond", from: "ampLUNA", to: "LUNA", rate, delayed: true, days });
    }
    return edges;
  }

  // Output of one edge for amountIn (human units) of asset `from`. Returns null if not executable.
  function edgeOut(e, from, amt) {
    if (!(amt > 0)) return 0;
    if (e.kind === "pcl") {
      const i = e.keys.indexOf(from);
      if (i < 0) return null;
      if (amt < M().MIN_TRADE) return null;
      let out;
      try { out = M().pclSwap({ xs: e.xs, p: e.params }, i, amt); } catch (x) { return null; }
      if (!isFinite(out) || out < M().MIN_TRADE) return null;
      return out;
    }
    if (e.kind === "stake" && from === "LUNA") return amt / e.rate;
    if (e.kind === "unbond" && from === "ampLUNA") return amt * e.rate;
    return null;
  }
  const edgeOther = (e, from) => (e.kind === "pcl" ? e.keys[1 - e.keys.indexOf(from)] : e.to);

  function adjacency(edges) {
    const adj = {};
    ASSETS.forEach((a) => (adj[a] = []));
    for (const e of edges) {
      if (e.kind === "pcl") {
        adj[e.keys[0]].push({ e, to: e.keys[1] });
        adj[e.keys[1]].push({ e, to: e.keys[0] });
      } else adj[e.from].push({ e, to: e.to });
    }
    return adj;
  }

  // Simple paths from -> to with at most maxHops edges (assets not revisited).
  function findPaths(edges, from, to, maxHops) {
    const adj = adjacency(edges);
    const out = [];
    const walk = (node, visited, steps) => {
      if (steps.length >= maxHops) return;
      for (const { e, to: nxt } of adj[node]) {
        if (visited.has(nxt) && nxt !== to) continue;
        if (nxt === to) { out.push(steps.concat([{ e, from: node, to: nxt }])); continue; }
        if (visited.has(nxt)) continue;
        visited.add(nxt);
        walk(nxt, visited, steps.concat([{ e, from: node, to: nxt }]));
        visited.delete(nxt);
      }
    };
    walk(from, new Set([from]), []);
    return out;
  }

  function runPath(steps, amt) {
    let a = amt;
    for (const s of steps) {
      a = edgeOut(s.e, s.from, a);
      if (a == null) return null;
    }
    return a;
  }

  function priceRoute(steps, amtIn, usd, gasUsd) {
    const out = runPath(steps, amtIn);
    if (out == null) return null;
    const from = steps[0].from, to = steps[steps.length - 1].to;
    const tiny = amtIn * 1e-6;
    const tinyOut = runPath(steps, tiny);
    const spot = tinyOut != null && tinyOut > 0 ? tinyOut / tiny : null;
    const eff = out / amtIn;
    const impact = spot ? Math.max(0, (1 - eff / spot) * 100) : null;
    const outUsd = usd[to] != null ? out * usd[to] : null;
    const inUsd = usd[from] != null ? amtIn * usd[from] : null;
    const hops = steps.length;
    const gas = hops * gasUsd;
    const delayed = steps.some((s) => s.e.delayed);
    return { steps, from, to, amtIn, out, outUsd, inUsd, eff, spot, impact, hops, gasUsd: gas, netUsd: outUsd != null ? outUsd - gas : null, delayed,
      viaDs: steps.some((s) => s.from === "DS" || s.to === "DS"), direct: hops === 1 && steps[0].e.kind === "pcl" && !steps[0].e.ds };
  }

  function rankRoutes(m, ex, from, to, amtIn) {
    const edges = buildGraph(m, ex);
    const usd = usdPrices(m);
    const gasUsd = C().signals.gasLunaPerSwap * (m.lunaUsd || 0);
    const paths = findPaths(edges, from, to, 3);
    const routes = paths.map((p) => priceRoute(p, amtIn, usd, gasUsd)).filter(Boolean);
    // Instant routes first, then by net output after gas.
    routes.sort((a, b) => (a.delayed - b.delayed) || ((b.netUsd ?? b.out) - (a.netUsd ?? a.out)));
    const direct = routes.find((r) => r.direct) || null;
    return { routes, direct, usd, gasUsd };
  }

  // ---------- Loops ----------
  function findCycles(edges, start, maxHops) {
    const adj = adjacency(edges);
    const out = [];
    const walk = (node, visited, steps) => {
      if (steps.length >= maxHops) return;
      for (const { e, to: nxt } of adj[node]) {
        if (nxt === start) { if (steps.length + 1 >= 3) out.push(steps.concat([{ e, from: node, to: nxt }])); continue; }
        if (visited.has(nxt)) continue;
        visited.add(nxt);
        walk(nxt, visited, steps.concat([{ e, from: node, to: nxt }]));
        visited.delete(nxt);
      }
    };
    walk(start, new Set([start]), []);
    return out;
  }

  function scanLoops(m, ex) {
    const edges = buildGraph(m, ex);
    const usd = usdPrices(m);
    const gasUsd = C().signals.gasLunaPerSwap * (m.lunaUsd || 0);
    const seen = new Set();
    const rotations = new Set(); // directed cycles repeated from each start asset
    const loops = [];
    for (const start of ASSETS) {
      if (usd[start] == null) continue;
      for (const steps of findCycles(edges, start, 4)) {
        const key = steps.map((s) => s.from + ">" + s.e.id).join("|");
        if (seen.has(key)) continue;
        seen.add(key);
        const ids = steps.map((s) => s.from + ">" + s.e.id);
        const rots = ids.map((_, i) => ids.slice(i).concat(ids.slice(0, i)).join("|"));
        if (rots.some((r) => rotations.has(r))) continue;
        rotations.add(key);
        // Same cycle rotated to another start asset is a separate row only if the start differs; keep all starts but
        // drop exact reverse duplicates? Direction matters, so keep both directions.
        const p0 = usd[start];
        let best = null, bestGross = null;
        for (let i = 0; i <= 90; i++) {
          const inUsd = Math.pow(10, -1 + (5 * i) / 90); // $0.10 to $100,000
          const amt = inUsd / p0;
          const out = runPath(steps, amt);
          if (out == null) continue;
          const gross = (out - amt) * p0;
          const net = gross - steps.length * gasUsd;
          if (!best || net > best.net) best = { inUsd, amt, out, gross, net };
          if (!bestGross || gross > bestGross.gross) bestGross = { inUsd, gross };
        }
        if (!best) continue;
        // Reference: $100 trade result
        const ref = (() => { const amt = 100 / p0; const out = runPath(steps, amt); return out == null ? null : (out - amt) * p0 - steps.length * gasUsd; })();
        loops.push({ start, steps, hops: steps.length, best, bestGross, ref100: ref, delayed: steps.some((s) => s.e.delayed),
          days: Math.max(0, ...steps.map((s) => s.e.days || 0)), gasUsd: steps.length * gasUsd });
      }
    }
    loops.sort((a, b) => b.best.net - a.best.net);
    return { loops, usd, gasUsd };
  }

  // ---------- Rendering ----------
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function fmtAmt(v, k) {
    if (v == null || !isFinite(v)) return "—";
    const d = k === "WBTC" ? 8 : k === "PAXG" ? 6 : k === "DS" ? 2 : 4;
    if (v !== 0 && Math.abs(v) < Math.pow(10, -d)) return Number(v).toPrecision(4);
    return Number(v).toLocaleString("en-US", { maximumFractionDigits: d });
  }
  const fmtUsd = (v) => (v == null || !isFinite(v) ? "—" : (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const fmtGas = (v) => (v == null || !isFinite(v) ? "—" : v > 0 && v < 0.01 ? "<$0.01" : fmtUsd(v));
  const fmtPct = (v, d) => (v == null || !isFinite(v) ? "—" : Number(v).toFixed(d == null ? 2 : d) + "%");
  const chip = (k) => '<span class="asset-chip"><i style="background:' + COLORS[k] + '"></i>' + esc(NAMES[k]) + "</span>";
  function pathChips(steps) {
    let h = chip(steps[0].from);
    for (const s of steps) {
      const cls = s.e.kind === "pcl" ? (s.e.ds ? "pool-chip ds" : "pool-chip") : "pool-chip eris" + (s.e.delayed ? " delayed" : "");
      h += '<span class="path-arrow">→</span><span class="' + cls + '" title="' + esc(s.e.id) + '">' + esc(s.e.label) + "</span>" +
        '<span class="path-arrow">→</span>' + chip(s.to);
    }
    return '<div class="path-chips">' + h + "</div>";
  }
  function swapLink(from, to) {
    return "https://app.astroport.fi/swap?chain=terra&from=" + encodeURIComponent(assetId(from)) + "&to=" + encodeURIComponent(assetId(to));
  }
  function poolLinks(steps) {
    const pools = [...new Set(steps.filter((s) => s.e.kind === "pcl").map((s) => s.e.id))];
    return pools.map((a) => '<a class="ext" target="_blank" rel="noopener" href="' + C().links.mintscanAddress + a + '">' + a.slice(0, 10) + "…</a>").join(" ");
  }

  const ui = { from: "LUNA", to: "USDC", amount: 100, unit: "usd" };

  function renderFinder() {
    const box = document.getElementById("routeResults");
    if (!box || !model || !extra) return;
    const usd = usdPrices(model);
    const amtNum = Number(ui.amount);
    const status = document.getElementById("routeStatus");
    if (!(amtNum > 0) || usd[ui.from] == null) { box.innerHTML = '<p class="muted">Enter an amount above zero.</p>'; return; }
    const amtIn = ui.unit === "usd" ? amtNum / usd[ui.from] : amtNum;
    const inUsd = amtIn * usd[ui.from];
    const { routes, direct } = rankRoutes(model, extra, ui.from, ui.to, amtIn);
    if (status) status.textContent = fmtAmt(amtIn, ui.from) + " " + NAMES[ui.from] + " (≈ " + fmtUsd(inUsd) + ") → " + NAMES[ui.to] +
      " · " + routes.length + " routes up to 3 hops · pool data " + (extra.source === "live" ? "live" : extra.source === "cached" ? "from the last live read" : "from the embedded snapshot");
    if (!routes.length) { box.innerHTML = '<p class="muted">No executable route found for this amount.</p>'; return; }
    const best = routes.find((r) => !r.delayed) || routes[0];
    const rows = routes.slice(0, 8).map((r, i) => {
      let vs = "—";
      if (direct && r !== direct) { const d = (r.out / direct.out - 1) * 100; vs = (d >= 0 ? "+" : "−") + Math.abs(d).toFixed(2) + "%"; }
      else if (direct && r === direct) vs = "direct";
      else if (!direct) vs = "no direct pool";
      const kind = r.direct ? "Direct pool" : r.viaDs ? "Via DEEPSTATE" : r.hops + " hops";
      const isBest = r === best;
      return '<div class="route-row' + (isBest ? " best" : "") + '">' +
        '<div class="route-rank">' + (isBest ? '<span class="best-tag">Best</span>' : "#" + (i + 1)) + "</div>" +
        '<div class="route-path">' + pathChips(r.steps) + '<div class="route-kind muted small">' + kind + " · " + r.hops + (r.hops === 1 ? " swap" : " swaps") +
          (r.delayed ? ' · <span class="flag-delay">Not instant: Eris unbond ≈ ' + Math.round(r.steps.find((s) => s.e.days) ? r.steps.find((s) => s.e.days).e.days : 21) + " days</span>" : "") + "</div></div>" +
        '<div class="route-num"><span class="muted">Output</span><b>' + fmtAmt(r.out, r.to) + " " + esc(NAMES[r.to]) + '</b><span class="muted small">' + fmtUsd(r.outUsd) + "</span></div>" +
        '<div class="route-num"><span class="muted">Effective price</span><b>' + fmtAmt(r.eff, r.to) + '</b><span class="muted small">' + esc(NAMES[r.to]) + " per " + esc(NAMES[r.from]) + "</span></div>" +
        '<div class="route-num"><span class="muted">Price impact</span><b>' + fmtPct(r.impact) + '</b><span class="muted small">gas ≈ ' + fmtGas(r.gasUsd) + "</span></div>" +
        '<div class="route-num"><span class="muted">vs best direct</span><b class="' + (vs.startsWith("+") ? "up" : vs.startsWith("−") ? "down" : "") + '">' + vs + "</b></div>" +
        '<div class="route-links"><a class="ext" target="_blank" rel="noopener" href="' + swapLink(r.from, r.to) + '">Open on Astroport ↗</a><span class="muted small">Pools: ' + poolLinks(r.steps) + "</span></div>" +
        "</div>";
    }).join("");
    lastFinder = { routes: routes.slice(0, 8), from: ui.from, to: ui.to, inUsd };
    box.innerHTML = rows + (routes.length > 8 ? '<p class="muted small">' + (routes.length - 8) + " lower-ranked routes not shown.</p>" : "");
  }

  function renderLoops() {
    const box = document.getElementById("loopResults");
    if (!box || !model || !extra) return;
    const { loops } = scanLoops(model, extra);
    const summary = document.getElementById("loopSummary");
    const profitable = loops.filter((l) => l.best.net > 0);
    const instantProfit = profitable.filter((l) => !l.delayed);
    if (summary) {
      summary.textContent = loops.length + " loops scanned (3–4 hops, sizes $0.10–$100,000). " +
        (profitable.length ? profitable.length + " profitable after fees and gas" + (instantProfit.length !== profitable.length ? ", " + instantProfit.length + " of them instant" : "") + "." : "None is profitable after fees and gas right now.");
    }
    const rows = loops.slice(0, 12).map((l) => {
      const net = l.best.net;
      const cls = net > 0 ? "loop-green" : l.best.gross > 0 ? "loop-amber" : "loop-grey";
      const pct = (net / l.best.inUsd) * 100;
      return '<div class="loop-row ' + cls + '">' +
        '<div class="loop-path">' + pathChips(l.steps) + '<div class="muted small">Start and end in ' + esc(NAMES[l.start]) + " · " + l.hops + " steps" +
          (l.delayed ? ' · <span class="flag-delay">Not instant: needs Eris unbond (≈ ' + Math.round(l.days) + " days)</span>" : "") + "</div></div>" +
        '<div class="route-num"><span class="muted">Best size</span><b>' + fmtUsd(l.best.inUsd) + '</b><span class="muted small">' + fmtAmt(l.best.amt, l.start) + " " + esc(NAMES[l.start]) + "</span></div>" +
        '<div class="route-num"><span class="muted">Net at best size</span><b>' + fmtUsd(net) + '</b><span class="muted small">' + (pct >= 0 ? "+" : "−") + Math.abs(pct).toFixed(2) + "% · after gas ≈ " + fmtGas(l.gasUsd) + "</span></div>" +
        '<div class="route-num"><span class="muted">Net on $100</span><b>' + fmtUsd(l.ref100) + "</b></div>" +
        "</div>";
    }).join("");
    lastLoops = { loops: loops.slice(0, 12) };
    box.innerHTML = rows || '<p class="muted">No loops could be priced.</p>';
    const lsdNote = document.getElementById("lsdNote");
    if (lsdNote && extra.lsd) {
      lsdNote.textContent = extra.lsd.swappable
        ? "The Astroport LUNA/ampLUNA LSD pool is swappable and included."
        : "The Astroport LUNA/ampLUNA LSD pool is left out: its swap simulation currently fails because the ampLUNA rate is outside the pool's allowed range. LUNA ↔ ampLUNA can still go through the Eris hub: staking LUNA is instant, unbonding ampLUNA takes about 21 days.";
    }
  }

  function renderAll() {
    try { renderFinder(); } catch (e) { console.warn("routes", e); }
    try { renderLoops(); } catch (e) { console.warn("loops", e); }
    document.dispatchEvent(new CustomEvent("ds-routes"));
  }

  function fillSelects() {
    const f = document.getElementById("routeFrom"), t = document.getElementById("routeTo");
    if (!f || !t) return;
    const opts = (sel) => ASSETS.map((k) => '<option value="' + k + '"' + (k === sel ? " selected" : "") + ">" + NAMES[k] + "</option>").join("");
    f.innerHTML = opts(ui.from);
    t.innerHTML = opts(ui.to);
    const sync = () => {
      if (ui.from === ui.to) { ui.to = ASSETS.find((k) => k !== ui.from); t.value = ui.to; }
    };
    f.addEventListener("change", () => { ui.from = f.value; sync(); renderFinder(); });
    t.addEventListener("change", () => { ui.to = t.value; if (ui.from === ui.to) { ui.from = ASSETS.find((k) => k !== ui.to); f.value = ui.from; } renderFinder(); });
    const amt = document.getElementById("routeAmount");
    amt.addEventListener("input", () => { ui.amount = amt.value; renderFinder(); });
    document.getElementById("routeUnit").addEventListener("click", (ev) => {
      const b = ev.target.closest("button");
      if (!b) return;
      ui.unit = b.dataset.unit;
      document.querySelectorAll("#routeUnit button").forEach((x) => x.classList.toggle("active", x === b));
      document.getElementById("routeUnitLabel").textContent = ui.unit === "usd" ? "USD" : NAMES[ui.from];
      renderFinder();
    });
    document.getElementById("routeSwap").addEventListener("click", () => {
      const a = ui.from; ui.from = ui.to; ui.to = a; f.value = ui.from; t.value = ui.to;
      if (ui.unit !== "usd") document.getElementById("routeUnitLabel").textContent = NAMES[ui.from];
      renderFinder();
    });
    document.querySelectorAll("[data-pair]").forEach((b) => b.addEventListener("click", () => {
      const [a, c] = b.dataset.pair.split("-");
      ui.from = a; ui.to = c; f.value = a; t.value = c;
      if (ui.unit !== "usd") document.getElementById("routeUnitLabel").textContent = NAMES[ui.from];
      renderFinder();
    }));
  }

  function start() {
    fillSelects();
    if (root.DS_UI && root.DS_UI.render) {
      const orig = root.DS_UI.render;
      root.DS_UI.render = function (m, err) {
        orig(m, err);
        model = m;
        if (m && m.source !== "live" && (!extra || extra.source !== "live")) {
          let cached = null;
          try { cached = JSON.parse(localStorage.getItem("ds_extra_pools") || "null"); } catch (x) {}
          if (!extra) extra = cached ? { ...cached, source: "cached" } : { ...EXTRA_SNAPSHOT, source: "snapshot" };
        }
        renderAll();
      };
    }
    refreshExtra();
    setInterval(() => { if (!document.hidden) refreshExtra(); }, C().refreshMs || 30000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();

  let lastFinder = null, lastLoops = null;
  root.DS_ROUTES = { runPath, usdPrices, getModel: () => model, getLastFinder: () => lastFinder, getLastLoops: () => lastLoops, getUi: () => ({ ...ui }), rankRoutes, scanLoops, buildGraph, findPaths, EXTRA_POOLS, LSD_POOL, ROUTER, getExtra: () => extra, setModel: (m) => { model = m; renderAll(); } };
})(typeof globalThis !== "undefined" ? globalThis : this);
