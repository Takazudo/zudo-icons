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
    const control = document.getElementById("theme-toggle");
    if (control) {
      control.value = preference;
      control.parentElement.hidden = false;
      for (const option of document.querySelectorAll("#schemes button")) {
        const active = option.value === preference;
        option.setAttribute("aria-pressed", String(active));
        if (active) {
          control.replaceChildren(option.firstElementChild.cloneNode(true));
          control.title = option.textContent;
        }
      }
    }
  }
  restore();
  // Styles hold the final layout until the deferred client.js has run. If it
  // fails or stalls, the layout for browsers without scripts returns.
  function settle() {
    root.classList.remove("pending");
  }
  root.classList.add("pending");
  addEventListener("DOMContentLoaded", settle);
  setTimeout(settle, 10000);
  media.addEventListener("change", () => {
    if (preference === "system") paint();
  });
  addEventListener("pageshow", (e) => {
    if (e.persisted) restore();
  });
  // Browsers print on white paper and leave out a dark background.
  addEventListener("beforeprint", () => (root.dataset.theme = "light"));
  addEventListener("afterprint", paint);
  addEventListener("DOMContentLoaded", paint);
  document.addEventListener("zfb:after-swap", paint);
  function close(restoreFocus = false) {
    const button = document.querySelector("#theme-toggle");
    if (!button) return;
    const panel = document.querySelector("#schemes");
    if (restoreFocus && !panel.hidden) button.focus();
    panel.hidden = true;
    button.setAttribute("aria-expanded", "false");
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
    if (!e.target.closest(".appearance")) close();
  });
  document.addEventListener("click", (e) => {
    const button = e.target.closest("#theme-toggle");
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
    close(!!option);
  });
})();
