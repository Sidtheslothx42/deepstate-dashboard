// Builds data/delegators.json and adds each scheduled snapshot to data/delegator-history.json.
import { createRequire } from "module";
import fs from "fs";
const require = createRequire(import.meta.url);
require("../config.js");
require("../js/lcd.js");
const D = require("../js/delegator-data.js");

const file = new URL("../data/delegators.json", import.meta.url);
const histFile = new URL("../data/delegator-history.json", import.meta.url);
const read = (f, fallback) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { if (e.code === "ENOENT") return fallback; throw e; } };

const cfg = globalThis.DS_CONFIG;
async function withArchiveFallback(fn) {
  try { return await fn(); }
  catch (e) {
    console.warn("Primary LCDs failed, trying archive LCD:", e.message);
    return fn({ bases: ["https://terra-api.polkachu.com"] });
  }
}
const delegators = await withArchiveFallback(D.fetchDelegations);
const now = new Date();
const generatedAt = now.toISOString();
const t = Math.floor(now.getTime() / 1000);
const prev = read(file, null);
const summary = D.stats(delegators);

let restake;
try {
  restake = { grants: await withArchiveFallback(D.fetchGrants), generatedAt, available: true };
} catch (e) {
  console.warn("REStake grants unavailable:", e.message);
  restake = prev && prev.restake ? { ...prev.restake, stale: true } : { grants: [], generatedAt: null, available: false };
}

const changes = prev && Array.isArray(prev.delegators) ? D.diff(prev.delegators, delegators, prev.generatedAt) : null;
const historyCounts = ((prev && prev.history) || []).filter((p) => p[0] >= t - 90 * D.DAY && p[0] !== t);
historyCounts.push([t, summary.count, summary.total]);

// Keep the count history small: every run for 7 days, one sample per day before that.
const compactCounts = [];
for (let i = 0; i < historyCounts.length; i++) {
  const p = historyCounts[i], n = historyCounts[i + 1];
  if (p[0] < t - 7 * D.DAY && n && Math.floor(n[0] / D.DAY) === Math.floor(p[0] / D.DAY)) continue;
  compactCounts.push(p);
}

const out = {
  generatedAt,
  validator: cfg.validator.operator,
  ...summary,
  delegators,
  restake,
  changes,
  history: compactCounts,
};

const h = read(histFile, null) || D.emptyHistory();
D.addSample(h, t, 1, delegators);
// Every scheduled run is recorded; after 24 hours keep the last sample of each UTC day.
D.compact(h, t - D.DAY);
h.updatedAt = generatedAt;

fs.writeFileSync(histFile, JSON.stringify(h));
fs.writeFileSync(file, JSON.stringify(out));
console.log("delegators", summary.count, "total LUNA", summary.total, "REStake", restake.grants.length);
