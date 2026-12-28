// Node check of the data logic against live phoenix-1 endpoints.
import { createRequire } from "module";
const require = createRequire(import.meta.url);
require("../config.js");
require("../js/lcd.js");
const M = require("../js/math.js");
const D = require("../js/data.js");

// Unit checks on pure math
const assert = (c, m) => { if (!c) { console.error("FAIL", m); process.exitCode = 1; } else console.log("ok  ", m); };
assert(Math.abs(M.deepstateInQuote(5268.220373502470305629) - 0.0001898174) < 1e-10, "price_scale -> DEEPSTATE price");
assert(Math.abs(M.spreadPct(0.0002, 0.0001) - 100) < 1e-9, "spread pct");
assert(Math.abs(M.buyCostPct(10, 5268.220373502470305629 * 10 * 0.99, 5268.220373502470305629) - 1) < 1e-9, "buy cost pct");

const t0 = Date.now();
const model = await D.loadModel();
console.log("loaded in", Date.now() - t0, "ms; block", model.block.height, "lcd", model.lcd);
console.log("LUNA USD", model.lunaUsd, model.lunaUsdSource, "amp rate", model.ampRate, "external", JSON.stringify(model.external));
console.log("ref price", model.refPrice, "TVL", model.totalTvl, "supply", model.supply, "mcap", model.marketCapUsd);
for (const p of model.pools) {
  console.log(p.label, "price", p.priceUsd, "in quote", p.priceInQuote, "DS", p.deepstate, p.quote, p.quoteAmount, "TVL", p.tvlUsd, "slip", JSON.stringify((p.slippage || []).map((s) => [s.usd, s.buyPct && +s.buyPct.toFixed(2), s.sellPct && +s.sellPct.toFixed(2)])), p.error || "");
}
console.log("headline", model.headline && [model.headline.low.key, model.headline.high.key, model.headline.pct]);
console.log("all spread", model.allSpread && model.allSpread.pct);
console.log("arb", JSON.stringify(model.arb));
console.log("signal", JSON.stringify(model.signal));
console.log("validator", JSON.stringify(model.validator));
if (process.argv.includes("--save")) {
  const fs = await import("fs");
  const clean = JSON.parse(JSON.stringify(model));
  clean.source = "snapshot";
  clean.snapshotAt = model.fetchedAt;
  for (const p of clean.pools) { delete p.deepstateInfo; delete p.quoteInfo; }
  fs.writeFileSync(new URL("../js/snapshot.js", import.meta.url), "// Embedded fallback snapshot, used only if every live query fails.\nwindow.DS_SNAPSHOT = " + JSON.stringify(clean, null, 1) + ";\n");
  console.log("snapshot saved");
}
console.log("liquidity", JSON.stringify(model.liquidity, null, 1));
console.log("health", JSON.stringify(model.health, null, 1));
