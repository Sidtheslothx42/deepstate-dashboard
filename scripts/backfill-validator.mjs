// One-off backfill of validator trends from archive state (x-cosmos-block-height).
// Samples bonded LUNA, commission, delegator count and rank once per day for about 90 days.
// Writes into data/metrics.json, the file the validator trends chart reads.
// Backfilled points are marked src: "backfill". Uptime is not reconstructed.
// Run: node scripts/backfill-validator.mjs
import fs from "fs";
import { createRequire } from "module";
const require = createRequire(import.meta.url);
require("../config.js");
const cfg = globalThis.DS_CONFIG;
const VAL = cfg.validator.operator;
const LCD = "https://terra-api.polkachu.com";
const DAYS = 90;

async function get(path, height) {
  const headers = { "User-Agent": "deepstate-dashboard-backfill" };
  if (height) headers["x-cosmos-block-height"] = String(height);
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(LCD + path, { headers });
      const text = await r.text();
      if (!r.ok) throw new Error(r.status + " " + text.slice(0, 180));
      return JSON.parse(text);
    } catch (e) {
      if (i === 3) throw e;
      await new Promise((res) => setTimeout(res, 800 * (i + 1)));
    }
  }
}

function parseTime(s) {
  return Math.floor(Date.parse(s) / 1000);
}

async function blockTime(height) {
  const d = await get("/cosmos/base/tendermint/v1beta1/blocks/" + height);
  return parseTime(d.block.header.time);
}

async function heightAt(target, latest, latestTime) {
  let lo = Math.max(1, latest - 1_550_000);
  let hi = latest;
  // Expand lower bound if needed.
  for (let i = 0; i < 6; i++) {
    try { if ((await blockTime(lo)) <= target) break; } catch (e) {}
    lo += 50_000;
  }
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    const t = await blockTime(mid);
    if (t < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

async function delegatorCount(height) {
  let next = "";
  let total = 0;
  let counted = null;
  for (let page = 0; page < 20; page++) {
    const q = "/cosmos/staking/v1beta1/validators/" + VAL + "/delegations?pagination.limit=100&pagination.count_total=true" + (next ? "&pagination.key=" + encodeURIComponent(next) : "");
    const d = await get(q, height);
    const rows = d.delegation_responses || [];
    if (d.pagination && d.pagination.total != null && d.pagination.total !== "0") counted = Number(d.pagination.total);
    total += rows.filter((r) => Number(r.balance && r.balance.amount) > 0).length;
    next = d.pagination && d.pagination.next_key;
    if (!next) break;
  }
  return counted != null ? counted : total;
}

async function rankAt(height) {
  const d = await get("/cosmos/staking/v1beta1/validators?status=BOND_STATUS_BONDED&pagination.limit=300", height);
  const vals = (d.validators || []).slice().sort((a, b) => Number(b.tokens) - Number(a.tokens));
  const idx = vals.findIndex((v) => v.operator_address === VAL);
  return { rank: idx >= 0 ? idx + 1 : null, bondedCount: vals.length };
}

const latest = await get("/cosmos/base/tendermint/v1beta1/blocks/latest");
const latestH = Number(latest.block.header.height);
const latestT = parseTime(latest.block.header.time);
console.log("archive", LCD, "latest", latestH, new Date(latestT * 1000).toISOString());

const file = new URL("../data/metrics.json", import.meta.url);
const metrics = JSON.parse(fs.readFileSync(file, "utf8"));
if (!Array.isArray(metrics.points)) metrics.points = [];

const samples = [];
for (let day = DAYS; day >= 1; day--) {
  const target = latestT - day * 86400;
  const h = await heightAt(target, latestH, latestT);
  const bt = await blockTime(h);
  const v = (await get("/cosmos/staking/v1beta1/validators/" + VAL, h)).validator;
  const bonded = Number(v.tokens) / 1e6;
  const commission = Number(v.commission.commission_rates.rate) * 100;
  const delegators = await delegatorCount(h);
  const rk = await rankAt(h);
  const pt = {
    t: bt,
    src: "backfill",
    height: h,
    val: {
      bonded: Math.round(bonded * 100) / 100,
      delegators,
      rank: rk.rank,
      commission: Math.round(commission * 1000) / 1000,
      uptime: null,
    },
  };
  samples.push(pt);
  console.log(new Date(bt * 1000).toISOString(), "h", h, JSON.stringify(pt.val), "bondedSet", rk.bondedCount);
}

// Keep existing live snapshots. Drop previous backfill so reruns replace them.
const live = metrics.points.filter((p) => p.src !== "backfill");
const liveTimes = live.map((p) => p.t);
const kept = samples.filter((p) => !liveTimes.some((t) => Math.abs(t - p.t) < 12 * 3600));
const merged = live.concat(kept).sort((a, b) => a.t - b.t);
const cutoff = latestT - DAYS * 86400;
metrics.points = merged.filter((p) => p.t >= cutoff - 3600);
metrics.validatorBackfill = {
  source: LCD,
  method: "archive state via x-cosmos-block-height, daily samples",
  sampledAt: new Date().toISOString(),
  points: kept.length,
  uptime: "not available historically",
};
fs.writeFileSync(file, JSON.stringify(metrics));
console.log("wrote", metrics.points.length, "points,", kept.length, "backfilled");
