// DeepState dashboard configuration.
// Every address the dashboard reads lives here. All were verified on phoenix-1 on 2026-12-28.
// Future wallet / transaction features should read from this same object.
(function (root) {
  const CONFIG = {
    chainId: "phoenix-1",
    refreshMs: 30000,

    // Public LCD endpoints. Only CORS-enabled endpoints work from a browser.
    // terra-rest.publicnode.com and terra-lcd.publicnode.com send Access-Control-Allow-Origin: *.
    lcds: [
      "https://terra-rest.publicnode.com",
      "https://terra-lcd.publicnode.com",
    ],

    token: {
      symbol: "DEEPSTATE",
      contract: "terra13lc4xzfmzfgds5zux5pp3zuqf665akrdzwlumnjykrt850n96lvsz5y0wg",
      decimals: 6,
      maxSupply: 80000000, // fixed max; minter query returns null
      createdAt: "2026-10-04T13:00:17Z", // contract creation block 23133789
    },

    astroportFactory: "terra14x9fr055x5hvr48hzy2t4q7kvjvfttsvxusa4xsdcy702mnzsvuqprer8r",

    assets: {
      LUNA: { kind: "native", id: "uluna", decimals: 6, usd: "luna" },
      USDC: { kind: "native", id: "ibc/E8481AD838C31D4FC12A504B10F9B4E2F830F8818D2735C2FFC707579B5FA60B", decimals: 6, usd: "fixed", fixedUsd: 1 },
      ampLUNA: { kind: "cw20", id: "terra1ecgazyd0waaj3g7l9cmy5gulhxkps2gmxu9ghducvuypjq68mq2s5lvsct", decimals: 6, usd: "ampluna" },
      PAXG: { kind: "native", id: "ibc/0EF5630576C66968EF0787868CF09FD866FAD131BC148D24A148358A85F0EB62", decimals: 18, usd: "external", coingecko: "pax-gold", paprika: "paxg-pax-gold" },
      WBTC: { kind: "native", id: "ibc/88386AC48152D48B34B082648DF836F975506F0B57DBBFC10A54213B1BF484CB", decimals: 8, usd: "external", coingecko: "wrapped-bitcoin", paprika: "btc-bitcoin" },
    },

    // The five DEEPSTATE pairs, in display order. All are Astroport concentrated-liquidity (PCL) pools.
    pools: [
      { key: "USDC", label: "DEEPSTATE/USDC.inj", quote: "USDC", address: "terra1pxcldpxzftuzwgj8pa98dh5qfavx5anfekp6ykezpknrgcs927uq0jjpfe" },
      { key: "LUNA", label: "DEEPSTATE/LUNA", quote: "LUNA", address: "terra10d6n08rxjyv4tjw37set48czzj766zkrc3lpl5gd9qhqv7pdc7zs8lq77c" },
      { key: "ampLUNA", label: "DEEPSTATE/ampLUNA", quote: "ampLUNA", address: "terra1r4ytccxwg70607wtujh75c5gz6wmx9lq8wf8xvcwczvutvdu83dqwtqkxt" },
      { key: "PAXG", label: "DEEPSTATE/PAXG", quote: "PAXG", address: "terra1guguht7azrmxluz2fv2jwqjsyhkau8um85gj5svdw6rvrcq2l9rswagzmt" },
      { key: "WBTC", label: "DEEPSTATE/WBTC", quote: "WBTC", address: "terra1c5rnqsrw9wcyfh56jf847xwrmnr4qvnhmttcl7cd9lj7uls459csn92apr" },
    ],

    // Reference pools / contracts used only for USD normalisation.
    lunaUsdcPool: "terra1heml6j6ewfmjj845vmhm27a4xt9hfgs67uv8qfsjkyza0auelyksmm6cxv",
    erisHub: "terra10788fkzah89xrdm27zkj5yvhj9x3494lxawzm5qq3vvxcqz2yzaqyd3enk",

    validator: {
      operator: "terravaloper1re2zywqcy5j9a55mzln0c8wya35qluen2w5vnr",
      consensus: "terravalcons1l9lkxjvvnrxeuygekpk932nwkm30quqf273wcy",
    },

    tradeSizesUsd: [100, 1000, 10000],

    // Signal thresholds (also printed on the page).
    signals: {
      feeFloorPct: 0.52,      // two PCL swaps at the 0.26% mid fee
      wideSpreadPct: 3.0,     // at or above this, a gap is flagged as wide / risky
      thinPoolUsd: 50,        // pools below this TVL are treated as thin
      minTradableTvlUsd: 1,   // pools below this are shown but left out of the headline spread
      dustTvlUsd: 10,         // pools below this TVL get a "dust" tag
      gasLunaPerSwap: 0.0075, // estimate; a 3-swap arb cycle is ~0.0225 LUNA
    },

    // Token health score components (each 0-100, overall = simple average).
    health: {
      spreadZeroPct: 5,   // headline spread at which the spread component scores 0
      slipFullPct: 1,     // $100-buy cost at or below which depth scores 100
      slipZeroPct: 25,    // $100-buy cost at which depth scores 0
      uptimeZeroPct: 95,  // validator uptime at which the validator component scores 0
    },

    links: {
      astroportProvide: "https://app.astroport.fi/pools/",  // + pool address + "/provide"
      mintscanAddress: "https://www.mintscan.io/terra/address/",
      mintscanValidator: "https://www.mintscan.io/terra/validators/",
      repo: "https://github.com/Sidtheslothx42/deepstate-dashboard",
    },
  };

  if (typeof module !== "undefined" && module.exports) module.exports = CONFIG;
  root.DS_CONFIG = CONFIG;
})(typeof globalThis !== "undefined" ? globalThis : this);
