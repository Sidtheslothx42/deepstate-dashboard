// Holder distribution: size buckets, concentration, pool share, and a top-25 table.
// Loads data/holders.json (built every 30 minutes) and refreshes it live from the LCD when possible.
(function (root) {
  "use strict";
  const C = () => root.DS_CONFIG;
  let data = null;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmtNum = (v, d) => (v == null || !isFinite(v) ? "—" : Number(v).toLocaleString("en-US", { maximumFractionDigits: d == null ? 2 : d }));
  const fmtPct = (v, d) => (v == null || !isFinite(v) ? "—" : Number(v).toFixed(d == null ? 2 : d) + "%");
  const short = (a) => (a && a.length > 16 ? a.slice(0, 9) + "…" + a.slice(-4) : a);
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function utc(iso) { const d = new Date(iso); if (isNaN(d)) return "—"; const p = (n) => String(n).padStart(2, "0"); return d.getUTCDate() + " " + MON[d.getUTCMonth()] + " " + d.getUTCFullYear() + " " + p(d.getUTCHours()) + ":" + p(d.getUTCMinutes()) + " UTC"; }

  function summarise(holders, supply, accountsListed, generatedAt, source) {
    holders = holders.filter((h) => h.balance > 0).sort((a, b) => b.balance - a.balance);
    const defs = [["<1k", 0, 1e3], ["1k–10k", 1e3, 1e4], ["10k–100k", 1e4, 1e5], ["100k–1M", 1e5, 1e6], ["1M–10M", 1e6, 1e7], [">10M", 1e7, Infinity]];
    const buckets = defs.map(([label, lo, hi]) => {
      const inB = holders.filter((h) => h.balance >= lo && h.balance < hi);
      const bal = inB.reduce((s, h) => s + h.balance, 0);
      return { label, holders: inB.length, balance: bal, pct: supply ? (bal / supply) * 100 : 0 };
    });
    const topShare = (n) => (supply ? (holders.slice(0, n).reduce((s, h) => s + h.balance, 0) / supply) * 100 : null);
    const poolHeld = holders.filter((h) => h.pool).reduce((s, h) => s + h.balance, 0);
    const held = holders.reduce((s, h) => s + h.balance, 0);
    return {
      generatedAt, source, supply, accountsListed, holderCount: holders.length, zeroBalanceAccounts: accountsListed - holders.length,
      top10Pct: topShare(10), top50Pct: topShare(50), poolHeld, poolHeldPct: supply ? (poolHeld / supply) * 100 : null,
      restHeld: held - poolHeld, restHeldPct: supply ? ((held - poolHeld) / supply) * 100 : null, buckets,
      top: holders.slice(0, 25).map((h, i) => ({ rank: i + 1, address: h.address, balance: h.balance, pct: supply ? (h.balance / supply) * 100 : null, pool: h.pool })),
    };
  }

  async function liveRefresh() {
    const LCD = root.DS_LCD;
    if (!LCD) return;
    const token = C().token.contract;
    const accounts = [];
    let start;
    for (let i = 0; i < 500; i++) {
      const q = { all_accounts: { limit: 30 } };
      if (start) q.all_accounts.start_after = start;
      const d = await LCD.smart(token, q);
      const page = d.accounts || [];
      accounts.push(...page);
      if (page.length < 30) break;
      start = page[page.length - 1];
    }
    const unique = [...new Set(accounts)];
    if (!unique.length) return;
    const info = await LCD.smart(token, { token_info: {} });
    const supply = Number(info.total_supply) / 1e6;
    const poolByAddr = Object.fromEntries(C().pools.map((p) => [p.address, p.label]));
    const holders = await Promise.all(unique.map(async (a) => {
      const b = await LCD.smart(token, { balance: { address: a } });
      return { address: a, balance: Number(b.balance) / 1e6, pool: poolByAddr[a] || null };
    }));
    data = summarise(holders, supply, unique.length, new Date().toISOString(), "live");
    render();
  }

  async function loadFile() {
    try {
      const res = await fetch("data/holders.json", { cache: "no-cache" });
      if (res.ok) { const d = await res.json(); if (!data || data.source !== "live") { data = { ...d, source: "file" }; render(); } }
    } catch (e) {}
  }

  function donut(poolPct, restPct) {
    const r = 52, c = 2 * Math.PI * r;
    const p = Math.max(0, Math.min(100, poolPct || 0));
    return '<svg viewBox="0 0 140 140" class="holder-donut" role="img" aria-label="Share held by Astroport pools versus the rest">' +
      '<circle cx="70" cy="70" r="' + r + '" fill="none" stroke="#b48cff" stroke-width="16"/>' +
      '<circle cx="70" cy="70" r="' + r + '" fill="none" stroke="#4c8dff" stroke-width="16" stroke-dasharray="' + (c * p / 100) + ' ' + c + '" transform="rotate(-90 70 70)"/>' +
      '<text x="70" y="66" text-anchor="middle" fill="#e8ebf0" font-size="18" font-weight="700">' + fmtPct(p, 1) + '</text>' +
      '<text x="70" y="84" text-anchor="middle" fill="#8b97ad" font-size="10">in pools</text></svg>';
  }

  function render() {
    const host = document.getElementById("holdersBody");
    if (!host) return;
    if (!data) { host.innerHTML = '<p class="muted">Loading holder data…</p>'; return; }
    const d = data;
    const maxB = Math.max(1, ...d.buckets.map((b) => b.holders));
    const stats = [
      ["Holders", fmtNum(d.holderCount, 0), d.zeroBalanceAccounts ? d.zeroBalanceAccounts + " zero-balance accounts excluded" : ""],
      ["Top 10 hold", fmtPct(d.top10Pct), "of supply"],
      ["Top 50 hold", fmtPct(d.top50Pct), d.holderCount < 50 ? "fewer than 50 holders" : "of supply"],
      ["Supply", fmtNum(d.supply, 0), "DEEPSTATE"],
    ].map((s) => '<div class="lp-card"><span class="muted">' + s[0] + '</span><b>' + s[1] + '</b><span class="muted small">' + s[2] + '</span></div>').join("");
    const buckets = '<div class="bucket-chart">' + d.buckets.map((b) =>
      '<div class="bucket"><div class="bucket-col"><i style="height:' + Math.max(2, (b.holders / maxB) * 100) + '%"></i><span class="bucket-n">' + b.holders + '</span></div>' +
      '<span class="bucket-l">' + esc(b.label) + '</span><span class="muted tiny">' + fmtPct(b.pct, b.pct < 0.1 ? 3 : 2) + '</span></div>').join("") + '</div>';
    const split = '<div class="holder-split">' + donut(d.poolHeldPct, d.restHeldPct) +
      '<div class="holder-split-legend"><span><i style="background:#4c8dff"></i>Astroport pools <b>' + fmtPct(d.poolHeldPct) + '</b> <span class="muted small">' + fmtNum(d.poolHeld, 0) + '</span></span>' +
      '<span><i style="background:#b48cff"></i>Circulating rest <b>' + fmtPct(d.restHeldPct) + '</b> <span class="muted small">' + fmtNum(d.restHeld, 0) + '</span></span></div></div>';
    const rows = (d.top || []).map((h) =>
      '<tr><td>' + h.rank + '</td><td><a class="ext mono" target="_blank" rel="noopener" href="' + esc(C().links.mintscanAddress + h.address) + '">' + esc(short(h.address)) + '</a> ' +
      '<button type="button" class="btn small-btn copy-btn" data-copy="' + esc(h.address) + '">Copy</button></td>' +
      '<td class="num">' + fmtNum(h.balance, h.balance < 1 ? 6 : 2) + '</td><td class="num">' + fmtPct(h.pct, h.pct < 0.01 ? 4 : 2) + '</td>' +
      '<td>' + (h.pool ? '<span class="pool-tag">Pool: ' + esc(h.pool) + '</span>' : '') + '</td></tr>').join("");
    host.innerHTML = '<div class="lp-cards holder-stats">' + stats + '</div>' +
      '<div class="holder-grid"><div><h3 class="sub-h">Holders by balance</h3>' + buckets + '</div><div><h3 class="sub-h">Pools vs circulating rest</h3>' + split + '</div></div>' +
      '<h3 class="sub-h">Top holders</h3><div class="table-scroll"><table class="holders-table"><thead><tr><th>#</th><th>Address</th><th class="num">Balance</th><th class="num">% of supply</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="muted small">Updated ' + esc(utc(d.generatedAt)) + (d.source === "live" ? " · live" : " · from the 30-minute snapshot") + '. Holders are CW20 accounts with a balance above zero. Buckets are in DEEPSTATE.</p>';
  }

  function start() {
    loadFile().then(() => liveRefresh().catch(() => { if (!data) render(); }));
    setInterval(() => { if (!document.hidden) liveRefresh().catch(() => {}); }, 10 * 60000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  root.DS_HOLDERS = { getData: () => data };
})(typeof globalThis !== "undefined" ? globalThis : this);
