// Pool rewards and real APR: Astroport incentives (external + ASTRO rewards) per DEEPSTATE LP token,
// plus fee APR from 7d swap volume. Read-only.
(function (root) {
  "use strict";
  const C = () => root.DS_CONFIG;
  const LCD = () => root.DS_LCD;
  let model = null;
  let rewards = null; // { source, generator, pools: { key: { registered, items: [{asset, perYear, usdPerYear}] } } }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmtUsd = (v) => (v == null || !isFinite(v) ? "—" : "$" + Number(v).toLocaleString("en-US", { maximumFractionDigits: v < 10 ? 2 : 0 }));
  const fmtPct = (v) => (v == null || !isFinite(v) ? "—" : v.toFixed(2) + "%");
  const YEAR = 365.25 * 86400;

  const NOT_REGISTERED = Symbol("not registered");
  async function poolInfo(generator, lp) {
    const q = btoa(JSON.stringify({ pool_info: { lp_token: lp } }));
    let sawNotFound = false, sawOther = false;
    for (const base of C().lcds) {
      try {
        const res = await fetch(base + "/cosmwasm/wasm/v1/contract/" + generator + "/smart/" + encodeURIComponent(q));
        const body = await res.text();
        if (res.ok) { const j = JSON.parse(body); return j.data; }
        if (/not found/i.test(body)) sawNotFound = true; else sawOther = true;
      } catch (e) { sawOther = true; }
    }
    if (sawNotFound && !sawOther) return NOT_REGISTERED;
    if (sawNotFound) return NOT_REGISTERED;
    throw new Error("incentives query failed");
  }

  async function generatorAddress() {
    if (C().astroportIncentives) return C().astroportIncentives;
    const cfg = await LCD().smart(C().astroportFactory, { config: {} });
    return cfg.generator_address;
  }

  async function lpToken(poolAddr) {
    const p = await LCD().smart(poolAddr, { pair: {} });
    return p.liquidity_token;
  }

  // USD price of a reward asset, when known.
  function rewardUsd(info, m) {
    const ext = (m && m.external && m.external.values) || {};
    if (info.native_token) {
      const d = info.native_token.denom;
      if (d === "uluna") return m && m.lunaUsd;
      if (d === C().assets.USDC.id) return 1;
      if (/\/astro$/.test(d)) return ext["astroport-fi"] ?? null;
      return null;
    }
    if (info.token && info.token.contract_addr === C().token.contract) return m && m.refPrice;
    return null;
  }

  async function loadRewards() {
    const out = { source: "live", pools: {} };
    try {
      out.generator = await generatorAddress();
    } catch (e) { rewards = { source: "unavailable", pools: {} }; return; }
    await Promise.all(C().pools.map(async (p) => {
      try {
        const lp = await lpToken(p.address);
        // The LCD client hides error bodies, so query directly to tell "not registered" (not found) from an outage.
        const info = await poolInfo(out.generator, lp);
        if (info === NOT_REGISTERED) { out.pools[p.key] = { registered: false, items: [] }; return; }
        const items = [];
        const list = (info && (info.rewards || info.reward_infos)) || [];
        for (const r of list) {
          // rps: reward tokens per second per staked LP token (base units). Total per second = rps * total staked.
          const total = Number(info.total_lp_staked || info.total_lp || 0);
          const rps = Number(r.rps || 0);
          const perYear = (rps * total * YEAR) / 1e6;
          items.push({ info: r.reward || r.asset, perYear });
        }
        out.pools[p.key] = { registered: true, items, totalLp: Number(info.total_lp_staked || 0) };
      } catch (e) {
        out.pools[p.key] = { error: true };
      }
    }));
    rewards = out;
    render();
  }

  function volumes7d() {
    const H = root.DS_VISUALS && root.DS_VISUALS.getHistory && root.DS_VISUALS.getHistory();
    const out = {};
    for (const p of C().pools) out[p.key] = 0;
    if (!H || !H.records) return { out, ready: false };
    const E = root.DS_EVENTS;
    const now = Math.max(Date.now() / 1000, ...H.records.map((r) => r.t));
    const fb = { ampRate: model && model.ampRate };
    for (const p of (model && model.pools) || []) if (p.quoteUsd != null) fb[p.key] = p.quoteUsd;
    for (const r of H.records) {
      if (r.kind !== "swap" || out[r.pool] == null || r.t < now - 7 * 86400) continue;
      const q = E.quoteUsdAt(r.pool, r.t, H.quoteHistory, fb);
      if (q != null) out[r.pool] += r.quote * q;
    }
    return { out, ready: true };
  }

  function aprs() {
    if (!model) return [];
    const { out: vol, ready } = volumes7d();
    return (model.pools || []).map((p) => {
      const fee = p.pclParams && p.pclParams.midFee != null ? p.pclParams.midFee : p.midFee != null ? p.midFee : 0.0026;
      const feeApr = ready && p.tvlUsd > 0 ? ((vol[p.key] / 7) * 365 * fee / p.tvlUsd) * 100 : null;
      const rw = rewards && rewards.pools[p.key];
      let rewardApr = null, rewardNote = "";
      if (!rewards) rewardNote = "loading";
      else if (rewards.source === "unavailable" || (rw && rw.error)) { rewardApr = null; rewardNote = "unavailable"; }
      else if (!rw || !rw.registered || !rw.items.length) { rewardApr = 0; rewardNote = "no incentives"; }
      else {
        let usd = 0, unpriced = false;
        for (const it of rw.items) { const px = rewardUsd(it.info || {}, model); if (px == null) unpriced = true; else usd += it.perYear * px; }
        rewardApr = p.tvlUsd > 0 ? (usd / p.tvlUsd) * 100 : null;
        if (unpriced) rewardNote = "some rewards unpriced";
      }
      const total = feeApr != null && rewardApr != null ? feeApr + rewardApr : null;
      return { key: p.key, label: p.label, tvl: p.tvlUsd, vol7: vol[p.key], feeApr, rewardApr, rewardNote, total };
    });
  }

  function render() {
    const host = document.getElementById("rewardsBody");
    if (!host || !model) return;
    const rows = aprs();
    const max = Math.max(0.01, ...rows.map((r) => r.total || 0));
    host.innerHTML = '<div class="apr-rows">' + rows.map((r) => {
      const fw = r.feeApr != null ? (r.feeApr / max) * 100 : 0;
      const rw = r.rewardApr ? (r.rewardApr / max) * 100 : 0;
      const rewardTxt = r.rewardApr == null ? "rewards " + (r.rewardNote || "—") : r.rewardApr === 0 ? "rewards 0% (no incentives)" : "rewards " + fmtPct(r.rewardApr);
      return '<div class="apr-row"><div class="apr-name"><b>' + esc(r.label) + '</b><span class="muted small">TVL ' + fmtUsd(r.tvl) + ' · 7d volume ' + fmtUsd(r.vol7) + '</span></div>' +
        '<div class="apr-bar" aria-hidden="true"><i class="apr-fee" style="width:' + fw + '%"></i><i class="apr-reward" style="width:' + rw + '%"></i></div>' +
        '<div class="apr-nums small"><span><i class="sw fee"></i>fees ' + fmtPct(r.feeApr) + '</span><span><i class="sw rew"></i>' + rewardTxt + '</span><b>total ' + fmtPct(r.total) + '</b></div></div>';
    }).join("") + '</div>' +
      '<p class="muted small">Fee APR = 7-day swap volume × the pool\'s mid fee, annualised, divided by pool TVL. Reward APR comes from the Astroport incentives contract' +
      (rewards && rewards.source === "live" ? "" : rewards ? " (query unavailable)" : "") + '. Estimates only.</p>';
    document.dispatchEvent(new CustomEvent("ds-rewards"));
  }

  function hook() {
    if (root.DS_UI && root.DS_UI.render && !root.DS_UI.__rewards) {
      const orig = root.DS_UI.render;
      root.DS_UI.__rewards = true;
      root.DS_UI.render = function (m, err) { orig(m, err); if (m) { model = m; try { render(); } catch (e) { console.warn("rewards", e); } } };
    }
    const late = () => { const m = root.DS_ROUTES && root.DS_ROUTES.getModel && root.DS_ROUTES.getModel(); if (m && !model) model = m; try { render(); } catch (e) {} };
    setTimeout(late, 1500); setTimeout(late, 6000);
    loadRewards().catch(() => {});
    setInterval(() => { if (!document.hidden) loadRewards().catch(() => {}); }, 5 * 60000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", hook); else hook();
  root.DS_REWARDS = { aprs, reload: loadRewards };
})(typeof globalThis !== "undefined" ? globalThis : this);
