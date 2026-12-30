// Wallets delegated to the DeepState validator. Addresses are unlabelled except for the REStake bot.
// Search is client-side and is not stored or sent anywhere.
(function (root) {
  "use strict";
  const D = root.DS_DELEGATOR_DATA;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v, d) => v == null || !isFinite(v) ? "—" : Number(v).toLocaleString("en-US", { maximumFractionDigits: d == null ? 2 : d });
  const luna = (v) => num(v, v != null && Math.abs(v) > 0 && Math.abs(v) < 10 ? 4 : 2);
  const signed = (v) => v == null || !isFinite(v) ? "—" : Math.abs(v) < 0.0000005 ? "0" : (v > 0 ? "+" : "−") + luna(Math.abs(v));
  const pct = (v, d) => v == null || !isFinite(v) ? "—" : Number(v).toFixed(d == null ? 2 : d) + "%";
  const spct = (v) => v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(Math.abs(v) > 0 && Math.abs(v) < 0.1 ? 3 : 2) + "%";
  const cls = (v) => v > 0.0000005 ? "del-up" : v < -0.0000005 ? "del-down" : "muted";
  const short = (a) => a && a.length > 16 ? a.slice(0, 9) + "…" + a.slice(-4) : a;
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function utc(value, withTime) {
    const d = typeof value === "number" ? new Date(value * 1000) : new Date(value);
    if (!value || isNaN(d)) return "—";
    const p = (n) => String(n).padStart(2, "0");
    return d.getUTCDate() + " " + MON[d.getUTCMonth()] + " " + d.getUTCFullYear() + (withTime ? " " + p(d.getUTCHours()) + ":" + p(d.getUTCMinutes()) + " UTC" : "");
  }

  let file = null, data = null, history = null;
  let started = false, busy = false, dirty = false, lastLoad = 0;
  let query = "", period = 30, sparkRange = 90;
  let sortKey = "luna", sortDir = -1;
  let model = null;

  const active = () => !root.DS_TABS || root.DS_TABS.getActive() === "validator";
  async function getFile(path) {
    try { const r = await fetch(path, { cache: "no-cache" }); if (r.ok) return await r.json(); } catch (e) {}
    return null;
  }

  function change(before, after) {
    const delta = D.round(after - before);
    return { before, after, delta, pct: before > 0 ? delta / before * 100 : null, isNew: before === 0 && after > 0 };
  }

  function baseline(days, now) {
    if (!history || !history.samples || !history.samples.length) return -1;
    const target = now - days * D.DAY;
    let best = 0, dist = Infinity;
    history.samples.forEach((s, i) => {
      const d = Math.abs(s[0] - target);
      if (d < dist) { dist = d; best = i; }
    });
    return best;
  }

  function build() {
    if (!data) return null;
    const list = data.delegators || [];
    const S = D.stats(list);
    const now = Math.floor(Date.parse(data.generatedAt) / 1000) || Math.floor(Date.now() / 1000);
    const grants = new Set(((data.restake && data.restake.grants) || []).filter((g) => {
      const e = D.expiry(g.expiration);
      return e == null || (Number.isFinite(e) && e > Date.now());
    }).map((g) => g.address));
    const h = history && Array.isArray(history.samples) ? history : null;
    const bases = { 7: baseline(7, now), 30: baseline(30, now), 90: baseline(90, now) };
    const rows = list.slice().sort((a, b) => b.luna - a.luna || a.address.localeCompare(b.address)).map((d, i) => {
      const values = h && h.wallets[d.address] ? h.wallets[d.address] : [];
      let firstIndex = values.findIndex((v) => v != null && v > 0);
      const r = {
        address: d.address, luna: d.luna, rank: i + 1, pct: S.total ? d.luna / S.total * 100 : 0,
        restake: grants.has(d.address), values, growth: {},
        firstSeen: firstIndex >= 0 ? h.samples[firstIndex][0] : now,
        firstAtStart: firstIndex === 0,
      };
      for (const days of [7, 30, 90]) {
        const b = bases[days];
        if (!h || b < 0) { r.growth[days] = null; continue; }
        const before = values[b] || 0;
        const g = change(before, d.luna);
        let prev = before, compounding = 0, deposits = 0, withdrawals = 0;
        let prevT = h.samples[b][0];
        const add = (next, t) => {
          const delta = next - prev;
          if (delta > 0.0000005) {
            const elapsed = Math.max(1, (t - prevT) / D.DAY);
            if (r.restake && prev > 0 && delta <= prev * 0.004 * elapsed) compounding += delta;
            else deposits += delta;
          } else if (delta < -0.0000005) withdrawals += -delta;
          prev = next; prevT = t;
        };
        for (let j = b + 1; j < h.samples.length; j++) {
          if (h.samples[j][0] > now) break;
          add(values[j] || 0, h.samples[j][0]);
        }
        if (Math.abs(prev - d.luna) > 0.0000005) add(d.luna, now);
        r.growth[days] = { ...g, compounding, deposits, withdrawals };
      }
      return r;
    });
    const totals = {};
    for (const days of [7, 30, 90]) {
      const b = bases[days];
      if (!h || b < 0) { totals[days] = null; continue; }
      let before = 0;
      for (const a of Object.keys(h.wallets)) before += h.wallets[a][b] || 0;
      totals[days] = { ...change(before, S.total), t: h.samples[b][0] };
    }
    return { S, rows, totals, bases, now, grants };
  }

  function liveChanges(f, live) {
    if (!f || !Array.isArray(f.delegators)) return null;
    if (f.changes) {
      const added = new Set(f.changes.added || []);
      const previous = f.delegators.filter((d) => !added.has(d.address)).concat(f.changes.removed || []);
      return D.diff(previous, live, f.changes.previousAt);
    }
    const c = D.diff(f.delegators, live, f.generatedAt);
    return c.added.length || c.removed.length ? c : null;
  }

  function card(label, value, sub, extra) {
    return '<div class="sum-card"><span class="muted">' + label + '</span><b>' + value + '</b><span class="muted small">' + (sub || "") + '</span>' + (extra || "") + '</div>';
  }
  function changeText(g) {
    if (!g) return "—";
    return '<span class="' + cls(g.delta) + '">' + signed(g.delta) + ' LUNA</span>';
  }
  function changeCell(g) {
    if (!g) return '<span class="muted">—</span>';
    return '<span class="del-change ' + cls(g.delta) + '"><b>' + signed(g.delta) + '</b><small>' + (g.isNew ? "new" : spct(g.pct)) + '</small></span>';
  }

  function addressHtml(a, r) {
    const added = data.changes && (data.changes.added || []).includes(a);
    return '<a class="ext mono" target="_blank" rel="noopener" title="' + esc(a) + ' · open in Mintscan" href="https://www.mintscan.io/terra/address/' + esc(a) + '">' + esc(short(a)) + ' ↗</a>' +
      '<button type="button" class="btn small-btn copy-btn" data-copy="' + esc(a) + '" aria-label="Copy address ' + esc(short(a)) + '">Copy</button>' +
      (a === D.BOT ? '<span class="del-badge">REStake bot</span>' : "") +
      (r && r.restake ? '<span class="del-badge restake" title="Active authorization for REStake to delegate">REStake</span>' : "") +
      (added ? '<span class="del-badge new">new</span>' : "");
  }

  function spark(r) {
    if (!history || !history.samples.length) return '<span class="muted">—</span>';
    const b = model.bases[sparkRange];
    const start = b >= 0 ? b : 0;
    const pts = [];
    for (let i = start; i < history.samples.length; i++) pts.push([history.samples[i][0], r.values[i] || 0]);
    if (!pts.length || pts[pts.length - 1][0] < model.now) pts.push([model.now, r.luna]);
    else pts[pts.length - 1] = [pts[pts.length - 1][0], r.luna];
    if (pts.length < 2) return '<span class="muted">—</span>';
    const vals = pts.map((p) => p[1]);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const t0 = pts[0][0], t1 = pts[pts.length - 1][0];
    const x = (t) => 2 + (t - t0) / (t1 - t0 || 1) * 116;
    const y = (v) => hi === lo ? 15 : 27 - (v - lo) / (hi - lo) * 24;
    const line = pts.map((p) => x(p[0]).toFixed(1) + "," + y(p[1]).toFixed(1)).join(" ");
    const g = r.growth[sparkRange];
    const color = g && g.delta < 0 ? "#f0525f" : g && g.delta > 0 ? "#2fd18b" : "#8b97ad";
    const title = sparkRange + "d history · " + luna(pts[0][1]) + " → " + luna(r.luna) + " LUNA";
    return '<svg class="del-spark" viewBox="0 0 120 30" role="img" aria-label="' + esc(title) + '"><title>' + esc(title) + '</title><polyline points="' + line + '" fill="none" stroke="' + color + '" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></svg>';
  }

  function donut(m) {
    const groups = [
      ["#1", 0, 1, "#e5484d"], ["#2–5", 1, 5, "#f2b63d"], ["#6–10", 5, 10, "#4c8dff"], ["Rest", 10, Infinity, "#8b97ad"],
    ];
    const r = 52, c = 2 * Math.PI * r;
    let offset = 0;
    const segs = groups.map(([label, a, b, color]) => {
      const amount = m.rows.slice(a, b).reduce((s, x) => s + x.luna, 0);
      return { label, color, amount, p: m.S.total ? amount / m.S.total * 100 : 0 };
    });
    const circles = segs.map((s) => {
      const len = c * s.p / 100;
      const out = '<circle cx="70" cy="70" r="' + r + '" fill="none" stroke="' + s.color + '" stroke-width="17" stroke-dasharray="' + len.toFixed(2) + ' ' + (c - len).toFixed(2) + '" stroke-dashoffset="' + (-offset).toFixed(2) + '" transform="rotate(-90 70 70)"/>';
      offset += len;
      return out;
    }).join("");
    return '<div class="del-donut-wrap"><svg viewBox="0 0 140 140" class="del-donut" role="img" aria-label="Validator stake concentration"><circle cx="70" cy="70" r="52" fill="none" stroke="#26262a" stroke-width="17"/>' + circles +
      '<text x="70" y="68" text-anchor="middle" fill="#f5f5f5" font-size="19" font-weight="700">' + pct(m.S.top10Pct, 1) + '</text><text x="70" y="85" text-anchor="middle" fill="#9aa3b3" font-size="10">top 10</text></svg>' +
      '<div class="del-legend">' + segs.map((s) => '<div><i style="background:' + s.color + '"></i><span>' + s.label + '</span><b>' + pct(s.p, 1) + '</b></div>').join("") + '</div></div>';
  }

  function group(rows, days) {
    let before = 0, after = 0, compounding = 0, deposits = 0, withdrawals = 0;
    for (const r of rows) {
      after += r.luna;
      const g = r.growth[days];
      if (g) { before += g.before; compounding += g.compounding; deposits += g.deposits; withdrawals += g.withdrawals; }
    }
    return { ...change(before, after), count: rows.length, compounding, deposits, withdrawals };
  }

  const COLS = [
    ["rank", "#", ""],
    ["address", "Wallet", "del-left"],
    ["luna", "Delegated LUNA", ""],
    ["pct", "% of stake", ""],
    ["spark", "History", ""],
    ["g7", "7d growth", ""],
    ["g30", "30d growth", ""],
    ["g90", "90d growth", ""],
    ["first", "First seen (UTC)", ""],
  ];

  function renderTable() {
    const body = $("delRows");
    if (!body || !model) return;
    const q = query.trim().toLowerCase();
    let rows = model.rows.filter((r) => !q || r.address.toLowerCase().includes(q));
    const val = (r) => {
      if (sortKey === "address") return r.address;
      if (sortKey === "first") return r.firstSeen;
      if (sortKey[0] === "g") { const g = r.growth[Number(sortKey.slice(1))]; return g ? g.delta : null; }
      return r[sortKey];
    };
    rows = rows.slice().sort((a, b) => {
      const x = val(a), y = val(b);
      if (x == null && y == null) return a.rank - b.rank;
      if (x == null) return 1;
      if (y == null) return -1;
      const c = typeof x === "string" ? x.localeCompare(y) : x - y;
      return c ? c * sortDir : a.rank - b.rank;
    });
    const max = Math.max(1, ...model.rows.map((r) => r.luna));
    body.innerHTML = rows.length ? rows.map((r) =>
      '<tr><td class="del-rank" data-label="#">' + r.rank + '</td>' +
      '<td class="del-left del-address" data-label="Wallet">' + addressHtml(r.address, r) + '</td>' +
      '<td class="del-amount" data-label="Delegated LUNA"><b>' + luna(r.luna) + '</b><span class="del-bar"><i style="width:' + Math.max(0.5, r.luna / max * 100).toFixed(2) + '%"></i></span></td>' +
      '<td class="del-pct" data-label="% of stake">' + pct(r.pct, r.pct > 0 && r.pct < 0.01 ? 4 : 2) + '</td>' +
      '<td class="del-history" data-label="History">' + spark(r) + '</td>' +
      [7, 30, 90].map((d) => '<td class="del-g del-g' + d + (d === period ? ' selected' : '') + '" data-label="' + d + 'd growth (LUNA)">' + changeCell(r.growth[d]) + '</td>').join("") +
      '<td class="del-first" data-label="First seen (UTC)" title="' + esc(r.firstAtStart ? "Already delegated at the start of available history" : "First recorded delegation") + '">' + (r.firstAtStart ? "≤ " : "") + utc(r.firstSeen) + '</td></tr>'
    ).join("") : '<tr><td colspan="9" class="del-empty muted">No matching delegated address.</td></tr>';
    $("delCount").textContent = q ? rows.length + " of " + model.rows.length + " wallets" : model.rows.length + " wallets";
    document.querySelectorAll("#delTable th[data-sort]").forEach((th) => {
      const on = th.dataset.sort === sortKey;
      th.setAttribute("aria-sort", on ? (sortDir > 0 ? "ascending" : "descending") : "none");
      const arrow = th.querySelector(".del-arrow");
      if (arrow) arrow.textContent = on ? (sortDir > 0 ? " ↑" : " ↓") : "";
    });
  }

  function render() {
    if (!active()) { dirty = true; return; }
    dirty = false;
    const top = $("delegatorSummary");
    if (!top) return;
    if (!data) {
      top.innerHTML = "";
      if ($("delStatus")) $("delStatus").textContent = busy ? "Loading…" : "Delegator data unavailable";
      return;
    }
    model = build();
    const m = model, S = m.S;
    const stats = [7, 30, 90].includes(period) ? period : 30;
    const gs = m.rows.map((r) => r.growth[stats]).filter(Boolean);
    const growing = gs.filter((g) => g.delta > 0.0000005).length;
    const shrinking = gs.filter((g) => g.delta < -0.0000005).length;
    const flat = gs.length - growing - shrinking;
    const re = group(m.rows.filter((r) => r.restake), stats);
    const non = group(m.rows.filter((r) => !r.restake), stats);
    const reKnown = data.restake && data.restake.available !== false;

    top.innerHTML =
      card("Delegator count", num(S.count, 0), "wallets delegated") +
      card("Total delegated", luna(S.total), "LUNA") +
      card("Median delegation", luna(S.median), "LUNA per wallet") +
      card("Top 1 share", pct(S.top1Pct, 1), "of delegated stake") +
      card("Top 5 share", pct(S.top5Pct, 1), "of delegated stake") +
      card("Top 10 share", pct(S.top10Pct, 1), "of delegated stake");
    const countVis = gs.length ? '<span class="del-stack"><i style="width:' + growing / gs.length * 100 + '%;background:#2fd18b"></i><i style="width:' + flat / gs.length * 100 + '%;background:#6b7689"></i><i style="width:' + shrinking / gs.length * 100 + '%;background:#f0525f"></i></span>' : "";
    top.insertAdjacentHTML("beforeend",
      card("Stake growth 7d", changeText(m.totals[7]), m.totals[7] ? spct(m.totals[7].pct) + " · since " + utc(m.totals[7].t) + " UTC" : "history unavailable") +
      card("Stake growth 30d", changeText(m.totals[30]), m.totals[30] ? spct(m.totals[30].pct) + " · since " + utc(m.totals[30].t) + " UTC" : "history unavailable") +
      card("Wallet trend " + stats + "d", gs.length ? '<span class="del-up">' + growing + '</span> / <span>' + flat + '</span> / <span class="del-down">' + shrinking + '</span>' : "—", "growing / flat / shrinking", countVis) +
      '<div class="sum-card del-re-card"><span class="muted">REStake auto-compounding</span>' +
      (reKnown ? '<b>' + re.count + ' wallets <small>· ' + pct(S.total ? re.after / S.total * 100 : 0, 1) + ' of stake</small></b>' +
        '<span class="del-compare"><span>REStake ' + stats + 'd <b class="' + cls(re.delta) + '">' + signed(re.delta) + ' LUNA (' + spct(re.pct) + ')</b></span>' +
        '<span>Others ' + stats + 'd <b class="' + cls(non.delta) + '">' + signed(non.delta) + ' LUNA (' + spct(non.pct) + ')</b></span></span>'
        : '<b>—</b><span class="muted small">Grant data unavailable</span>') + '</div>');

    $("delStatus").textContent = (data.source === "live" ? "Live · " : "Snapshot · ") + utc(data.generatedAt, true);
    const maxCount = Math.max(1, ...S.buckets.map((b) => b.count));
    const buckets = S.buckets.map((b) =>
      '<div class="del-bucket"><span class="del-bucket-label">' + esc(b.label) + '</span><span class="del-bucket-track"><i style="width:' + (b.count / maxCount * 100).toFixed(1) + '%"></i></span><b>' + b.count + '</b><span class="muted del-bucket-val" title="' + luna(b.luna) + ' LUNA">' + pct(b.pct, b.pct > 0 && b.pct < 0.1 ? 3 : 1) + '</span></div>'
    ).join("");

    const growers = m.rows.filter((r) => r.growth[stats] && r.growth[stats].delta > 0).sort((a, b) => b.growth[stats].delta - a.growth[stats].delta).slice(0, 5);
    const maxGrow = Math.max(0.000001, ...growers.map((r) => r.growth[stats].delta));
    const growHtml = growers.length ? growers.map((r) => {
      const g = r.growth[stats];
      return '<div class="del-grower"><a class="ext mono" target="_blank" rel="noopener" href="https://www.mintscan.io/terra/address/' + esc(r.address) + '">' + esc(short(r.address)) + '</a>' +
        '<span class="del-bucket-track"><i style="width:' + Math.max(1, g.delta / maxGrow * 100).toFixed(1) + '%"></i></span>' +
        '<b class="del-up">' + signed(g.delta) + '</b></div>';
    }).join("") : '<p class="muted small">No growth recorded for this period.</p>';

    $("delCharts").innerHTML =
      '<div><h3 class="sub-h">Wallets by delegation size (LUNA)</h3><div class="del-buckets">' + buckets + '</div><div class="del-foot muted tiny">Wallets · share of stake</div></div>' +
      '<div><h3 class="sub-h">Stake concentration</h3>' + donut(m) + '</div>' +
      '<div><h3 class="sub-h">Top growers · ' + stats + 'd</h3>' + growHtml + '</div>';

    $("delSplit").innerHTML = '<span class="muted">Estimated change, current wallets · ' + stats + 'd</span>' +
      '<span><i style="background:#2fd18b"></i>Compounding (REStake) <b>' + signed(re.compounding) + ' LUNA</b></span>' +
      '<span><i style="background:#4c8dff"></i>New deposits <b>' + signed(re.deposits + non.deposits) + ' LUNA</b></span>' +
      '<span><i style="background:#f0525f"></i>Withdrawals <b>' + (re.withdrawals + non.withdrawals > 0 ? "−" + luna(re.withdrawals + non.withdrawals) : "0") + ' LUNA</b></span>';

    let changes = "";
    const c = data.changes;
    if (c) {
      const added = (c.added || []).length, removed = c.removed || [];
      changes = '<div class="del-changes"><span class="muted">Since ' + utc(c.previousAt, true) + ':</span><span class="del-badge new">' + added + ' new</span><span class="del-badge left">' + removed.length + ' left</span></div>';
      if (removed.length) {
        changes += '<div class="del-removed"><span class="muted small">Left since last snapshot</span>' + removed.map((r) =>
          '<div class="del-removed-row">' + addressHtml(r.address, null) + '<span class="del-badge left">left</span><span class="muted small">' + luna(r.luna) + ' LUNA before</span></div>').join("") + '</div>';
      }
    } else {
      changes = '<div class="del-changes muted">Changes will appear after the next saved snapshot.</div>';
    }
    $("delChanges").innerHTML = changes;
    document.querySelectorAll("#delegatorsPanel [data-del-period]").forEach((b) => b.classList.toggle("active", Number(b.dataset.delPeriod) === stats));

    const histNote = history && history.samples && history.samples.length
      ? "History from " + utc(history.samples[0][0]) + " UTC (daily archive samples, then scheduled snapshots). ≤ marks wallets already present at the first sample. "
      : "Delegation history is unavailable right now. ";
    const splitNote = "Compounding, deposits and withdrawals are estimates: small regular increases on wallets with a current REStake grant are counted as compounding; other increases are counted as deposits. REStake badges reflect current unexpired grants" + (data.restake && data.restake.stale ? " (saved grant data)" : "") + ".";
    $("delNote").textContent = histNote + splitNote + " Shares are of the sum of current delegations.";
    renderTable();
  }

  function initDom() {
    const host = $("delegatorsPanel");
    if (!host) return;
    const inner = $("delBody");
    inner.innerHTML =
      '<div class="del-toolbar"><span class="muted small">Growth period</span><div class="seg" id="delPeriod">' +
      [7, 30, 90].map((d) => '<button type="button" data-del-period="' + d + '"' + (d === period ? ' class="active"' : '') + '>' + d + 'd</button>').join("") + '</div></div>' +
      '<div class="del-chart-grid" id="delCharts"></div><div class="del-split" id="delSplit"></div>' +
      '<div class="del-table-tools"><h3 class="sub-h">All delegators</h3><span class="muted small" id="delCount"></span>' +
      '<input type="search" id="delSearch" placeholder="Find an address…" aria-label="Find a delegated address" autocomplete="off" spellcheck="false" />' +
      '<select id="delSort" aria-label="Sort delegators">' +
      '<option value="luna:-1">Largest delegation</option><option value="luna:1">Smallest delegation</option>' +
      '<option value="g7:-1">7d growth</option><option value="g30:-1">30d growth</option><option value="g90:-1">90d growth</option>' +
      '<option value="first:-1">Newest first seen</option><option value="first:1">Oldest first seen</option><option value="address:1">Address</option>' +
      '</select></div>' +
      '<div id="delChanges"></div>' +
      '<div class="del-table-wrap"><table class="del-table" id="delTable"><thead><tr>' +
      COLS.map(([key, label, c]) => key === "spark"
        ? '<th><select id="delSparkRange" aria-label="Sparkline period"><option value="7">7d history</option><option value="30">30d history</option><option value="90" selected>90d history</option></select></th>'
        : '<th class="' + c + '" data-sort="' + key + '" aria-sort="none"><button type="button" class="del-sort">' + label + '<span class="del-arrow"></span></button></th>').join("") +
      '</tr></thead><tbody id="delRows"></tbody></table></div><p class="muted small" id="delNote"></p>';

    $("delSearch").addEventListener("input", (e) => { query = e.target.value; renderTable(); });
    $("delSort").addEventListener("change", (e) => {
      const [k, d] = e.target.value.split(":");
      sortKey = k; sortDir = Number(d); renderTable();
    });
    $("delSparkRange").addEventListener("change", (e) => { sparkRange = Number(e.target.value); renderTable(); });
    host.addEventListener("click", (e) => {
      const p = e.target.closest("[data-del-period]");
      if (p) { period = Number(p.dataset.delPeriod); sparkRange = period; $("delSparkRange").value = String(period); render(); return; }
      const th = e.target.closest("th[data-sort]");
      if (th) {
        const k = th.dataset.sort;
        if (sortKey === k) sortDir = -sortDir;
        else { sortKey = k; sortDir = k === "rank" || k === "address" ? 1 : -1; }
        renderTable();
      }
    });
  }

  async function load(force) {
    if (busy) return;
    if (!force && Date.now() - lastLoad < 60000) return;
    busy = true;
    lastLoad = Date.now();
    try {
      const [f, h] = await Promise.all([getFile("data/delegators.json"), getFile("data/delegator-history.json")]);
      if (f && Array.isArray(f.delegators)) {
        file = f;
        if (!data || data.source !== "live" || Date.parse(f.generatedAt) >= Date.parse(data.generatedAt)) data = { ...f, source: "file" };
      }
      if (h && Array.isArray(h.samples) && h.wallets) history = h;
      document.dispatchEvent(new CustomEvent("ds-delegators"));
      render();
      const [lr, lg] = await Promise.allSettled([D.fetchDelegations(), D.fetchGrants()]);
      const generatedAt = new Date().toISOString();
      if (lr.status === "fulfilled") {
        let restake = file && file.restake ? { ...file.restake, stale: true } : { grants: [], available: false };
        if (lg.status === "fulfilled") restake = { grants: lg.value, generatedAt, available: true };
        const changes = file ? liveChanges(file, lr.value) : null;
        data = { generatedAt, source: "live", delegators: lr.value, restake, changes };
      } else if (file) {
        data = { ...file, source: "file" };
      }
      render();
    } catch (e) {
      console.warn("delegators", e && e.message ? e.message : e);
      if (!data) render();
    } finally {
      busy = false;
    }
  }

  function start() {
    if (!$("delegatorsPanel")) return;
    initDom();
    const activate = () => {
      if (!active()) return;
      if (dirty && data) render();
      if (!started) { started = true; load(true); }
      else load(false);
    };
    document.addEventListener("ds-tab", activate);
    const refresh = $("refreshBtn");
    if (refresh) refresh.addEventListener("click", () => { if (active()) { started = true; load(true); } });
    setInterval(() => { if (active() && !document.hidden) load(true); }, 120000);
    activate();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  root.DS_DELEGATORS = { getHistory: () => (file && file.history) || [], getData: () => ({ data, history, model }), load: () => load(true) };
})(typeof globalThis !== "undefined" ? globalThis : this);
