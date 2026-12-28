// Builds data/history.json from on-chain transaction history.
// Run: node scripts/build-history.mjs   (also run by the scheduled GitHub Actions workflow)
import { createRequire } from "module";
import fs from "fs";
const require = createRequire(import.meta.url);
require("../config.js");
const E = require("../js/events.js");
const cfg = globalThis.DS_CONFIG;

const contracts = cfg.pools.map((p) => [p.key, p.address]).concat([["TOKEN", cfg.token.contract]]);
const all = [];
const coverage = {};
for (const [key, addr] of contracts) {
  const r = await E.fetchAll(addr, 100);
  coverage[key] = { pages: r.pages, totalTxs: r.total, complete: r.complete, oldest: r.records.length ? Math.min(...r.records.map((x) => x.t)) : null };
  all.push(...r.records);
  console.log(key, JSON.stringify(coverage[key]), "records", r.records.length);
}
const records = E.dedupe(all);
const quoteHistory = await E.fetchQuoteHistory(90); // 90 days so relative prices can be backfilled
const out = {
  generatedAt: new Date().toISOString(),
  tokenCreatedAt: cfg.token.createdAt || null,
  coverage,
  quoteHistory,
  records,
};
fs.mkdirSync(new URL("../data/", import.meta.url), { recursive: true });
fs.writeFileSync(new URL("../data/history.json", import.meta.url), JSON.stringify(out));
const swaps = records.filter((r) => r.kind === "swap").length;
const burns = records.filter((r) => r.kind === "burn");
console.log("records", records.length, "swaps", swaps, "burns", burns.length, "burned", burns.reduce((s, b) => s + b.amount, 0));
const txt = JSON.stringify(out);
const addrs = txt.match(/(terra1|terravaloper1)[0-9a-z]{20,}/g);
console.log("addresses in file:", addrs ? [...new Set(addrs)] : "none");

// Health and spread trend: append one snapshot per run to data/metrics.json, keep about 90 days.
try {
  require("../js/lcd.js");
  require("../js/math.js");
  const D = require("../js/data.js");
  const m = await D.loadModel();
  const file = new URL("../data/metrics.json", import.meta.url);
  let metrics = { startedAt: null, points: [] };
  try { metrics = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) {}
  if (!Array.isArray(metrics.points)) metrics.points = [];
  const comp = {};
  for (const c of (m.health && m.health.components) || []) comp[c.key] = c.score == null ? null : Math.round(c.score * 100) / 100;
  const r2 = (v, d) => (v == null || !isFinite(v) ? null : Math.round(v * Math.pow(10, d)) / Math.pow(10, d));
  const t = Math.floor(Date.now() / 1000);
  const pt = {
    t,
    score: m.health && m.health.score != null ? r2(m.health.score, 2) : null,
    spread: comp.spread ?? null,
    depth: comp.depth ?? null,
    validator: comp.validator ?? null,
    balance: comp.balance ?? null,
    headline: m.headline && m.headline.pct != null ? r2(m.headline.pct, 4) : null,
    tvl: r2(m.totalTvl, 2),
    price: m.refPrice != null ? Number(m.refPrice.toPrecision(8)) : null,
    signal: m.signal && m.signal.level ? m.signal.level : null,
  };
  // Validator trend fields.
  const v = m.validator || {};
  pt.val = {
    bonded: r2(v.tokensLuna, 2),
    delegators: v.delegators ?? null,
    rank: v.rank ?? null,
    commission: v.commission != null ? r2(v.commission * 100, 3) : null,
    uptime: r2(v.uptimePct, 3),
  };
  // Per-pool reserves and traded prices (USD and quote units) for relative charts and pair candles.
  pt.pools = {};
  for (const p of m.pools || []) {
    if (p.deepstate == null) continue;
    pt.pools[p.key] = {
      ds: r2(p.deepstate, 4),
      quote: p.quoteAmount != null ? Number(p.quoteAmount.toPrecision(8)) : null,
      usd: p.tradedUsd != null ? Number(p.tradedUsd.toPrecision(8)) : null,
      inQuote: p.tradedUsd != null && p.quoteUsd ? Number((p.tradedUsd / p.quoteUsd).toPrecision(8)) : null,
    };
  }
  const ext = (m.external && m.external.values) || {};
  pt.quotes = {
    LUNA: m.lunaUsd != null ? Number(m.lunaUsd.toPrecision(8)) : null,
    WBTC: ext["wrapped-bitcoin"] != null ? Number(ext["wrapped-bitcoin"].toPrecision(8)) : null,
    PAXG: ext["pax-gold"] != null ? Number(ext["pax-gold"].toPrecision(8)) : null,
  };
  if (pt.score != null) {
    // Replace a snapshot taken within the last 10 minutes (manual reruns), otherwise append.
    const lastPt = metrics.points[metrics.points.length - 1];
    if (lastPt && t - lastPt.t < 600) metrics.points[metrics.points.length - 1] = pt; else metrics.points.push(pt);
    const cutoff = t - 90 * 86400;
    metrics.points = metrics.points.filter((p) => p.t >= cutoff);
    if (!metrics.startedAt) metrics.startedAt = metrics.points[0].t;
    metrics.updatedAt = new Date().toISOString();
    fs.writeFileSync(file, JSON.stringify(metrics));
    console.log("metrics", metrics.points.length, JSON.stringify(pt));
  } else console.log("metrics skipped: no health score");
} catch (e) {
  console.warn("metrics failed:", e && e.message);
}
