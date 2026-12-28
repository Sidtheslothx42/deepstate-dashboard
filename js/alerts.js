// Opt-in browser alerts when a loop or route turns profitable above a minimum profit.
// Settings live in localStorage only. Alerts only work while this tab is open.
(function (root) {
  "use strict";
  const KEY = "ds_alerts_v1";
  const NAMES = { DS: "DEEPSTATE", USDC: "USDC.inj", LUNA: "LUNA", ampLUNA: "ampLUNA", WBTC: "WBTC", PAXG: "PAXG" };
  const defaults = { on: false, minUsd: 0.01 };
  let settings = { ...defaults };
  try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s) settings = { ...defaults, ...s }; } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) {} };
  // Opportunities currently above the threshold; an alert fires only when one newly crosses it.
  let active = new Set();
  let primed = false;
  const fmtUsd = (v) => (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: Math.abs(v) < 1 ? 4 : 2, maximumFractionDigits: Math.abs(v) < 1 ? 4 : 2 });
  const pathName = (steps) => [NAMES[steps[0].from]].concat(steps.map((s) => NAMES[s.to])).join(" → ");
  const keyOf = (steps) => steps.map((s) => s.from + ">" + s.e.id).join("|");

  function toast(title, body) {
    let box = document.getElementById("toastBox");
    if (!box) { box = document.createElement("div"); box.id = "toastBox"; box.className = "toast-box"; box.setAttribute("aria-live", "polite"); document.body.appendChild(box); }
    const t = document.createElement("div");
    t.className = "toast";
    t.innerHTML = '<img src="assets/favicon.svg" alt="" width="22" height="22"><div><b></b><span></span></div><button type="button" aria-label="Dismiss">×</button>';
    t.querySelector("b").textContent = title;
    t.querySelector("span").textContent = body;
    t.querySelector("button").addEventListener("click", () => t.remove());
    box.appendChild(t);
    setTimeout(() => t.remove(), 12000);
  }

  function notify(title, body) {
    let sent = false;
    if ("Notification" in root && Notification.permission === "granted") {
      try { new Notification(title, { body, icon: "assets/favicon.svg", tag: title + body }); sent = true; } catch (e) {}
    }
    if (!sent) toast(title, body);
    else toast(title, body);
  }

  function collect() {
    const out = [];
    const R = root.DS_ROUTES;
    const m = R && R.getModel && R.getModel(), ex = R && R.getExtra && R.getExtra();
    if (!R || !m || !ex) return out;
    try {
      const { loops } = R.scanLoops(m, ex);
      for (const l of loops) if (!l.delayed) out.push({ key: "loop:" + keyOf(l.steps), kind: "Loop", name: pathName(l.steps), net: l.best.net, size: l.best.inUsd });
    } catch (e) {}
    // Routes: every ordered pair of assets, best net value (output − input − gas) at its best size.
    const assets = ["DS", "USDC", "LUNA", "ampLUNA", "WBTC", "PAXG"];
    const S = root.DS_SIZING;
    if (S) {
      const usd = R.usdPrices(m);
      const gasUsd = root.DS_CONFIG.signals.gasLunaPerSwap * (m.lunaUsd || 0);
      for (const a of assets) for (const b of assets) {
        if (a === b) continue;
        try {
          const { routes } = R.rankRoutes(m, ex, a, b, 100 / (usd[a] || 1));
          for (const r of routes.slice(0, 6)) {
            if (r.delayed) continue;
            const res = S.scan(r, "route", usd, gasUsd);
            if (res.best) out.push({ key: "route:" + keyOf(r.steps), kind: "Route", name: pathName(r.steps), net: res.best.y, size: res.best.x });
          }
        } catch (e) {}
      }
    }
    return out;
  }

  function check() {
    if (!settings.on) { active = new Set(); primed = false; return; }
    const opps = collect();
    if (!opps.length) return;
    const now = new Set();
    const fresh = [];
    for (const o of opps) {
      if (o.net > settings.minUsd) {
        now.add(o.key);
        if (primed && !active.has(o.key)) fresh.push(o);
      }
    }
    active = now;
    primed = true;
    fresh.sort((a, b) => b.net - a.net);
    for (const o of fresh.slice(0, 3)) {
      notify("DEEPSTATE " + o.kind.toLowerCase() + " profitable: " + fmtUsd(o.net), o.name + " · best size " + fmtUsd(o.size) + " · net after fees and gas");
    }
    if (fresh.length > 3) toast((fresh.length - 3) + " more profitable opportunities", "See Profit loops and the route finder.");
    updateStatus(opps);
  }

  function updateStatus(opps) {
    const el = document.getElementById("alertStatus");
    if (!el) return;
    if (!settings.on) { el.textContent = "Alerts are off."; return; }
    const n = (opps || collect()).filter((o) => o.net > settings.minUsd).length;
    let perm = "unsupported";
    try { perm = "Notification" in root ? Notification.permission : "unsupported"; } catch (e) { perm = "unsupported"; }
    const framed = !!(root.DS_EMBED && root.DS_EMBED.on);
    const note = perm === "granted" && !framed ? "browser notifications on" : (framed ? "in-page toasts (browser notifications may be unavailable inside a frame)" : "in-page toasts (browser notifications " + (perm === "denied" ? "blocked" : "not allowed") + ")");
    el.textContent = "Watching · " + n + " above " + fmtUsd(settings.minUsd) + " · " + note;
  }

  function render() {
    const host = document.getElementById("alertControls");
    if (!host) return;
    host.innerHTML =
      '<label class="switch"><input type="checkbox" id="alertToggle"' + (settings.on ? " checked" : "") + '><span class="slider"></span><span>Profit alerts</span></label>' +
      '<label class="alert-min">Min profit <span class="amount-row"><span>$</span><input id="alertMin" type="number" min="0" step="0.01" inputmode="decimal"></span></label>' +
      '<span class="muted small" id="alertStatus"></span>' +
      '<button type="button" class="btn small-btn" id="alertTest">Test alert</button>' +
      '<p class="muted small alert-note">Alerts only work while this tab is open. They fire once when a loop or route turns profitable above your minimum, and do not repeat while it stays profitable. Settings are saved in this browser only.</p>';
    const min = host.querySelector("#alertMin");
    min.value = settings.minUsd;
    host.querySelector("#alertToggle").addEventListener("change", async (ev) => {
      settings.on = ev.target.checked;
      save();
      if (settings.on && "Notification" in root && Notification.permission === "default") {
        try { await Notification.requestPermission(); } catch (e) {}
      }
      primed = false; active = new Set();
      check();
      updateStatus();
    });
    min.addEventListener("change", () => {
      const v = Number(min.value);
      settings.minUsd = isFinite(v) && v >= 0 ? v : defaults.minUsd;
      min.value = settings.minUsd;
      save();
      primed = false; active = new Set();
      check();
    });
    host.querySelector("#alertTest").addEventListener("click", () => notify("DEEPSTATE test alert", "This is how a profit alert looks. Alerts only work while this tab is open."));
    updateStatus();
  }

  function start() {
    render();
    document.addEventListener("ds-routes", () => setTimeout(check, 50));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  root.DS_ALERTS = { check, collect, getSettings: () => ({ ...settings }) };
})(typeof globalThis !== "undefined" ? globalThis : this);
