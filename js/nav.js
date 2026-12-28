// Section nav: active-section highlight and sticky-height aware scroll offsets.
(function () {
  const nav = document.getElementById("secnav");
  const sticky = document.querySelector(".sticky-top");
  if (!nav || !sticky) return;
  const links = [...nav.querySelectorAll("a[data-target]")];
  const setH = () => document.documentElement.style.setProperty("--sticky-h", Math.ceil(sticky.getBoundingClientRect().height) + "px");
  setH();
  window.addEventListener("resize", setH);
  if ("ResizeObserver" in window) new ResizeObserver(setH).observe(sticky);
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  links.forEach((a) => a.addEventListener("click", (ev) => {
    const t = document.getElementById(a.dataset.target);
    if (!t) return;
    ev.preventDefault();
    setH();
    t.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    history.replaceState(null, "", "#" + a.dataset.target);
    setActive(a.dataset.target);
  }));
  const cta = document.getElementById("findRouteBtn");
  if (cta) cta.addEventListener("click", (ev) => {
    const t = document.getElementById("routesSection");
    if (!t) return;
    ev.preventDefault();
    setH();
    t.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    history.replaceState(null, "", "#routesSection");
    setActive("routesSection");
  });
  function setActive(id) {
    links.forEach((a) => { const on = a.dataset.target === id; a.classList.toggle("active", on); if (on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
    const on = links.find((a) => a.dataset.target === id);
    if (on && nav.firstElementChild.scrollWidth > nav.firstElementChild.clientWidth) {
      const inner = nav.firstElementChild;
      const left = on.offsetLeft - inner.clientWidth / 2 + on.clientWidth / 2;
      inner.scrollTo({ left: Math.max(0, left), behavior: reduce ? "auto" : "smooth" });
    }
  }
  let ticking = false;
  function update() {
    ticking = false;
    const off = sticky.getBoundingClientRect().height + 24;
    let cur = links[0].dataset.target, curTop = -Infinity;
    for (const a of links) {
      const el = document.getElementById(a.dataset.target);
      if (!el) continue;
      const top = el.getBoundingClientRect().top;
      // Side-by-side panels share a top; keep the earlier nav item unless a later one starts clearly lower.
      if (top <= off && (curTop === -Infinity || top > curTop + 4)) { cur = a.dataset.target; curTop = top; }
    }
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) cur = links[links.length - 1].dataset.target;
    setActive(cur);
  }
  window.addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  update();
  // Honour a hash present on load once layout has settled.
  if (location.hash) setTimeout(() => { const t = document.getElementById(location.hash.slice(1)); if (t) { setH(); t.scrollIntoView({ block: "start" }); } }, 1200);
})();
