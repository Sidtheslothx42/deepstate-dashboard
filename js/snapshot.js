// Embedded fallback snapshot, used only if every live query fails.
window.DS_SNAPSHOT = {
 "source": "snapshot",
 "fetchedAt": "2026-12-28T04:59:09.746Z",
 "block": {
  "height": 24398700,
  "time": "2026-12-28T04:58:58.341392588Z"
 },
 "lcd": "https://terra-rest.publicnode.com",
 "lunaUsd": 0.027298708951019914,
 "lunaUsdSource": "Astroport LUNA/USDC.inj pool",
 "ampRate": 2.554347470884875,
 "external": {
  "values": {
   "wrapped-bitcoin": 48357,
   "pax-gold": 3589.71,
   "terra-luna-2": 0.02685344
  },
  "source": "CoinGecko",
  "updated": "2026-12-28T04:58:50.000Z"
 },
 "refPrice": 0.00019069803237373368,
 "pools": [
  {
   "key": "USDC",
   "label": "DEEPSTATE/USDC.inj",
   "quote": "USDC",
   "address": "terra1pxcldpxzftuzwgj8pa98dh5qfavx5anfekp6ykezpknrgcs927uq0jjpfe",
   "quoteDecimals": 6,
   "deepstate": 6437460.835194,
   "quoteAmount": 1286.421415,
   "priceScale": 5242.352136428973,
   "midFee": 0.0026,
   "outFee": 0.0045,
   "pairType": "concentrated",
   "priceInQuote": 0.00019075406877974206,
   "quoteUsd": 1,
   "priceUsd": 0.00019075406877974206,
   "tvlUsd": 2514.393261923492,
   "pclParams": {
    "priceScale": 5242.352136428973,
    "midFee": 0.0026,
    "outFee": 0.0045,
    "amp": 10,
    "gamma": 0.000145,
    "feeGamma": 0.00023
   },
   "slippage": [
    {
     "usd": 100,
     "buyPct": 10.60081610194028,
     "sellPct": 2.920706999833833
    },
    {
     "usd": 1000,
     "buyPct": 46.19685602391973,
     "sellPct": 42.18507539998928
    },
    {
     "usd": 10000,
     "buyPct": 89.14953007813449,
     "sellPct": 88.57486044999985
    }
   ],
   "tradedUsd": 0.00019544359791287248
  },
  {
   "key": "LUNA",
   "label": "DEEPSTATE/LUNA",
   "quote": "LUNA",
   "address": "terra10d6n08rxjyv4tjw37set48czzj766zkrc3lpl5gd9qhqv7pdc7zs8lq77c",
   "quoteDecimals": 6,
   "deepstate": 266336.844699,
   "quoteAmount": 1945.207143,
   "priceScale": 145.2128467801326,
   "midFee": 0.0026,
   "outFee": 0.0045,
   "pairType": "concentrated",
   "priceInQuote": 0.0068864430535826105,
   "quoteUsd": 0.027298708951019914,
   "priceUsd": 0.0001879910046275245,
   "tvlUsd": 103.17057465049197,
   "pclParams": {
    "priceScale": 145.2128467801326,
    "midFee": 0.0026,
    "outFee": 0.0045,
    "amp": 10,
    "gamma": 0.000145,
    "feeGamma": 0.00023
   },
   "slippage": [
    {
     "usd": 100,
     "buyPct": 67.31260683769742,
     "sellPct": 64.64218521960045
    },
    {
     "usd": 1000,
     "buyPct": 95.26216326576284,
     "sellPct": 94.96097393893447
    },
    {
     "usd": 10000,
     "buyPct": 99.50408567411885,
     "sellPct": 99.47389579204795
    }
   ],
   "tradedUsd": 0.0001952431098008954
  },
  {
   "key": "ampLUNA",
   "label": "DEEPSTATE/ampLUNA",
   "quote": "ampLUNA",
   "address": "terra1r4ytccxwg70607wtujh75c5gz6wmx9lq8wf8xvcwczvutvdu83dqwtqkxt",
   "quoteDecimals": 6,
   "deepstate": 52621.843818,
   "quoteAmount": 150.778058,
   "priceScale": 353.0179131078018,
   "midFee": 0.0026,
   "outFee": 0.0045,
   "pairType": "concentrated",
   "priceInQuote": 0.0028327174425696296,
   "quoteUsd": 0.06973038816746002,
   "priceUsd": 0.00019752648683911493,
   "tvlUsd": 20.90802045184194,
   "pclParams": {
    "priceScale": 353.0179131078018,
    "midFee": 0.0026,
    "outFee": 0.0045,
    "amp": 10,
    "gamma": 0.000145,
    "feeGamma": 0.00023
   },
   "slippage": [
    {
     "usd": 100,
     "buyPct": 90.6220307450671,
     "sellPct": 90.50402132440104
    },
    {
     "usd": 1000,
     "buyPct": 98.97566043105654,
     "sellPct": 98.96375504750837
    },
    {
     "usd": 10000,
     "buyPct": 99.89662652770468,
     "sellPct": 99.89543586545658
    }
   ],
   "tradedUsd": 0.00019721551428841284
  },
  {
   "key": "PAXG",
   "label": "DEEPSTATE/PAXG",
   "quote": "PAXG",
   "address": "terra1guguht7azrmxluz2fv2jwqjsyhkau8um85gj5svdw6rvrcq2l9rswagzmt",
   "quoteDecimals": 18,
   "deepstate": 6069.368803,
   "quoteAmount": 0.000319223228242298,
   "priceScale": 19012104.390193705,
   "midFee": 0.0026,
   "outFee": 0.0045,
   "pairType": "concentrated",
   "priceInQuote": 5.2598070128196446e-8,
   "quoteUsd": 3589.71,
   "priceUsd": 0.00018881181831988805,
   "tvlUsd": 2.2918873744020924,
   "pclParams": {
    "priceScale": 19012104.390193705,
    "midFee": 0.0026,
    "outFee": 0.0045,
    "amp": 10,
    "gamma": 0.000145,
    "feeGamma": 0.00023
   },
   "slippage": [
    {
     "usd": 100,
     "buyPct": 98.87169106248633,
     "sellPct": 98.87174057735979
    },
    {
     "usd": 1000,
     "buyPct": 99.88604029836135,
     "sellPct": 99.88604525046398
    },
    {
     "usd": 10000,
     "buyPct": 99.98859299898524,
     "sellPct": 99.98859349419725
    }
   ],
   "tradedUsd": 0.00018832051824313099
  },
  {
   "key": "WBTC",
   "label": "DEEPSTATE/WBTC",
   "quote": "WBTC",
   "address": "terra1c5rnqsrw9wcyfh56jf847xwrmnr4qvnhmttcl7cd9lj7uls459csn92apr",
   "quoteDecimals": 8,
   "deepstate": 17.850446,
   "quoteAmount": 7e-8,
   "priceScale": 265862049.1536757,
   "midFee": 0.0026,
   "outFee": 0.0045,
   "pairType": "concentrated",
   "priceInQuote": 3.761349177828581e-9,
   "quoteUsd": 48357,
   "priceUsd": 0.00018188756219225668,
   "tvlUsd": 0.00663176410698452,
   "pclParams": {
    "priceScale": 265862049.1536757,
    "midFee": 0.0026,
    "outFee": 0.0045,
    "amp": 10,
    "gamma": 0.000145,
    "feeGamma": 0.00023
   },
   "slippage": [
    {
     "usd": 100,
     "buyPct": 99.99676791782333,
     "sellPct": null
    },
    {
     "usd": 1000,
     "buyPct": 99.99967678412824,
     "sellPct": null
    },
    {
     "usd": 10000,
     "buyPct": 99.99996767836686,
     "sellPct": null
    }
   ],
   "tradedUsd": 0.0001853980199437533
  }
 ],
 "totalTvl": 2640.770376164335,
 "internalHeadline": {
  "low": {
   "key": "LUNA",
   "label": "DEEPSTATE/LUNA",
   "quote": "LUNA",
   "address": "terra10d6n08rxjyv4tjw37set48czzj766zkrc3lpl5gd9qhqv7pdc7zs8lq77c",
   "quoteDecimals": 6,
   "deepstate": 266336.844699,
   "quoteAmount": 1945.207143,
   "priceScale": 145.2128467801326,
   "midFee": 0.0026,
   "outFee": 0.0045,
   "pairType": "concentrated",
   "priceInQuote": 0.0068864430535826105,
   "quoteUsd": 0.027298708951019914,
   "priceUsd": 0.0001879910046275245,
   "tvlUsd": 103.17057465049197,
   "deepstateInfo": {
    "token": {
     "contract_addr": "terra13lc4xzfmzfgds5zux5pp3zuqf665akrdzwlumnjykrt850n96lvsz5y0wg"
    }
   },
   "quoteInfo": {
    "native_token": {
     "denom": "uluna"
    }
   },
   "pclParams": {
    "priceScale": 145.2128467801326,
    "midFee": 0.0026,
    "outFee": 0.0045,
    "amp": 10,
    "gamma": 0.000145,
    "feeGamma": 0.00023
   },
   "slippage": [
    {
     "usd": 100,
     "buyPct": 67.31260683769742,
     "sellPct": 64.64218521960045
    },
    {
     "usd": 1000,
     "buyPct": 95.26216326576284,
     "sellPct": 94.96097393893447
    },
    {
     "usd": 10000,
     "buyPct": 99.50408567411885,
     "sellPct": 99.47389579204795
    }
   ],
   "tradedUsd": 0.0001952431098008954
  },
  "high": {
   "key": "ampLUNA",
   "label": "DEEPSTATE/ampLUNA",
   "quote": "ampLUNA",
   "address": "terra1r4ytccxwg70607wtujh75c5gz6wmx9lq8wf8xvcwczvutvdu83dqwtqkxt",
   "quoteDecimals": 6,
   "deepstate": 52621.843818,
   "quoteAmount": 150.778058,
   "priceScale": 353.0179131078018,
   "midFee": 0.0026,
   "outFee": 0.0045,
   "pairType": "concentrated",
   "priceInQuote": 0.0028327174425696296,
   "quoteUsd": 0.06973038816746002,
   "priceUsd": 0.00019752648683911493,
   "tvlUsd": 20.90802045184194,
   "deepstateInfo": {
    "token": {
     "contract_addr": "terra13lc4xzfmzfgds5zux5pp3zuqf665akrdzwlumnjykrt850n96lvsz5y0wg"
    }
   },
   "quoteInfo": {
    "token": {
     "contract_addr": "terra1ecgazyd0waaj3g7l9cmy5gulhxkps2gmxu9ghducvuypjq68mq2s5lvsct"
    }
   },
   "pclParams": {
    "priceScale": 353.0179131078018,
    "midFee": 0.0026,
    "outFee": 0.0045,
    "amp": 10,
    "gamma": 0.000145,
    "feeGamma": 0.00023
   },
   "slippage": [
    {
     "usd": 100,
     "buyPct": 90.6220307450671,
     "sellPct": 90.50402132440104
    },
    {
     "usd": 1000,
     "buyPct": 98.97566043105654,
     "sellPct": 98.96375504750837
    },
    {
     "usd": 10000,
     "buyPct": 99.89662652770468,
     "sellPct": 99.89543586545658
    }
   ],
   "tradedUsd": 0.00019721551428841284
  },
  "pct": 5.072307704554024
 },
 "internalAllSpread": {
  "low": {
   "key": "WBTC",
   "label": "DEEPSTATE/WBTC",
   "quote": "WBTC",
   "address": "terra1c5rnqsrw9wcyfh56jf847xwrmnr4qvnhmttcl7cd9lj7uls459csn92apr",
   "quoteDecimals": 8,
   "deepstate": 17.850446,
   "quoteAmount": 7e-8,
   "priceScale": 265862049.1536757,
   "midFee": 0.0026,
   "outFee": 0.0045,
   "pairType": "concentrated",
   "priceInQuote": 3.761349177828581e-9,
   "quoteUsd": 48357,
   "priceUsd": 0.00018188756219225668,
   "tvlUsd": 0.00663176410698452,
   "deepstateInfo": {
    "token": {
     "contract_addr": "terra13lc4xzfmzfgds5zux5pp3zuqf665akrdzwlumnjykrt850n96lvsz5y0wg"
    }
   },
   "quoteInfo": {
    "native_token": {
     "denom": "ibc/88386AC48152D48B34B082648DF836F975506F0B57DBBFC10A54213B1BF484CB"
    }
   },
   "pclParams": {
    "priceScale": 265862049.1536757,
    "midFee": 0.0026,
    "outFee": 0.0045,
    "amp": 10,
    "gamma": 0.000145,
    "feeGamma": 0.00023
   },
   "slippage": [
    {
     "usd": 100,
     "buyPct": 99.99676791782333,
     "sellPct": null
    },
    {
     "usd": 1000,
     "buyPct": 99.99967678412824,
     "sellPct": null
    },
    {
     "usd": 10000,
     "buyPct": 99.99996767836686,
     "sellPct": null
    }
   ],
   "tradedUsd": 0.0001853980199437533
  },
  "high": {
   "key": "ampLUNA",
   "label": "DEEPSTATE/ampLUNA",
   "quote": "ampLUNA",
   "address": "terra1r4ytccxwg70607wtujh75c5gz6wmx9lq8wf8xvcwczvutvdu83dqwtqkxt",
   "quoteDecimals": 6,
   "deepstate": 52621.843818,
   "quoteAmount": 150.778058,
   "priceScale": 353.0179131078018,
   "midFee": 0.0026,
   "outFee": 0.0045,
   "pairType": "concentrated",
   "priceInQuote": 0.0028327174425696296,
   "quoteUsd": 0.06973038816746002,
   "priceUsd": 0.00019752648683911493,
   "tvlUsd": 20.90802045184194,
   "deepstateInfo": {
    "token": {
     "contract_addr": "terra13lc4xzfmzfgds5zux5pp3zuqf665akrdzwlumnjykrt850n96lvsz5y0wg"
    }
   },
   "quoteInfo": {
    "token": {
     "contract_addr": "terra1ecgazyd0waaj3g7l9cmy5gulhxkps2gmxu9ghducvuypjq68mq2s5lvsct"
    }
   },
   "pclParams": {
    "priceScale": 353.0179131078018,
    "midFee": 0.0026,
    "outFee": 0.0045,
    "amp": 10,
    "gamma": 0.000145,
    "feeGamma": 0.00023
   },
   "slippage": [
    {
     "usd": 100,
     "buyPct": 90.6220307450671,
     "sellPct": 90.50402132440104
    },
    {
     "usd": 1000,
     "buyPct": 98.97566043105654,
     "sellPct": 98.96375504750837
    },
    {
     "usd": 10000,
     "buyPct": 99.89662652770468,
     "sellPct": 99.89543586545658
    }
   ],
   "tradedUsd": 0.00019721551428841284
  },
  "pct": 8.59812757857943
 },
 "supply": 79975697.12736,
 "maxSupply": 80000000,
 "marketCapUsd": 15251.208079905216,
 "validator": {
  "rank": 84,
  "bondedCount": 100,
  "moniker": "DEEPSTATE",
  "tokensLuna": 481566.409758,
  "jailed": false,
  "status": "BOND_STATUS_BONDED",
  "commission": 0.05,
  "maxCommission": 0.2,
  "missedBlocks": 4,
  "tombstoned": false,
  "signedWindow": 10000,
  "uptimePct": 99.96000000000001,
  "bondedPoolLuna": 284102435.627589,
  "inflation": 0.07,
  "delegators": 40,
  "sharePct": 0.16950449885943722,
  "bondedRatio": 0.21853275835067915,
  "aprGrossEst": 0.3203181094143841,
  "aprNetEst": 0.30430220394366486
 },
 "liquidity": {
  "reference": "DEEPSTATE/USDC.inj",
  "rows": [
   {
    "key": "USDC",
    "label": "DEEPSTATE/USDC.inj",
    "quote": "USDC",
    "address": "terra1pxcldpxzftuzwgj8pa98dh5qfavx5anfekp6ykezpknrgcs927uq0jjpfe",
    "currentTvl": 2514.393261923492,
    "dust": false,
    "status": "reference"
   },
   {
    "key": "LUNA",
    "label": "DEEPSTATE/LUNA",
    "quote": "LUNA",
    "address": "terra10d6n08rxjyv4tjw37set48czzj766zkrc3lpl5gd9qhqv7pdc7zs8lq77c",
    "currentTvl": 103.17057465049197,
    "dust": false,
    "status": "needed",
    "bestNowNetUsd": -0.0005260752165874877,
    "requiredTvl": 939.8317534939763,
    "shortfall": 836.6611788434843,
    "progress": 0.1097755787319791,
    "direction": "Buy DEEPSTATE in DEEPSTATE/LUNA, sell in DEEPSTATE/USDC.inj"
   },
   {
    "key": "ampLUNA",
    "label": "DEEPSTATE/ampLUNA",
    "quote": "ampLUNA",
    "address": "terra1r4ytccxwg70607wtujh75c5gz6wmx9lq8wf8xvcwczvutvdu83dqwtqkxt",
    "currentTvl": 20.90802045184194,
    "dust": false,
    "status": "needed",
    "bestNowNetUsd": -0.0002702423207622836,
    "requiredTvl": 72.0334654386452,
    "shortfall": 51.12544498680326,
    "progress": 0.2902542634110868,
    "direction": "Buy DEEPSTATE in DEEPSTATE/USDC.inj, sell in DEEPSTATE/ampLUNA"
   },
   {
    "key": "PAXG",
    "label": "DEEPSTATE/PAXG",
    "quote": "PAXG",
    "address": "terra1guguht7azrmxluz2fv2jwqjsyhkau8um85gj5svdw6rvrcq2l9rswagzmt",
    "currentTvl": 2.2918873744020924,
    "dust": true,
    "status": "already",
    "bestNowNetUsd": 0.00007837533243656107,
    "requiredTvl": 2.2918873744020924,
    "shortfall": 0,
    "progress": 1,
    "direction": "Buy DEEPSTATE in DEEPSTATE/PAXG, sell in DEEPSTATE/USDC.inj",
    "bestSizeUsd": 0.03651741272548377,
    "bestNetUsd": 0.00007837533243656107
   },
   {
    "key": "WBTC",
    "label": "DEEPSTATE/WBTC",
    "quote": "WBTC",
    "address": "terra1c5rnqsrw9wcyfh56jf847xwrmnr4qvnhmttcl7cd9lj7uls459csn92apr",
    "currentTvl": 0.00663176410698452,
    "dust": true,
    "status": "needed",
    "bestNowNetUsd": -0.48393162088307506,
    "requiredTvl": 23.761291822124164,
    "shortfall": 23.75466005801718,
    "progress": 0.00027909947643543846,
    "direction": "Buy DEEPSTATE in DEEPSTATE/WBTC, sell in DEEPSTATE/USDC.inj"
   }
  ],
  "bestUse": {
   "key": "WBTC",
   "label": "DEEPSTATE/WBTC",
   "quote": "WBTC",
   "address": "terra1c5rnqsrw9wcyfh56jf847xwrmnr4qvnhmttcl7cd9lj7uls459csn92apr",
   "currentTvl": 0.00663176410698452,
   "dust": true,
   "status": "needed",
   "bestNowNetUsd": -0.48393162088307506,
   "requiredTvl": 23.761291822124164,
   "shortfall": 23.75466005801718,
   "progress": 0.00027909947643543846,
   "direction": "Buy DEEPSTATE in DEEPSTATE/WBTC, sell in DEEPSTATE/USDC.inj"
  },
  "alreadyArbable": [
   {
    "key": "PAXG",
    "label": "DEEPSTATE/PAXG",
    "direction": "Buy DEEPSTATE in DEEPSTATE/PAXG, sell in DEEPSTATE/USDC.inj",
    "sizeUsd": 0.03651741272548377,
    "netUsd": 0.00007837533243656107
   }
  ]
 },
 "routes": {
  "traded": {
   "USDC": 0.00019544359791287248,
   "LUNA": 0.0001952431098008954,
   "ampLUNA": 0.00019721551428841284,
   "PAXG": 0.00018832051824313099,
   "WBTC": 0.0001853980199437533
  },
  "pairs": {
   "USDC|LUNA": {
    "a": "USDC",
    "b": "LUNA",
    "gapPct": 0.10268639553094872,
    "route": {
     "net": -0.0005260752165874877,
     "sizeUsd": 0.06493816315762113,
     "gross": 0.00008814573481046029,
     "swaps": 3,
     "gasUsd": 0.000614220951397948,
     "bestGross": 0.00008814573481046029,
     "bestGrossSizeUsd": 0.06493816315762113,
     "buyKey": "LUNA",
     "sellKey": "USDC",
     "buyLabel": "DEEPSTATE/LUNA",
     "sellLabel": "DEEPSTATE/USDC.inj",
     "bestGrossEither": 0.00008814573481046029
    },
    "level": "amber"
   },
   "USDC|ampLUNA": {
    "a": "USDC",
    "b": "ampLUNA",
    "gapPct": 0.9066126465448354,
    "route": {
     "net": -0.0002702423207622836,
     "sizeUsd": 0.1,
     "gross": 0.00013923831350301508,
     "swaps": 2,
     "gasUsd": 0.0004094806342652987,
     "bestGross": 0.00013923831350301508,
     "bestGrossSizeUsd": 0.1,
     "buyKey": "USDC",
     "sellKey": "ampLUNA",
     "buyLabel": "DEEPSTATE/USDC.inj",
     "sellLabel": "DEEPSTATE/ampLUNA",
     "bestGrossEither": 0.00013923831350301508
    },
    "level": "amber"
   },
   "USDC|PAXG": {
    "a": "USDC",
    "b": "PAXG",
    "gapPct": 3.7824235703011633,
    "route": {
     "net": 0.00007837533243656107,
     "sizeUsd": 0.03651741272548377,
     "gross": 0.00048785596670185977,
     "swaps": 2,
     "gasUsd": 0.0004094806342652987,
     "bestGross": 0.00048785596670185977,
     "bestGrossSizeUsd": 0.03651741272548377,
     "buyKey": "PAXG",
     "sellKey": "USDC",
     "buyLabel": "DEEPSTATE/PAXG",
     "sellLabel": "DEEPSTATE/USDC.inj",
     "bestGrossEither": 0.00048785596670185977
    },
    "level": "green"
   },
   "USDC|WBTC": {
    "a": "USDC",
    "b": "WBTC",
    "gapPct": 5.418384712073432,
    "route": {
     "net": -0.48393162088307506,
     "sizeUsd": 0.4869675251658631,
     "gross": -0.48352214024880974,
     "swaps": 2,
     "gasUsd": 0.0004094806342652987,
     "bestGross": -0.48352214024880974,
     "bestGrossSizeUsd": 0.4869675251658631,
     "buyKey": "WBTC",
     "sellKey": "USDC",
     "buyLabel": "DEEPSTATE/WBTC",
     "sellLabel": "DEEPSTATE/USDC.inj",
     "bestGrossEither": -0.48352214024880974
    },
    "level": "red"
   },
   "LUNA|ampLUNA": {
    "a": "LUNA",
    "b": "ampLUNA",
    "gapPct": 1.0102300099239736,
    "route": {
     "net": 0.0006043042140912002,
     "sizeUsd": 0.1539926526059492,
     "gross": 0.0012185251654891482,
     "swaps": 3,
     "gasUsd": 0.000614220951397948,
     "bestGross": 0.0012185251654891482,
     "bestGrossSizeUsd": 0.1539926526059492,
     "buyKey": "LUNA",
     "sellKey": "ampLUNA",
     "buyLabel": "DEEPSTATE/LUNA",
     "sellLabel": "DEEPSTATE/ampLUNA",
     "bestGrossEither": 0.0012185251654891482
    },
    "level": "green"
   },
   "LUNA|PAXG": {
    "a": "LUNA",
    "b": "PAXG",
    "gapPct": 3.6759624614175035,
    "route": {
     "net": -0.0008253105899139565,
     "sizeUsd": 0.03651741272548377,
     "gross": -0.00021108963851600854,
     "swaps": 3,
     "gasUsd": 0.000614220951397948,
     "bestGross": -0.00021108963851600854,
     "bestGrossSizeUsd": 0.03651741272548377,
     "buyKey": "PAXG",
     "sellKey": "LUNA",
     "buyLabel": "DEEPSTATE/PAXG",
     "sellLabel": "DEEPSTATE/LUNA",
     "bestGrossEither": -0.00021108963851600854
    },
    "level": "red"
   },
   "LUNA|WBTC": {
    "a": "LUNA",
    "b": "WBTC",
    "gapPct": 5.310245416929993,
    "route": {
     "net": -0.4841991840898305,
     "sizeUsd": 0.4869675251658631,
     "gross": -0.4835849631384325,
     "swaps": 3,
     "gasUsd": 0.000614220951397948,
     "bestGross": -0.4835849631384325,
     "bestGrossSizeUsd": 0.4869675251658631,
     "buyKey": "WBTC",
     "sellKey": "LUNA",
     "buyLabel": "DEEPSTATE/WBTC",
     "sellLabel": "DEEPSTATE/LUNA",
     "bestGrossEither": -0.4835849631384325
    },
    "level": "red"
   },
   "ampLUNA|PAXG": {
    "a": "ampLUNA",
    "b": "PAXG",
    "gapPct": 4.723328147280248,
    "route": {
     "net": 0.0004460718395581981,
     "sizeUsd": 0.03651741272548377,
     "gross": 0.0008555524738234968,
     "swaps": 2,
     "gasUsd": 0.0004094806342652987,
     "bestGross": 0.0008555524738234968,
     "bestGrossSizeUsd": 0.03651741272548377,
     "buyKey": "PAXG",
     "sellKey": "ampLUNA",
     "buyLabel": "DEEPSTATE/PAXG",
     "sellLabel": "DEEPSTATE/ampLUNA",
     "bestGrossEither": 0.0008555524738234968
    },
    "level": "green"
   },
   "ampLUNA|WBTC": {
    "a": "ampLUNA",
    "b": "WBTC",
    "gapPct": 6.374121119656384,
    "route": {
     "net": -0.4838966679499247,
     "sizeUsd": 0.4869675251658631,
     "gross": -0.4834871873156594,
     "swaps": 2,
     "gasUsd": 0.0004094806342652987,
     "bestGross": -0.4834871873156594,
     "bestGrossSizeUsd": 0.4869675251658631,
     "buyKey": "WBTC",
     "sellKey": "ampLUNA",
     "buyLabel": "DEEPSTATE/WBTC",
     "sellLabel": "DEEPSTATE/ampLUNA",
     "bestGrossEither": -0.4834871873156594
    },
    "level": "red"
   },
   "PAXG|WBTC": {
    "a": "PAXG",
    "b": "WBTC",
    "gapPct": 1.5763373849754903,
    "route": null,
    "level": "amber"
   }
  },
  "routes": [
   {
    "net": 0.0006043042140912002,
    "sizeUsd": 0.1539926526059492,
    "gross": 0.0012185251654891482,
    "swaps": 3,
    "gasUsd": 0.000614220951397948,
    "bestGross": 0.0012185251654891482,
    "bestGrossSizeUsd": 0.1539926526059492,
    "buyKey": "LUNA",
    "sellKey": "ampLUNA",
    "buyLabel": "DEEPSTATE/LUNA",
    "sellLabel": "DEEPSTATE/ampLUNA",
    "bestGrossEither": 0.0012185251654891482,
    "gapPct": 1.0102300099239736,
    "pair": [
     "LUNA",
     "ampLUNA"
    ]
   },
   {
    "net": 0.0004460718395581981,
    "sizeUsd": 0.03651741272548377,
    "gross": 0.0008555524738234968,
    "swaps": 2,
    "gasUsd": 0.0004094806342652987,
    "bestGross": 0.0008555524738234968,
    "bestGrossSizeUsd": 0.03651741272548377,
    "buyKey": "PAXG",
    "sellKey": "ampLUNA",
    "buyLabel": "DEEPSTATE/PAXG",
    "sellLabel": "DEEPSTATE/ampLUNA",
    "bestGrossEither": 0.0008555524738234968,
    "gapPct": 4.723328147280248,
    "pair": [
     "ampLUNA",
     "PAXG"
    ]
   },
   {
    "net": 0.00007837533243656107,
    "sizeUsd": 0.03651741272548377,
    "gross": 0.00048785596670185977,
    "swaps": 2,
    "gasUsd": 0.0004094806342652987,
    "bestGross": 0.00048785596670185977,
    "bestGrossSizeUsd": 0.03651741272548377,
    "buyKey": "PAXG",
    "sellKey": "USDC",
    "buyLabel": "DEEPSTATE/PAXG",
    "sellLabel": "DEEPSTATE/USDC.inj",
    "bestGrossEither": 0.00048785596670185977,
    "gapPct": 3.7824235703011633,
    "pair": [
     "USDC",
     "PAXG"
    ]
   },
   {
    "net": -0.0002702423207622836,
    "sizeUsd": 0.1,
    "gross": 0.00013923831350301508,
    "swaps": 2,
    "gasUsd": 0.0004094806342652987,
    "bestGross": 0.00013923831350301508,
    "bestGrossSizeUsd": 0.1,
    "buyKey": "USDC",
    "sellKey": "ampLUNA",
    "buyLabel": "DEEPSTATE/USDC.inj",
    "sellLabel": "DEEPSTATE/ampLUNA",
    "bestGrossEither": 0.00013923831350301508,
    "gapPct": 0.9066126465448354,
    "pair": [
     "USDC",
     "ampLUNA"
    ]
   },
   {
    "net": -0.0005260752165874877,
    "sizeUsd": 0.06493816315762113,
    "gross": 0.00008814573481046029,
    "swaps": 3,
    "gasUsd": 0.000614220951397948,
    "bestGross": 0.00008814573481046029,
    "bestGrossSizeUsd": 0.06493816315762113,
    "buyKey": "LUNA",
    "sellKey": "USDC",
    "buyLabel": "DEEPSTATE/LUNA",
    "sellLabel": "DEEPSTATE/USDC.inj",
    "bestGrossEither": 0.00008814573481046029,
    "gapPct": 0.10268639553094872,
    "pair": [
     "USDC",
     "LUNA"
    ]
   },
   {
    "net": -0.0008253105899139565,
    "sizeUsd": 0.03651741272548377,
    "gross": -0.00021108963851600854,
    "swaps": 3,
    "gasUsd": 0.000614220951397948,
    "bestGross": -0.00021108963851600854,
    "bestGrossSizeUsd": 0.03651741272548377,
    "buyKey": "PAXG",
    "sellKey": "LUNA",
    "buyLabel": "DEEPSTATE/PAXG",
    "sellLabel": "DEEPSTATE/LUNA",
    "bestGrossEither": -0.00021108963851600854,
    "gapPct": 3.6759624614175035,
    "pair": [
     "LUNA",
     "PAXG"
    ]
   },
   {
    "net": -0.4838966679499247,
    "sizeUsd": 0.4869675251658631,
    "gross": -0.4834871873156594,
    "swaps": 2,
    "gasUsd": 0.0004094806342652987,
    "bestGross": -0.4834871873156594,
    "bestGrossSizeUsd": 0.4869675251658631,
    "buyKey": "WBTC",
    "sellKey": "ampLUNA",
    "buyLabel": "DEEPSTATE/WBTC",
    "sellLabel": "DEEPSTATE/ampLUNA",
    "bestGrossEither": -0.4834871873156594,
    "gapPct": 6.374121119656384,
    "pair": [
     "ampLUNA",
     "WBTC"
    ]
   },
   {
    "net": -0.48393162088307506,
    "sizeUsd": 0.4869675251658631,
    "gross": -0.48352214024880974,
    "swaps": 2,
    "gasUsd": 0.0004094806342652987,
    "bestGross": -0.48352214024880974,
    "bestGrossSizeUsd": 0.4869675251658631,
    "buyKey": "WBTC",
    "sellKey": "USDC",
    "buyLabel": "DEEPSTATE/WBTC",
    "sellLabel": "DEEPSTATE/USDC.inj",
    "bestGrossEither": -0.48352214024880974,
    "gapPct": 5.418384712073432,
    "pair": [
     "USDC",
     "WBTC"
    ]
   },
   {
    "net": -0.4841991840898305,
    "sizeUsd": 0.4869675251658631,
    "gross": -0.4835849631384325,
    "swaps": 3,
    "gasUsd": 0.000614220951397948,
    "bestGross": -0.4835849631384325,
    "bestGrossSizeUsd": 0.4869675251658631,
    "buyKey": "WBTC",
    "sellKey": "LUNA",
    "buyLabel": "DEEPSTATE/WBTC",
    "sellLabel": "DEEPSTATE/LUNA",
    "bestGrossEither": -0.4835849631384325,
    "gapPct": 5.310245416929993,
    "pair": [
     "LUNA",
     "WBTC"
    ]
   }
  ],
  "best": {
   "net": 0.0006043042140912002,
   "sizeUsd": 0.1539926526059492,
   "gross": 0.0012185251654891482,
   "swaps": 3,
   "gasUsd": 0.000614220951397948,
   "bestGross": 0.0012185251654891482,
   "bestGrossSizeUsd": 0.1539926526059492,
   "buyKey": "LUNA",
   "sellKey": "ampLUNA",
   "buyLabel": "DEEPSTATE/LUNA",
   "sellLabel": "DEEPSTATE/ampLUNA",
   "bestGrossEither": 0.0012185251654891482,
   "gapPct": 1.0102300099239736,
   "pair": [
    "LUNA",
    "ampLUNA"
   ]
  },
  "profitable": [
   {
    "net": 0.0006043042140912002,
    "sizeUsd": 0.1539926526059492,
    "gross": 0.0012185251654891482,
    "swaps": 3,
    "gasUsd": 0.000614220951397948,
    "bestGross": 0.0012185251654891482,
    "bestGrossSizeUsd": 0.1539926526059492,
    "buyKey": "LUNA",
    "sellKey": "ampLUNA",
    "buyLabel": "DEEPSTATE/LUNA",
    "sellLabel": "DEEPSTATE/ampLUNA",
    "bestGrossEither": 0.0012185251654891482,
    "gapPct": 1.0102300099239736,
    "pair": [
     "LUNA",
     "ampLUNA"
    ]
   },
   {
    "net": 0.0004460718395581981,
    "sizeUsd": 0.03651741272548377,
    "gross": 0.0008555524738234968,
    "swaps": 2,
    "gasUsd": 0.0004094806342652987,
    "bestGross": 0.0008555524738234968,
    "bestGrossSizeUsd": 0.03651741272548377,
    "buyKey": "PAXG",
    "sellKey": "ampLUNA",
    "buyLabel": "DEEPSTATE/PAXG",
    "sellLabel": "DEEPSTATE/ampLUNA",
    "bestGrossEither": 0.0008555524738234968,
    "gapPct": 4.723328147280248,
    "pair": [
     "ampLUNA",
     "PAXG"
    ]
   },
   {
    "net": 0.00007837533243656107,
    "sizeUsd": 0.03651741272548377,
    "gross": 0.00048785596670185977,
    "swaps": 2,
    "gasUsd": 0.0004094806342652987,
    "bestGross": 0.00048785596670185977,
    "bestGrossSizeUsd": 0.03651741272548377,
    "buyKey": "PAXG",
    "sellKey": "USDC",
    "buyLabel": "DEEPSTATE/PAXG",
    "sellLabel": "DEEPSTATE/USDC.inj",
    "bestGrossEither": 0.00048785596670185977,
    "gapPct": 3.7824235703011633,
    "pair": [
     "USDC",
     "PAXG"
    ]
   }
  ],
  "headline": {
   "low": {
    "key": "PAXG",
    "label": "DEEPSTATE/PAXG",
    "priceUsd": 0.00018832051824313099,
    "tvlUsd": 2.2918873744020924
   },
   "high": {
    "key": "ampLUNA",
    "label": "DEEPSTATE/ampLUNA",
    "priceUsd": 0.00019721551428841284,
    "tvlUsd": 20.90802045184194
   },
   "pct": 4.723328147280248
  },
  "allSpread": {
   "low": {
    "key": "WBTC",
    "label": "DEEPSTATE/WBTC",
    "priceUsd": 0.0001853980199437533,
    "tvlUsd": 0.00663176410698452
   },
   "high": {
    "key": "ampLUNA",
    "label": "DEEPSTATE/ampLUNA",
    "priceUsd": 0.00019721551428841284,
    "tvlUsd": 20.90802045184194
   },
   "pct": 6.374121119656384
  },
  "quotes": {
   "USDC": {
    "buy": {
     "10": 0.00019846679332972644,
     "100": 0.00021337338940051324
    },
    "sell": {
     "10": 0.00019366261446943992,
     "100": 0.00018548847450998215
    }
   },
   "LUNA": {
    "buy": {
     "10": 0.00023362209639797216,
     "100": 0.000573537111646415
    },
    "sell": {
     "10": 0.00016486131130378901,
     "100": 0.0000669526413377788
    }
   },
   "ampLUNA": {
    "buy": {
     "10": 0.00038927082460472434,
     "100": 0.0021062820906696837
    },
    "sell": {
     "10": 0.00010188835565628997,
     "100": 0.000018730290233042486
    }
   },
   "PAXG": {
    "buy": {
     "10": 0.0018416192806886655,
     "100": 0.016734053238205548
    },
    "sell": {
     "10": 0.000019311731074145285,
     "100": 0.000002124805256338875
    }
   },
   "WBTC": {
    "buy": {
     "10": 0.5629131100494784,
     "100": 5.627573903602879
    },
    "sell": {
     "10": null,
     "100": null
    }
   }
  }
 },
 "headline": {
  "low": {
   "key": "PAXG",
   "label": "DEEPSTATE/PAXG",
   "priceUsd": 0.00018832051824313099,
   "tvlUsd": 2.2918873744020924
  },
  "high": {
   "key": "ampLUNA",
   "label": "DEEPSTATE/ampLUNA",
   "priceUsd": 0.00019721551428841284,
   "tvlUsd": 20.90802045184194
  },
  "pct": 4.723328147280248
 },
 "allSpread": {
  "low": {
   "key": "WBTC",
   "label": "DEEPSTATE/WBTC",
   "priceUsd": 0.0001853980199437533,
   "tvlUsd": 0.00663176410698452
  },
  "high": {
   "key": "ampLUNA",
   "label": "DEEPSTATE/ampLUNA",
   "priceUsd": 0.00019721551428841284,
   "tvlUsd": 20.90802045184194
  },
  "pct": 6.374121119656384
 },
 "health": {
  "score": 65.75989485505255,
  "components": [
   {
    "key": "spread",
    "label": "Price spread",
    "score": 6.17571099820875,
    "detail": "Headline spread 4.72% (full marks at or below 0.52%, zero at 5%)"
   },
   {
    "key": "depth",
    "label": "Depth",
    "score": 59.99659957524883,
    "detail": "$100 buy in DEEPSTATE/USDC.inj costs 10.60% (full marks at or below 1%, zero at 25%)"
   },
   {
    "key": "validator",
    "label": "Validator",
    "score": 99.20000000000016,
    "detail": "Uptime 99.96%, not jailed"
   },
   {
    "key": "balance",
    "label": "Pool balance",
    "score": 97.66726884675246,
    "detail": "Smaller side holds 48.8% of pool value on average (50% = balanced)"
   }
  ],
  "missing": 0
 },
 "signal": {
  "level": "green",
  "label": "Opportunity",
  "bestRoute": {
   "net": 0.0006043042140912002,
   "sizeUsd": 0.1539926526059492,
   "gross": 0.0012185251654891482,
   "swaps": 3,
   "gasUsd": 0.000614220951397948,
   "bestGross": 0.0012185251654891482,
   "bestGrossSizeUsd": 0.1539926526059492,
   "buyKey": "LUNA",
   "sellKey": "ampLUNA",
   "buyLabel": "DEEPSTATE/LUNA",
   "sellLabel": "DEEPSTATE/ampLUNA",
   "bestGrossEither": 0.0012185251654891482,
   "gapPct": 1.0102300099239736,
   "pair": [
    "LUNA",
    "ampLUNA"
   ]
  },
  "detail": "Best route: buy DEEPSTATE in DEEPSTATE/LUNA, sell in DEEPSTATE/ampLUNA. About $0.1540 in, net about $0.00060 after swap fees and estimated gas (3 swaps). 3 profitable routes found."
 },
 "snapshotAt": "2026-12-28T04:59:09.746Z"
};
