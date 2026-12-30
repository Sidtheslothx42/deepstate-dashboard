// One-off daily backfill of per-wallet delegations from the Polkachu archive.
// Starts when the validator first exists, or at the start of the archive, whichever is later.
import { createRequire } from "module";
import fs from "fs";
const require = createRequire(import.meta.url);
require("../config.js");
const D = require("../js/delegator-data.js");
const ARCHIVE = "https://terra-api.polkachu.com";
const V = globalThis.DS_CONFIG.validator.operator;
const file = new URL("../data/delegator-history.json", import.meta.url);

async function retry(fn) {
  for (let i = 0; ; i++) {
    try { return await fn(); }
    catch (e) {
      if (e.status === 404) throw e;
      if (i >= 3) throw e;
      await new Promise((r) => setTimeout(r, 700 * (i + 1)));
    }
  }
}
const cache = new Map();
async function blockTime(h) {
  if (!cache.has(h)) cache.set(h, retry(async () => Math.floor(Date.parse((await D.json(ARCHIVE + "/cosmos/base/tendermint/v1beta1/blocks/" + h)).block.header.time) / 1000)));
  try { return await cache.get(h); } catch (e) { cache.delete(h); throw e; }
}

const latest = await D.json(ARCHIVE + "/cosmos/base/tendermint/v1beta1/blocks/latest");
const H = Number(latest.block.header.height);
const T = Math.floor(Date.parse(latest.block.header.time) / 1000);

// Find the earliest archive block with a binary search over a bounded window.
let unavailable = H - 2_400_000, available = H;
while (available - unavailable > 2000) {
  const mid = Math.floor((available + unavailable) / 2);
  try { await D.json(ARCHIVE + "/cosmos/base/tendermint/v1beta1/blocks/" + mid); available = mid; }
  catch (e) { unavailable = mid; }
}
// Leave a small margin after the approximate archive boundary.
const archiveStart = await blockTime(available);

async function heightAt(target) {
  let h = H - Math.round((T - target) / 5.8);
  let prevH = H, prevT = T;
  for (let i = 0; i < 8; i++) {
    h = Math.max(available, Math.min(H, h));
    const t = await blockTime(h);
    if (Math.abs(t - target) <= 180) break;
    const rate = h !== prevH ? (prevT - t) / (prevH - h) : 5.8;
    const sec = rate > 2 && rate < 20 ? rate : 5.8;
    prevH = h; prevT = t;
    h = h + Math.round((target - t) / sec);
  }
  h = Math.max(available, Math.min(H, h));
  // Keep the sample on or after the requested UTC midnight.
  for (let i = 0; i < 8; i++) {
    const t = await blockTime(h);
    if (t >= target || h >= H) break;
    h = Math.min(H, h + Math.max(1, Math.ceil((target - t) / 5.5)));
  }
  if (await blockTime(h) < target) throw new Error("Could not locate archive block for " + new Date(target * 1000).toISOString());
  return h;
}

let history = D.emptyHistory();
try { history = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) {}

const today = Math.floor(T / D.DAY) * D.DAY;
const days = [];
for (let day = Math.ceil(archiveStart / D.DAY) * D.DAY; day <= today; day += D.DAY) days.push(day);
console.log("archive available from about", new Date(archiveStart * 1000).toISOString(), "candidate days", days.length);

async function sample(day) {
  const h = await heightAt(day);
  const t = await blockTime(h);
  let exists = true;
  try { await retry(() => D.json(ARCHIVE + "/cosmos/staking/v1beta1/validators/" + V, { "x-cosmos-block-height": String(h) })); }
  catch (e) { if (e.status === 404) exists = false; else throw e; }
  if (!exists) return { day, exists: false };
  const list = await retry(() => D.fetchDelegations({ bases: [ARCHIVE], height: h }));
  return { day, exists: true, t, h, list };
}

const results = [];
for (let i = 0; i < days.length; i += 6) {
  const batch = await Promise.all(days.slice(i, i + 6).map(sample));
  results.push(...batch);
  for (const r of batch) if (r.exists) console.log(new Date(r.t * 1000).toISOString(), "h", r.h, "delegators", r.list.length);
}
const found = results.filter((r) => r.exists);
if (!found.length) throw new Error("No archive samples found; history file unchanged");

// Replace only previous backfill samples; preserve scheduled snapshots.
const merged = D.emptyHistory();
history.samples.forEach((s, i) => {
  if (s[1] !== 1) return;
  const list = Object.entries(history.wallets).filter(([, v]) => v[i] != null).map(([address, v]) => ({ address, luna: v[i] }));
  D.addSample(merged, s[0], 1, list);
});
for (const r of found) {
  if (merged.samples.some((s) => s[1] === 1 && s[0] === r.t)) continue;
  D.addSample(merged, r.t, 0, r.list);
}
merged.updatedAt = new Date().toISOString();
merged.backfill = {
  source: ARCHIVE,
  method: "daily archive state via x-cosmos-block-height",
  from: found[0].t,
  to: found[found.length - 1].t,
  days: found.length,
  archiveStart,
};
fs.writeFileSync(file, JSON.stringify(merged));
console.log("wrote", merged.samples.length, "samples,", Object.keys(merged.wallets).length, "wallets");
