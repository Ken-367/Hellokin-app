const bar = document.querySelector(".top-actions");
const plus = bar.querySelector(".create-btn");
const search = bar.querySelector('[data-screen="search"]');
bar.prepend(plus, search);
document.head.insertAdjacentHTML("beforeend", `<style>
.top-actions{display:flex;align-items:center;gap:10px;margin-left:auto}
.top-actions .icon-btn{width:42px;height:42px;padding:0;border:0;border-radius:50%;display:grid;place-items:center;background:#8883;color:inherit}
.hk-create{position:fixed;top:64px;right:12px;z-index:100000;width:220px;background:#362d23;border-radius:16px;box-shadow:0 8px 30px #0008;padding:8px}
.hk-create button{display:block;width:100%;text-align:left;padding:14px;border:0;background:none;color:#fff5e6;font:inherit}
</style>`);
let menu;
document.addEventListener("click", e => {
  if (!e.target.closest(".top-actions .create-btn")) { menu?.remove(); menu = null; return; }
  e.stopImmediatePropagation();
  if (menu) { menu.remove(); menu = null; return; }
  menu = document.createElement("div");
  menu.className = "hk-create";
  [["📝 Post", "create-post"], ["📖 Story", "create-story"], ["🎬 Reel", "create-reel"], ["🔴 Live", "go-live"]]
    .forEach(([label, screen]) => {
      const item = document.createElement("button");
      item.textContent = label;
      item.onclick = () => document.querySelector(`.create-option[data-screen="${screen}"]`).click();
      menu.append(item);
    });
  document.body.append(menu);
}, true);
