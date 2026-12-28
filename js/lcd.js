// LCD client: read-only chain queries with endpoint fallback and timeouts.
// No signing, no transactions. A future wallet layer can sit beside this module.
(function (root) {
  const state = { active: null, lastErrors: [] };

  async function fetchJson(url, timeoutMs) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const t = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs || 12000) : null;
    try {
      const res = await fetch(url, { signal: ctrl ? ctrl.signal : undefined, headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } finally {
      if (t) clearTimeout(t);
    }
  }

  // GET a REST path, trying the last working endpoint first, then the others.
  async function get(path) {
    const lcds = root.DS_CONFIG.lcds.slice();
    if (state.active) {
      lcds.sort((a, b) => (a === state.active ? -1 : b === state.active ? 1 : 0));
    }
    const errors = [];
    for (const base of lcds) {
      try {
        const json = await fetchJson(base + path);
        state.active = base;
        return json;
      } catch (e) {
        errors.push(base + ": " + (e && e.message ? e.message : e));
      }
    }
    state.lastErrors = errors;
    throw new Error("All LCD endpoints failed for " + path + " (" + errors.join("; ") + ")");
  }

  function toBase64(str) {
    if (typeof btoa === "function") return btoa(str);
    return Buffer.from(str, "utf8").toString("base64");
  }
  function fromBase64(str) {
    if (typeof atob === "function") return atob(str);
    return Buffer.from(str, "base64").toString("utf8");
  }

  async function smart(contract, query) {
    const q = encodeURIComponent(toBase64(JSON.stringify(query)));
    const json = await get("/cosmwasm/wasm/v1/contract/" + contract + "/smart/" + q);
    return json.data;
  }

  async function latestBlock() {
    const j = await get("/cosmos/base/tendermint/v1beta1/blocks/latest");
    const h = j.block.header;
    return { height: Number(h.height), time: h.time };
  }

  const api = { get, smart, latestBlock, fetchJson, fromBase64, state };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DS_LCD = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
