// Swap tiny text arrows (← ‹) on back buttons for Hellokin's SVG back icon.
const ICON = '<svg class="hk-arrow-big-left" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6v4h6v4h-6v4L3 12l12-6Z"/></svg>';

function paint() {
  document.querySelectorAll("button:not([data-arrow])").forEach(button => {
    const text = button.textContent.trim();
    if (!/^[←‹]/.test(text)) return;
    const label = text.slice(1).trim();
    button.dataset.arrow = "1";
    button.setAttribute("aria-label", label && label !== "Back" ? "Back from " + label : "Go back");
    button.innerHTML = ICON;
    if (label && label !== "Back") button.append(Object.assign(document.createElement("span"), { textContent: label }));
    Object.assign(button.style, { display: "inline-flex", alignItems: "center", gap: "8px", minWidth: "44px",
      minHeight: "44px", background: "transparent", border: "0", color: "inherit", verticalAlign: "middle" });
  });
}
new MutationObserver(paint).observe(document.body, { childList: true, subtree: true });
paint();
