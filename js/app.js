// App wiring: load, render, refresh on a timer. UI and data layers stay separate.
(function () {
  let busy = false;
  async function refresh() {
    if (busy) return;
    busy = true;
    const btn = document.getElementById("refreshBtn");
    btn.disabled = true;
    try {
      const model = await window.DS_DATA.loadModel();
      window.DS_UI.render(model);
    } catch (e) {
      const snap = window.DS_SNAPSHOT ? JSON.parse(JSON.stringify(window.DS_SNAPSHOT)) : null;
      window.DS_UI.render(snap, "live query failed");
      console.warn("Live refresh failed:", e);
    } finally {
      busy = false;
      btn.disabled = false;
    }
  }
  document.getElementById("refreshBtn").addEventListener("click", refresh);
  refresh();
  setInterval(refresh, window.DS_CONFIG.refreshMs);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
})();
