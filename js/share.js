// Shareable snapshot image: draws a branded PNG on a canvas, download / copy / share on X.
(function (root) {
  "use strict";
  const SITE = "https://sidtheslothx42.github.io/deepstate-dashboard/";
  let model = null;
  let blobUrl = null;
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const pad = (n) => String(n).padStart(2, "0");
  function utcNow() {
    const d = new Date();
    return d.getUTCDate() + " " + MON[d.getUTCMonth()] + " " + d.getUTCFullYear() + " " + pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()) + " UTC";
  }
  const fmtUsd = (v) => (v == null ? "—" : "$" + Number(v).toLocaleString("en-US", { maximumFractionDigits: 0 }));
  const SIG = { green: ["#2fd18b", "Opportunity"], amber: ["#f2b63d", "Watch"], red: ["#f0525f", "Wide gap"], grey: ["#8b97ad", "Within fees"], neutral: ["#8b97ad", "No signal"] };
  const COMP = [["spread", "#4c8dff"], ["depth", "#38d1d6"], ["validator", "#b48cff"], ["balance", "#f2b63d"]];

  function loadImg(src) {
    return new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  }

  function drawRing(ctx, cx, cy, score, comps) {
    const R = 120;
    ctx.lineCap = "round";
    ctx.lineWidth = 18;
    ctx.strokeStyle = "#232327";
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    const g = ctx.createLinearGradient(cx, cy - R, cx, cy + R);
    g.addColorStop(0, "#f5f5f5"); g.addColorStop(0.55, "#c4c4c4"); g.addColorStop(1, "#8a8a8a");
    ctx.strokeStyle = g;
    const frac = Math.max(0, Math.min(1, (score || 0) / 100));
    if (frac > 0) { ctx.beginPath(); ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2); ctx.stroke(); }
    // inner component segments
    const r2 = 94, gap = 0.12;
    ctx.lineWidth = 10;
    COMP.forEach(([k, col], i) => {
      const c = (comps || []).find((x) => x.key === k);
      const a0 = -Math.PI / 2 + (i * Math.PI) / 2 + gap, a1 = -Math.PI / 2 + ((i + 1) * Math.PI) / 2 - gap;
      ctx.strokeStyle = "#232327"; ctx.beginPath(); ctx.arc(cx, cy, r2, a0, a1); ctx.stroke();
      const f = c && c.score != null ? Math.max(0, Math.min(1, c.score / 100)) : 0;
      if (f > 0) { ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(cx, cy, r2, a0, a0 + (a1 - a0) * f); ctx.stroke(); }
    });
    ctx.lineCap = "butt";
    const col = score >= 75 ? "#2fd18b" : score >= 45 ? "#f2b63d" : "#f0525f";
    ctx.fillStyle = col; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "700 64px system-ui, sans-serif";
    ctx.fillText(score == null ? "—" : String(Math.round(score)), cx, cy + 2);
    ctx.fillStyle = "#8b97ad"; ctx.font = "500 16px system-ui, sans-serif";
    ctx.fillText("HEALTH", cx, cy + 44);
  }

  async function draw() {
    const cv = document.getElementById("shareCanvas");
    const m = model;
    const W = 1200, H = 675;
    cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#050507"); bg.addColorStop(0.6, "#0c0c10"); bg.addColorStop(1, "#141418");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    // subtle red glow
    const glow = ctx.createRadialGradient(180, 120, 10, 180, 120, 420);
    glow.addColorStop(0, "rgba(224,36,47,0.16)"); glow.addColorStop(1, "rgba(224,36,47,0)");
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#2a2a30"; ctx.lineWidth = 2; ctx.strokeRect(16, 16, W - 32, H - 32);

    const oct = await loadImg("assets/octopus.png");
    if (oct) ctx.drawImage(oct, 56, 44, 150, 134);
    ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
    ctx.fillStyle = "#e8ebf0";
    try { await document.fonts.load('64px "Black Ops One"'); } catch (e) {}
    ctx.font = '64px "Black Ops One", Impact, sans-serif';
    ctx.fillText("DEEPSTATE", 226, 118);
    ctx.fillStyle = "#8b97ad"; ctx.font = "500 24px system-ui, sans-serif";
    ctx.fillText("$DEEPSTATE monitor · Terra 2.0 · Astroport", 228, 156);

    const h = m && m.health;
    drawRing(ctx, 230, 410, h && h.score != null ? h.score : null, h && h.components);

    const sig = (m && m.signal && m.signal.level) || "neutral";
    const [sigCol, sigLabel] = SIG[sig] || SIG.neutral;
    const price = m && m.refPrice != null ? "$" + Number(m.refPrice).toPrecision(4) : "—";
    const spread = m && m.headline && m.headline.pct != null ? m.headline.pct.toFixed(2) + "%" : "—";
    const tiles = [
      ["PRICE", price, "#e8ebf0"],
      ["HEADLINE SPREAD", spread, "#e8ebf0"],
      ["SIGNAL", (m && m.signal && m.signal.label) || sigLabel, sigCol],
      ["TOTAL TVL", fmtUsd(m && m.totalTvl), "#e8ebf0"],
    ];
    tiles.forEach((t, i) => {
      const x = 440 + (i % 2) * 360, y = 230 + Math.floor(i / 2) * 180;
      ctx.fillStyle = "rgba(255,255,255,0.035)";
      ctx.strokeStyle = "#26262c"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(x, y, 330, 150, 14); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#8b97ad"; ctx.font = "600 18px system-ui, sans-serif"; ctx.textAlign = "left";
      ctx.fillText(t[0], x + 22, y + 40);
      ctx.fillStyle = t[2]; ctx.font = "700 46px system-ui, sans-serif";
      let txt = String(t[1]);
      while (ctx.measureText(txt).width > 290 && txt.length > 3) txt = txt.slice(0, -2) + "…";
      ctx.fillText(txt, x + 22, y + 104);
      if (t[0] === "SIGNAL") { ctx.fillStyle = sigCol; ctx.beginPath(); ctx.arc(x + 300, y + 34, 9, 0, Math.PI * 2); ctx.fill(); }
    });
    ctx.fillStyle = "#8b97ad"; ctx.font = "500 20px system-ui, sans-serif"; ctx.textAlign = "left";
    const src = m && m.source === "live" ? "Live data" : "Snapshot data";
    ctx.fillText(utcNow() + " · " + src, 56, H - 44);
    ctx.textAlign = "right";
    ctx.fillText("sidtheslothx42.github.io/deepstate-dashboard", W - 56, H - 44);
    return cv;
  }

  function toBlob(cv) { return new Promise((res) => cv.toBlob(res, "image/png")); }

  function status(msg) { const el = document.getElementById("shareStatus"); if (el) el.textContent = msg; }

  function tweetUrl() {
    const m = model;
    const parts = ["$DEEPSTATE monitor"];
    if (m && m.health && m.health.score != null) parts.push("health " + Math.round(m.health.score) + "/100");
    if (m && m.refPrice != null) parts.push("price $" + Number(m.refPrice).toPrecision(4));
    if (m && m.headline && m.headline.pct != null) parts.push("spread " + m.headline.pct.toFixed(2) + "%");
    const text = parts.join(" · ");
    return "https://twitter.com/intent/tweet?text=" + encodeURIComponent(text) + "&url=" + encodeURIComponent(SITE);
  }

  async function open() {
    const dlg = document.getElementById("shareDialog");
    if (!dlg) return;
    dlg.hidden = false;
    status("Drawing…");
    try {
      const cv = await draw();
      const blob = await toBlob(cv);
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      blobUrl = blob ? URL.createObjectURL(blob) : null;
      const dl = document.getElementById("shareDownload");
      if (blobUrl) { dl.href = blobUrl; dl.download = "deepstate-snapshot.png"; dl.hidden = false; }
      document.getElementById("shareTweet").href = tweetUrl();
      status(blob ? "PNG ready. Download it, then attach it to your post on X." : "Could not create the image.");
    } catch (e) { status("Could not create the image."); console.warn("share", e); }
  }

  function close() { const d = document.getElementById("shareDialog"); if (d) d.hidden = true; }

  async function copy() {
    const cv = document.getElementById("shareCanvas");
    try {
      if (!navigator.clipboard || !root.ClipboardItem) throw new Error("unsupported");
      const blob = await toBlob(cv);
      await navigator.clipboard.write([new root.ClipboardItem({ "image/png": blob })]);
      status("Image copied to the clipboard.");
    } catch (e) {
      status("Copy is not available in this browser. Use Download instead.");
    }
  }

  function start() {
    const btn = document.getElementById("shareBtn");
    if (btn) btn.addEventListener("click", open);
    const c = document.getElementById("shareClose");
    if (c) c.addEventListener("click", close);
    const cp = document.getElementById("shareCopy");
    if (cp) cp.addEventListener("click", copy);
    const dlg = document.getElementById("shareDialog");
    if (dlg) dlg.addEventListener("click", (ev) => { if (ev.target === dlg) close(); });
    document.addEventListener("keydown", (ev) => { if (ev.key === "Escape") close(); });
    if (root.DS_UI && root.DS_UI.render) {
      const orig = root.DS_UI.render;
      root.DS_UI.render = function (m, err) { orig(m, err); if (m) model = m; };
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  root.DS_SHARE = { draw, open, tweetUrl };
})(typeof globalThis !== "undefined" ? globalThis : this);
