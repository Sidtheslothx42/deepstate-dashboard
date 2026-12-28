# DEEPSTATE Monitor

A dark, glanceable dashboard for the **$DEEPSTATE** token on Terra 2.0 (phoenix-1). It reads live data in the browser from public phoenix-1 LCD endpoints and refreshes every 30 seconds. Times are shown in UTC (24-hour format).

Live site: https://sidtheslothx42.github.io/deepstate-dashboard/

## What it shows

- **Key figures:** TVL-weighted DEEPSTATE price in USD (with a small trend line built from readings stored in the viewer's browser), LUNA price, total liquidity across the five pools, headline spread, and the DeepState validator's voting power and rank.
- **Opportunity signal:** uses traded prices (the marginal price a small swap gets in each pool, before fees), the same basis as the liquidity panel. Every pair of pools is checked in both directions, with swap fees, estimated gas (0.0075 LUNA per swap), Astroport's 0.00001 minimum trade size, and LUNA routes through the LUNA/USDC.inj pool. Green when at least one route is profitable after costs (the best route is shown); amber when a traded-price gap beats swap fees but no route is profitable after gas; red when the traded-price gap between tradable pools is 3% or wider and not executable; grey when the gap is within the 0.52% fee floor and no route beats fees. Pools under $1 TVL are left out of the headline gap. The internal price (`price_scale`) gap is shown as secondary information. These thresholds are printed on the page.
- **Price by pool:** each pool's traded price in USD, with the internal price (`price_scale`) shown underneath.
- **Pool depth:** TVL bars (log scale) and stacked reserve bars showing the DEEPSTATE side and the quote side.
- **Spread matrix:** traded-price gaps between every pair of pools, colour-coded with the same rules as the signal.
- **Slippage:** cost of $100, $1k and $10k buys and sells versus the pool's internal price, from on-chain swap simulation (fees and price impact included). "n/a" means the pool cannot fill that trade.
- **Validator:** bonded LUNA, rank, commission, uptime gauge (missed blocks over the 10,000-block signing window), jailed status, delegator count, and an estimated APR.
- **Supply:** current CW20 total supply against the 80,000,000 maximum.

- **Token health:** a 0–100 gauge, the average of four components shown as coloured bars. Price spread scores 100 at or below the 0.52% fee floor and 0 at 5% or more. Depth scores 100 when a $100 buy in the deepest pool costs 1% or less and 0 at 25% or more. Validator scores from uptime (0 at 95% or below, 100 at 100%) and is 0 if jailed. Pool balance is the TVL-weighted share of value on each pool's smaller side, scaled so 50/50 scores 100.
- **Liquidity needed to close the spread:** for each pool against DEEPSTATE/USDC.inj, the TVL at which the best-size round trip becomes profitable after fees, estimated gas and Astroport's minimum trade size. It scales the pool's reserves evenly, keeping its price, and uses a float64 port of the pools' concentrated-liquidity swap math (checked against on-chain simulations). It shows current TVL, required TVL, shortfall and a progress bar, plus a "Best use of next $X" line. Pools under $10 TVL are tagged dust. This is an estimate.
- **How you can help:** three tabs, "New to DEEPSTATE", "Hold DEEPSTATE" and "Provide liquidity". The choice is saved in the viewer's browser only (localStorage). No wallet connection and no address input. New visitors see what the token is, how to verify it, delegating LUNA to the validator, and which pool gives the lowest slippage for a buy. Holders see which pool gives the best price to buy or sell for $10 and $100, plus slippage warnings. Liquidity providers see where extra liquidity helps most, with links to each pool's Astroport provide page. A callout lists profitable routes when the signal is green.
- **Verify it yourself:** the public infrastructure addresses only (token contract, pool contracts, price-source contracts, Astroport factory, validator), each with a copy button and a Mintscan link, plus the GitHub repo and the LCD endpoints used.

If every live query fails, the page falls back to an embedded snapshot and labels it with the snapshot time.


## Visual panels added later

- **Animated health ring:** the 0–100 score as a large ring, with four inner segments for the components. Changes animate, and the ring pulses briefly when the rounded score changes.
- **Pool network:** DEEPSTATE in the centre with the five pools around it. Edge thickness follows pool TVL on a log scale; edge colour is the traded-price gap against DEEPSTATE/USDC.inj, using the signal rules. Hover or tap a node or edge for details.
- **Price history:** swaps reconstructed from on-chain `wasm` swap events, with 24h and 7d views, a line or candle view, and volume bars. Each point is the swap's execution price in USD.
- **Spread heatmap:** the traded-price gap grid, coloured by the signal rules. Numbers appear on hover or tap.
- **Liquidity depth curves:** price impact plus fee against trade size ($1 to $10,000, log scale) for buys and sells, from the pools' concentrated-liquidity math.
- **Live activity:** the latest swaps and liquidity additions/removals across the five pools, newest first. Shows pool, direction, size, execution price and time, with a Mintscan link to the transaction. Trader addresses are never stored or shown.
- **Supply and burns:** total supply since the token was created, with each CW20 burn marked and listed.

### History data

Transaction search uses the public LCD: `/cosmos/tx/v1beta1/txs?query=wasm._contract_address='<contract>'&order_by=ORDER_BY_DESC&limit=100&page=N`. It sends CORS headers, so the browser can call it, but each page is large (about 2 MB) because full transactions are returned. So the full history is prebuilt into `data/history.json` by `scripts/build-history.mjs`, which a GitHub Actions workflow (`.github/workflows/history.yml`) reruns every 30 minutes and commits when it changes. The page loads that small file first (and a localStorage cache), then tops it up with the newest page of transactions for each pool and the token, and repeats the top-up every 30 seconds. The stored records keep only pool, kind, direction, amounts, price, time, height and tx hash.

USD conversion for history: USDC.inj = $1; LUNA = CoinGecko hourly LUNA price at the swap time; ampLUNA = that LUNA price × the current Eris exchange rate; WBTC and PAXG = CoinGecko hourly USD prices. If a historical price is missing, the current price is used.

Burns come from `wasm` events with `action=burn` on the token contract. The check shown on the page compares 80,000,000 minus all burns with the current on-chain supply.

## USD normalisation

| Asset | Source |
|---|---|
| USDC.inj | treated as $1 |
| LUNA | Astroport LUNA/USDC.inj pool `terra1heml6j6ewfmjj845vmhm27a4xt9hfgs67uv8qfsjkyza0auelyksmm6cxv` (CoinGecko fallback) |
| ampLUNA | Eris hub `terra10788fkzah89xrdm27zkj5yvhj9x3494lxawzm5qq3vvxcqz2yzaqyd3enk` exchange rate × LUNA/USD |
| PAXG, WBTC | CoinGecko (CoinPaprika fallback) |

## Code structure

The code is plain HTML/CSS/JS with no build step, split so wallet and transaction features can be added later without reworking the data layer:

| File | Role |
|---|---|
| `config.js` | All addresses, endpoints, trade sizes and signal thresholds in one place. |
| `js/lcd.js` | Read-only LCD client with endpoint fallback and timeouts (`get`, `smart`, `latestBlock`). |
| `js/math.js` | Pure pool math and price normalisation (price_scale decoding, USD conversion, TVL, slippage cost, spreads), the PCL swap-math port, round trips between any two pools, and the liquidity-needed model. |
| `js/data.js` | Data layer: queries pools, simulations, prices and validator stats, computes traded-price routes, the signal, liquidity needs and the health score, and returns one dashboard model. |
| `js/snapshot.js` | Embedded fallback snapshot. |
| `js/ui.js` | Rendering only (cards, charts, gauges, tables). |
| `js/events.js` | Parses swap, liquidity and burn events from tx search results (browser and Node). |
| `js/visuals.js` | Iteration 4 visuals: health ring, network map, price history, depth curves, heatmap, activity feed, supply timeline. |
| `data/history.json` | Prebuilt event history, refreshed by GitHub Actions. |
| `scripts/build-history.mjs` | Builds `data/history.json`. |
| `js/app.js` | Wiring: initial load, 30-second refresh, manual refresh. |

A future wallet module (connect, signing) and transaction module (swaps, liquidity) can sit beside `js/lcd.js` and read addresses from `config.js`; the UI can call them without changing the query or math layers.

## Addresses (verified on phoenix-1, 2026-12-28)

| Item | Address |
|---|---|
| DEEPSTATE token (CW20, 6 decimals) | `terra13lc4xzfmzfgds5zux5pp3zuqf665akrdzwlumnjykrt850n96lvsz5y0wg` |
| DEEPSTATE/USDC.inj pool | `terra1pxcldpxzftuzwgj8pa98dh5qfavx5anfekp6ykezpknrgcs927uq0jjpfe` |
| DEEPSTATE/LUNA pool | `terra10d6n08rxjyv4tjw37set48czzj766zkrc3lpl5gd9qhqv7pdc7zs8lq77c` |
| DEEPSTATE/ampLUNA pool | `terra1r4ytccxwg70607wtujh75c5gz6wmx9lq8wf8xvcwczvutvdu83dqwtqkxt` |
| DEEPSTATE/PAXG pool | `terra1guguht7azrmxluz2fv2jwqjsyhkau8um85gj5svdw6rvrcq2l9rswagzmt` |
| DEEPSTATE/WBTC pool | `terra1c5rnqsrw9wcyfh56jf847xwrmnr4qvnhmttcl7cd9lj7uls459csn92apr` |
| DeepState validator | `terravaloper1re2zywqcy5j9a55mzln0c8wya35qluen2w5vnr` |

## Run locally

```bash
python3 -m http.server 8765
# open http://localhost:8765
node test/check.mjs          # checks the data logic against the live chain
node test/check.mjs --save   # also refreshes js/snapshot.js
```

Read-only: the site never connects a wallet, never asks for an address, and never sends transactions. It lists only public infrastructure addresses, no personal wallets.

## Iteration 9 additions

- **Best trade size:** each route in the Swap route finder and each Profit loops row shows the input size that maximises net profit after fees and gas, found with a log-spaced scan from $0.10 to $100,000 refined by golden-section search, plus a small profit-by-size curve with the optimum marked. Routes use net = output value − input value − gas at current USD prices. When nothing is profitable the row shows the best size and its net, plus the break-even size if the curve crosses zero, otherwise "never profitable".
- **Profit alerts:** opt-in toggle in the Profit loops panel. Uses browser notifications when allowed, otherwise in-page toasts. Fires once when a loop or route turns profitable above a minimum profit in USD, and does not repeat while it stays profitable. Settings are stored in localStorage only. Alerts only work while the tab is open.
- **LP earnings calculator:** pick a pool and a deposit in USD to estimate daily, weekly and yearly fee earnings from that pool's 24h and 7d swap volume, its mid fee and the share the deposit would get. Includes an impermanent-loss curve for DEEPSTATE price moves from −90% to +500% with a slider, and a link to the pool's Astroport provide page. All figures are estimates.
- **Health and spread trend:** each 30-minute history build appends the health score, its four components, headline spread, TVL and price to `data/metrics.json`, keeping about 90 days. The chart has 7d, 30d and All ranges plus zoom and pan, with UTC axis labels.
- **Share snapshot:** a header button draws a branded PNG (octopus, health ring and score, price, headline spread, signal, TVL, UTC timestamp) for download or copying, with a Share on X link.
- **Maintenance:** the workflow uses `actions/checkout@v6` and `actions/setup-node@v6` on Node 24. The cache-busting `?v=` value is a short hash of the CSS and JS files, stamped by `scripts/stamp-version.mjs` in the workflow, so it no longer needs hand bumping.

## Iteration 10 additions

- **Spread fix planner:** for each DEEPSTATE pool, the trade (sell X of an asset into the pool) that brings its traded DEEPSTATE price in line with the deepest pool, found by simulation on the pool's concentrated-liquidity curve. Shows the round-trip result after fees and gas, says whether an arbitrageur profits and whether it is worth it at the current size, draws each pool's gap before and after, and links the matching Astroport swap (no amount parameter).
- **Pool rewards and real APR:** reads the Astroport incentives contract (the factory's `generator_address`) for each pool's LP token. Pools that are not registered show rewards 0%. Fee APR comes from 7-day volume and the mid fee. Fee, rewards and total are shown per pool and added to the LP calculator.
- **Holder distribution:** `scripts/build-holders.mjs` enumerates CW20 holders (`all_accounts` plus balances) into `data/holders.json`, and the page refreshes it live. Shows balance buckets, holder count, top-10 and top-50 concentration, the share held by the Astroport pools versus the rest, and a top-25 table with shortened addresses, copy buttons, Mintscan links, balance and % of supply. Only the five Astroport pools are tagged.
- **Relative price:** DEEPSTATE priced in LUNA, BTC or Gold, backfilled from swap history (direct pool swaps plus other pools converted with the quote asset's USD price) and extended by 30-minute snapshots. Toggle, 7d/30d/All and zoom.
- **Validator trends:** each workflow run records bonded LUNA, delegators, rank, commission and uptime in `data/metrics.json`, charted with ranges and a "collecting since" note.
- **Pair candlesticks:** OHLC per pool from that pool's own swaps, plus 30-minute snapshots for intervals with no swaps (hollow grey). Small multiples plus a big chart with pair tabs, 1h/4h/1d intervals, 24h/7d/30d/All ranges, zoom and pan, a USD / quote-asset toggle, volume bars and a "low activity" badge. Intervals without data are left blank.
