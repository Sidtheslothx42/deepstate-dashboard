// Builds data/holders.json: DEEPSTATE holder distribution.
// Enumerates CW20 holders with all_accounts and reads each balance. Stores aggregate buckets,
// concentration stats and the top holders (address, balance, share, pool tag for the five Astroport pools).
// Run: node scripts/build-holders.mjs   (also run by the scheduled GitHub Actions workflow)
import { createRequire } from "module";
import fs from "fs";
const require = createRequire(import.meta.url);
require("../config.js");
require("../js/lcd.js");
const cfg = globalThis.DS_CONFIG;
const LCD = globalThis.DS_LCD;
const token = cfg.token.contract;
const dec = Math.pow(10, cfg.token.decimals);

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
const info = await LCD.smart(token, { token_info: {} });
const supply = Number(info.total_supply) / dec;

const poolByAddr = Object.fromEntries(cfg.pools.map((p) => [p.address, p.label]));
const holders = [];
for (const a of unique) {
  const b = await LCD.smart(token, { balance: { address: a } });
  const bal = Number(b.balance) / dec;
  if (bal > 0) holders.push({ address: a, balance: bal, pool: poolByAddr[a] || null });
}
holders.sort((a, b) => b.balance - a.balance);

const BUCKETS = [
  ["<1k", 0, 1e3], ["1k–10k", 1e3, 1e4], ["10k–100k", 1e4, 1e5], ["100k–1M", 1e5, 1e6], ["1M–10M", 1e6, 1e7], [">10M", 1e7, Infinity],
];
const buckets = BUCKETS.map(([label, lo, hi]) => {
  const inB = holders.filter((h) => h.balance >= lo && h.balance < hi);
  const bal = inB.reduce((s, h) => s + h.balance, 0);
  return { label, holders: inB.length, balance: Math.round(bal * 1e6) / 1e6, pct: supply ? (bal / supply) * 100 : 0 };
});
const topShare = (n) => (supply ? (holders.slice(0, n).reduce((s, h) => s + h.balance, 0) / supply) * 100 : null);
const poolHeld = holders.filter((h) => h.pool).reduce((s, h) => s + h.balance, 0);
const held = holders.reduce((s, h) => s + h.balance, 0);

const out = {
  generatedAt: new Date().toISOString(),
  supply,
  accountsListed: unique.length,
  holderCount: holders.length,
  zeroBalanceAccounts: unique.length - holders.length,
  top10Pct: topShare(10),
  top50Pct: topShare(50),
  poolHeld,
  poolHeldPct: supply ? (poolHeld / supply) * 100 : null,
  restHeld: held - poolHeld,
  restHeldPct: supply ? ((held - poolHeld) / supply) * 100 : null,
  buckets,
  top: holders.slice(0, 25).map((h, i) => ({ rank: i + 1, address: h.address, balance: h.balance, pct: supply ? (h.balance / supply) * 100 : null, pool: h.pool })),
};
fs.writeFileSync(new URL("../data/holders.json", import.meta.url), JSON.stringify(out));
console.log("holders", out.holderCount, "of", out.accountsListed, "accounts; top10", out.top10Pct?.toFixed(2), "top50", out.top50Pct?.toFixed(2), "pools", out.poolHeldPct?.toFixed(2));
