const plus = document.querySelector(".create-btn");
const sheet = document.createElement("div");
sheet.hidden = true;
sheet.style.cssText = "position:fixed;inset:0;z-index:120;background:#0008;display:flex;align-items:flex-end";
sheet.innerHTML = '<div style="width:100%;background:var(--surface);color:var(--ink);border-radius:22px 22px 0 0;padding:16px"><h3 style="margin:0 0 8px">Create</h3></div>';

function item(label, screen, after) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = label;
  b.dataset.screen = screen;
  b.style.cssText = "display:block;width:100%;text-align:left;padding:14px;border:0;border-bottom:1px solid var(--line);background:none;color:var(--ink);font-size:16px";
  b.addEventListener("click", () => { sheet.hidden = true; sheet.style.display = "none"; after?.(); });
  sheet.firstElementChild.append(b);
}

item("📝 Post", "create-post");
item("📖 Story", "create-story");
item("🖼️ Photo / Video", "create-post", () => document.getElementById("postMedia").click());
sheet.style.display = "none";
document.body.append(sheet);

sheet.addEventListener("click", e => {
  if (e.target === sheet) { sheet.hidden = true; sheet.style.display = "none"; }
});
plus.addEventListener("click", e => {
  e.stopPropagation();
  sheet.hidden = false;
  sheet.style.display = "flex";
});
