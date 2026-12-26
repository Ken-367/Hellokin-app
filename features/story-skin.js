const $ = s => document.querySelector(s);
const make = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text || "" });
const editor = $("#storyEditor");
const tools = editor.querySelector(".story-editor-tools");
const select = $("#storyAudience");

document.head.append(make("style", "", `
#storyEditor:not([hidden]){position:fixed;inset:0;z-index:100;background:#0d0b09;color:#fff;display:flex;flex-direction:column;margin:0;padding:8px;box-sizing:border-box;--ring:#f59e0b}
#storyEditor .story-editor-top{display:flex;justify-content:space-between;align-items:center;padding:6px}
#storyEditor .story-editor-top button{background:none;border:0;color:#fff}
#storyEditorStage{flex:1!important;min-height:0!important;height:auto!important;width:100%!important;margin:0!important;position:relative;overflow:hidden;border:3px solid var(--ring);border-radius:28px;box-shadow:0 0 18px var(--ring)}
#storyEditorStage .story-editor-media{width:100%;height:100%;object-fit:contain}
.sk-rail{position:absolute;right:16px;top:70px;display:flex;flex-direction:column;gap:12px;z-index:2}
.sk-rail button{width:46px;height:46px;border-radius:50%;border:0;background:#000a;color:#fff;font-size:18px}
#storyEditor .story-editor-tools{margin:0;padding:8px 0;background:none;border:0}
.sk-panel{display:none;padding:6px 0;gap:8px;flex-wrap:wrap;justify-content:center}
.sk-panel.open{display:flex}
.sk-pills{display:flex;gap:8px;justify-content:center}
.sk-pills button{border:1px solid #fff5;border-radius:20px;background:none;color:#fff;padding:8px 14px}
.sk-pills button.on{background:var(--ring);border-color:var(--ring);color:#111}
#storyPublish{margin-top:10px;border-radius:30px}
#storyAudience,label[for=storyAudience],label[for=storyTextInput],.story-tool-label{display:none!important}
`));

const textPanel = make("div", "sk-panel");
textPanel.append(tools.querySelector(".story-text-entry"));
const rows = [...tools.querySelectorAll(".story-tool-row")];
const panels = [textPanel, ...rows.map(row => {
  const panel = make("div", "sk-panel");
  panel.append(row);
  return panel;
})];
tools.prepend(...panels);

const toggle = panel => panels.forEach(p => p.classList.toggle("open", p === panel && !p.classList.contains("open")));
const rail = make("div", "sk-rail");
["Aa", "😊", "★"].forEach((icon, i) => {
  const button = make("button", "", icon);
  button.type = "button";
  button.setAttribute("aria-label", ["Add text", "Emojis", "Stickers"][i]);
  button.onclick = () => toggle(panels[i]);
  rail.append(button);
});
editor.append(rail);
rows.forEach(row => row.addEventListener("click", () => toggle(null)));

const colors = { public: "#f59e0b", friends: "#34d399", onlyMe: "#a8a29e" };
const pills = make("div", "sk-pills");
const choose = value => {
  select.value = value;
  editor.style.setProperty("--ring", colors[value]);
  [...pills.children].forEach(b => b.classList.toggle("on", b.dataset.value === value));
};
[["public", "Public"], ["friends", "Friends"], ["onlyMe", "Only me"]].forEach(([value, label]) => {
  const button = make("button", "", label);
  button.type = "button";
  button.dataset.value = value;
  button.onclick = () => choose(value);
  pills.append(button);
});
$("#storyPublish").before(pills);
$("#storyPublish").textContent = "Share story";
choose(select.value || "public");

const musicInput = Object.assign(make("input"), { type: "file", accept: "audio/*", id: "storyMusic", hidden: true });
const musicButton = make("button");
musicButton.type = "button";
musicButton.setAttribute("aria-label", "Add music");
musicButton.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
musicButton.onclick = () => {
  if ($("#storyEditorStage video")) $("#storyEditorMessage").textContent = "Music works with photos only.";
  else musicInput.click();
};
musicInput.onchange = () => {
  const file = musicInput.files[0];
  musicButton.style.background = file ? "#f59e0b" : "";
  $("#storyEditorMessage").textContent = file ? "Music: " + file.name : "";
};
rail.append(musicButton, musicInput);
