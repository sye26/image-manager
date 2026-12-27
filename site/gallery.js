const language = document.querySelector(".lang");

try {
  const preferred = localStorage.getItem("site-language");
  if (
    location.pathname.endsWith("/") &&
    (preferred === "zh-CN" || (!preferred && /^zh/i.test(navigator.language)))
  ) {
    location.replace("zh-CN.html" + location.search + location.hash);
  }
  language.addEventListener("click", () =>
    localStorage.setItem("site-language", language.lang),
  );
} catch {
  /* Explicit language links work without local storage. */
}

const tabs = document.querySelectorAll(".tabs button");
const preview = document.querySelector(".preview img");
const dialog = document.querySelector("dialog");
const zoom = dialog.querySelector("img");
for (const tab of tabs) {
  tab.addEventListener("click", () => {
    for (const other of tabs)
      other.setAttribute("aria-pressed", String(other === tab));
    preview.src = tab.dataset.src;
    preview.alt = tab.textContent;
  });
}
document.querySelector(".preview").addEventListener("click", () => {
  zoom.src = preview.src;
  zoom.alt = preview.alt;
  dialog.showModal();
  zoom.parentElement.scrollTo(0, 0);
});
dialog.addEventListener("click", () => dialog.close());
