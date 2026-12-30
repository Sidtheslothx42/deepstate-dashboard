// Shared read-only delegation queries and statistics, used by the browser and the workflow.
(function (root) {
  "use strict";
  const BOT = "terra1e3zghyh0g9uqa5qp0nnjr0xnnkk5hkfmsm7t7u";
  const DAY = 86400;
  const round = (n) => Math.round(n * 1e6) / 1e6;
  const BUCKETS = [["<10", 0, 10], ["10–100", 10, 100], ["100–1k", 100, 1000], ["1k–10k", 1000, 10000], ["10k–100k", 10000, 100000], [">100k", 100000, Infinity]];

  async function json(url, headers) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 15000) : null;
    try {
      const r = await fetch(url, { headers: { Accept: "application/json", ...(headers || {}) }, signal: ctrl ? ctrl.signal : undefined });
      if (!r.ok) { const e = new Error("HTTP " + r.status); e.status = r.status; try { e.body = await r.text(); } catch (_) {} throw e; }
      return await r.json();
    } finally { if (timer) clearTimeout(timer); }
  }

  // Read every page from one endpoint; restart on the next endpoint if any page fails.
  async function pages(path, field, opts) {
    opts = opts || {};
    const cfg = root.DS_CONFIG;
    const bases = (opts.bases || cfg.lcds).slice();
    const active = root.DS_LCD && root.DS_LCD.state && root.DS_LCD.state.active;
    if (!opts.bases && active && bases.includes(active)) bases.sort((a, b) => (a === active ? -1 : b === active ? 1 : 0));
    const errors = [];
    for (const base of bases) {
      try {
        const out = [];
        let next = null;
        const seen = new Set();
        for (let i = 0; ; i++) {
          if (i >= 200) throw new Error("Too many pages");
          const q = "pagination.limit=200" + (next ? "&pagination.key=" + encodeURIComponent(next) : "");
          const d = await json(base + path + "?" + q, opts.height ? { "x-cosmos-block-height": String(opts.height) } : null);
          if (!d || (d[field] != null && !Array.isArray(d[field])) || (!(field in d) && !("pagination" in d))) throw new Error("Unexpected response");
          out.push(...(d[field] || []));
          next = d.pagination && d.pagination.next_key;
          if (!next) break;
          if (seen.has(next)) throw new Error("Repeated pagination key");
          seen.add(next);
        }
        return out;
      } catch (e) {
        errors.push(base + ": " + e.message);
        if (opts.bases && opts.bases.length === 1 && opts.throwOriginal) throw e;
      }
    }
    throw new Error("All LCD endpoints failed: " + errors.join("; "));
  }

  async function fetchDelegations(opts) {
    const v = root.DS_CONFIG.validator.operator;
    const rows = await pages("/cosmos/staking/v1beta1/validators/" + v + "/delegations", "delegation_responses", opts);
    const map = new Map();
    for (const r of rows) {
      const a = r.delegation && r.delegation.delegator_address;
      if (!a || !r.balance || r.balance.denom !== "uluna") throw new Error("Unexpected delegation");
      const luna = Number(r.balance.amount) / 1e6;
      if (!Number.isFinite(luna)) throw new Error("Unexpected delegation amount");
      map.set(a, round((map.get(a) || 0) + luna));
    }
    return [...map].filter(([, n]) => n > 0).map(([address, luna]) => ({ address, luna }))
      .sort((a, b) => b.luna - a.luna || a.address.localeCompare(b.address));
  }

  function expiry(s) {
    if (s == null || s === "") return null;
    const m = String(s).match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.\d+)?\s+([+-]\d{2})(\d{2})/);
    const t = m ? Date.parse(m[1] + "T" + m[2] + m[3] + ":" + m[4]) : Date.parse(s);
    return Number.isFinite(t) ? t : NaN;
  }

  function validGrant(g, now) {
    const cfg = root.DS_CONFIG;
    if (!g || g.grantee !== BOT || !g.granter) return false;
    const exp = expiry(g.expiration);
    if (exp != null && (!Number.isFinite(exp) || exp <= (now || Date.now()))) return false;
    const a = g.authorization || {};
    const type = a["@type"] || "";
    if (type === "/cosmos.staking.v1beta1.StakeAuthorization") {
      if (a.authorization_type !== "AUTHORIZATION_TYPE_DELEGATE") return false;
      const v = cfg.validator.operator;
      if (a.allow_list && !(a.allow_list.address || []).includes(v)) return false;
      if (a.deny_list && (a.deny_list.address || []).includes(v)) return false;
      return true;
    }
    if (type === "/cosmos.authz.v1beta1.GenericAuthorization") return (a.msg || a.msg_type_url) === "/cosmos.staking.v1beta1.MsgDelegate";
    return a.msg === "/cosmos.staking.v1beta1.MsgDelegate" || a.msg_type_url === "/cosmos.staking.v1beta1.MsgDelegate";
  }

  async function fetchGrants(opts) {
    const grants = await pages("/cosmos/authz/v1beta1/grants/grantee/" + BOT, "grants", opts);
    const map = new Map();
    for (const g of grants) {
      if (!validGrant(g)) continue;
      const exp = g.expiration || null;
      if (!map.has(g.granter)) map.set(g.granter, { address: g.granter, expiration: exp });
      else {
        const prev = map.get(g.granter);
        if (!exp || (prev.expiration && expiry(exp) > expiry(prev.expiration))) prev.expiration = exp;
      }
    }
    return [...map.values()].sort((a, b) => a.address.localeCompare(b.address));
  }

  function stats(list) {
    const sorted = list.slice().sort((a, b) => b.luna - a.luna);
    const n = sorted.length;
    const total = round(sorted.reduce((s, d) => s + d.luna, 0));
    const asc = sorted.map((d) => d.luna).reverse();
    const median = n ? (n % 2 ? asc[(n - 1) / 2] : (asc[n / 2 - 1] + asc[n / 2]) / 2) : null;
    const share = (k) => total ? round(sorted.slice(0, k).reduce((s, d) => s + d.luna, 0) / total * 100) : 0;
    const buckets = BUCKETS.map(([label, lo, hi], i) => {
      const rows = sorted.filter((d) => i === BUCKETS.length - 1 ? d.luna > lo : i === BUCKETS.length - 2 ? d.luna >= lo && d.luna <= hi : d.luna >= lo && d.luna < hi);
      const luna = round(rows.reduce((s, d) => s + d.luna, 0));
      return { label, count: rows.length, luna, pct: total ? round(luna / total * 100) : 0 };
    });
    return { count: n, total, median: median == null ? null : round(median), top1Pct: share(1), top5Pct: share(5), top10Pct: share(10), buckets };
  }

  function diff(before, after, previousAt) {
    const a = new Map(before.map((d) => [d.address, d]));
    const b = new Map(after.map((d) => [d.address, d]));
    return {
      previousAt,
      added: after.filter((d) => !a.has(d.address)).map((d) => d.address),
      removed: before.filter((d) => !b.has(d.address)).map((d) => ({ address: d.address, luna: d.luna })),
    };
  }

  // Compact history: samples are [unix seconds, kind] (0 = archive backfill, 1 = scheduled).
  // Each wallet has an aligned array of LUNA amounts; null means not delegated.
  function emptyHistory() {
    return { validator: root.DS_CONFIG.validator.operator, updatedAt: null, samples: [], wallets: {} };
  }

  function compact(h, keepFrom) {
    const idx = h.samples.map((_, i) => i).sort((a, b) => h.samples[a][0] - h.samples[b][0]);
    // Backfill is already one sample per day. Some archive blocks fall just before
    // the UTC day they represent, so never collapse those samples together.
    // Retain the last scheduled snapshot of each older UTC day.
    const lastByDay = new Map();
    for (const i of idx) if (h.samples[i][1] === 1) lastByDay.set(Math.floor(h.samples[i][0] / DAY), i);
    const keep = idx.filter((i) => h.samples[i][1] !== 1 || h.samples[i][0] >= keepFrom || lastByDay.get(Math.floor(h.samples[i][0] / DAY)) === i);
    h.samples = keep.map((i) => h.samples[i]);
    for (const a of Object.keys(h.wallets)) h.wallets[a] = keep.map((i) => h.wallets[a][i] ?? null);
    return h;
  }

  function addSample(h, t, kind, list) {
    t = Math.floor(t);
    const existing = h.samples.findIndex((s) => s[0] === t);
    const map = new Map(list.map((d) => [d.address, d.luna]));
    for (const a of map.keys()) if (!h.wallets[a]) h.wallets[a] = h.samples.map(() => null);
    if (existing >= 0) {
      h.samples[existing] = [t, kind];
      for (const a of Object.keys(h.wallets)) h.wallets[a][existing] = map.has(a) ? map.get(a) : null;
      return h;
    }
    if (!h.samples.length || t > h.samples[h.samples.length - 1][0]) {
      h.samples.push([t, kind]);
      for (const a of Object.keys(h.wallets)) h.wallets[a].push(map.has(a) ? map.get(a) : null);
      return h;
    }
    let at = h.samples.findIndex((s) => s[0] > t);
    h.samples.splice(at, 0, [t, kind]);
    for (const a of Object.keys(h.wallets)) h.wallets[a].splice(at, 0, map.has(a) ? map.get(a) : null);
    return h;
  }

  const api = { BOT, DAY, round, BUCKETS, json, pages, fetchDelegations, fetchGrants, validGrant, expiry, stats, diff, emptyHistory, compact, addSample };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DS_DELEGATOR_DATA = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
