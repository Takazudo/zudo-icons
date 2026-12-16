// This blocking head script must resolve the palette before the first paint.
(() => {
  const root = document.documentElement;
  const media = matchMedia("(prefers-color-scheme: dark)");
  let preference = "system";
  function restore() {
    try {
      const saved = localStorage.getItem("theme");
      preference = saved === "dark" || saved === "light" ? saved : "system";
    } catch {}
    paint();
  }
  function paint() {
    root.dataset.theme =
      preference === "system" ? (media.matches ? "dark" : "light") : preference;
    const control = document.getElementById("theme");
    if (control) {
      control.value = preference;
      control.hidden = false;
    }
  }
  restore();
  media.addEventListener("change", () => {
    if (preference === "system") paint();
  });
  addEventListener("pageshow", (e) => {
    if (e.persisted) restore();
  });
  addEventListener("DOMContentLoaded", () => {
    paint();
    document.getElementById("theme")?.addEventListener("change", (e) => {
      preference = e.target.value;
      paint();
      try {
        localStorage.setItem("theme", preference);
      } catch {}
    });
  });
})();
