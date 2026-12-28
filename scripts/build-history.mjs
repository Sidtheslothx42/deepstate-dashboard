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
const quoteHistory = await E.fetchQuoteHistory(8);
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
