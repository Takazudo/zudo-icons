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
      control.parentElement.hidden = false;
      for (const option of document.querySelectorAll("#schemes button")) {
        const active = option.value === preference;
        option.setAttribute("aria-pressed", String(active));
        if (active) {
          control.textContent = option.firstElementChild.textContent;
          control.title = option.textContent;
        }
      }
    }
  }
  restore();
  media.addEventListener("change", () => {
    if (preference === "system") paint();
  });
  addEventListener("pageshow", (e) => {
    if (e.persisted) restore();
  });
  addEventListener("DOMContentLoaded", paint);
  document.addEventListener("zfb:after-swap", paint);
  function close(restoreFocus = false) {
    const button = document.querySelector("#theme");
    if (!button) return;
    const panel = document.querySelector("#schemes");
    const menu = document.querySelector(".menu");
    if (restoreFocus && !panel.hidden) button.focus();
    if (restoreFocus && menu.open) menu.querySelector("summary").focus();
    panel.hidden = true;
    button.setAttribute("aria-expanded", "false");
    menu.open = false;
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close(true);
    if (
      e.target.closest("#schemes") &&
      ["ArrowDown", "ArrowUp"].includes(e.key)
    ) {
      e.preventDefault();
      const options = [...document.querySelectorAll("#schemes button")];
      const delta = e.key === "ArrowDown" ? 1 : -1;
      options[
        (options.indexOf(e.target) + delta + options.length) % options.length
      ].focus();
    }
  });
  document.addEventListener("focusin", (e) => {
    if (!e.target.closest(".appearance, .menu")) close();
  });
  document.addEventListener("click", (e) => {
    const button = e.target.closest("#theme");
    const option = e.target.closest("#schemes button");
    if (button && button.getAttribute("aria-expanded") === "false") {
      close();
      button.setAttribute("aria-expanded", "true");
      document.querySelector("#schemes").hidden = false;
      document.querySelector("#schemes [aria-pressed=true]").focus();
      return;
    }
    if (option) {
      preference = option.value;
      paint();
      try {
        localStorage.setItem("theme", preference);
      } catch {}
    }
    if (e.target.closest(".menu summary")) {
      document.querySelector("#schemes").hidden = true;
      document.querySelector("#theme").setAttribute("aria-expanded", "false");
    } else close(!!option);
  });
})();
