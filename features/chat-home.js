// WhatsApp-style chat list.
const view = document.getElementById("hkChatListView");
const friends = document.getElementById("hkChatFriends").closest(".hk-chat-section");
const open = '#chatPage.active #hkChatListView:not([hidden])';
const icon = d => `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
document.head.insertAdjacentHTML("beforeend", `<style>
body:has(${open}) .topbar, #chatPage:has(#hkChatListView:not([hidden])) .hk-back-button,
#hkChatListView .hk-chat-heading, #hkChatListView .hk-chat-section > h2, #hkChatListView .hk-chat-section > h3{display:none!important}
#hkChatListView{padding-bottom:150px}
#hkChatConversations > *{border:0!important;background:transparent!important;margin:0!important;border-radius:0!important}
#hkChatListView .wh-hide{display:none}
.wh-top{display:flex;align-items:center;gap:8px;margin-bottom:12px;font-size:24px;font-weight:700}
.wh-top span{flex:1}.wh-top b{color:#f59e0b}
.wh-top button,.wh-tabs button{background:none;border:0;color:inherit;font:inherit;padding:8px}
.wh-new{position:fixed;right:18px;bottom:96px;width:58px;height:58px;border:0;border-radius:18px;background:#f59e0b;color:#241a0c;display:grid;place-items:center;z-index:20}
.wh-tabs{position:fixed;left:0;right:0;bottom:0;z-index:20;display:flex;justify-content:space-around;padding:8px 0 calc(8px + env(safe-area-inset-bottom));background:#29231b;color:#a89a88;border-top:1px solid #8883}
.wh-tabs button{display:grid;justify-items:center;font-size:12px}.wh-tabs .on{color:#f59e0b}
</style>`);
const go = screen => document.querySelector(`[data-screen="${screen}"]`)?.click();
const button = (html, label, run, cls = "") => {
  const b = document.createElement("button");
  b.type = "button"; b.innerHTML = html; b.ariaLabel = label; b.className = cls; b.onclick = run;
  return b;
};
const top = document.createElement("div");
top.className = "wh-top";
top.innerHTML = "<span>Hello<b>kin</b></span>";
top.append(
  button(icon("M3 8h4l2-3h6l2 3h4v12H3zM12 10a4 4 0 1 0 0 8 4 4 0 0 0 0-8"), "New story", () => go("create-story")),
  button(icon("M12 5h.01M12 12h.01M12 19h.01"), "Settings", () => go("settings")));
view.prepend(top);

friends.classList.add("wh-hide");
const fresh = button(icon("M4 4h16v13H9l-5 4zM12 7v7M8.5 10.5h7"), "New chat", () => {
  friends.classList.toggle("wh-hide");
  friends.scrollIntoView({ behavior: "smooth" });
}, "wh-new");
const tabs = document.createElement("div");
tabs.className = "wh-tabs";
[["Chats", "M4 4h16v13H9l-5 4z", () => scrollTo(0, 0)],
 ["Updates", "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6", () => go("stories")],
 ["Groups", "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21a7 7 0 0 1 14 0M17 4a4 4 0 0 1 0 7M18 15a7 7 0 0 1 4 6",
   () => [...document.querySelectorAll(".cp-bar button")].find(b => b.textContent === "Groups")?.click()],
 ["Calls", "M5 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A18 18 0 0 1 3 5a2 2 0 0 1 2-2",
   () => alert("Call history is not ready yet. Open a chat to call.")]
].forEach(([name, d, run], i) => tabs.append(button(icon(d) + name, name, run, i ? "" : "on")));
view.append(fresh, tabs);
const sub = document.createElement("div");
sub.className = "wh-sub";
sub.style.cssText = "display:flex;align-items:center;gap:12px;margin:0 0 12px;font-size:20px;font-weight:700";
const back = button(icon("m12 19-7-7 7-7M19 12H5"), "Back", () => go("home"));
back.style.cssText = "background:none;border:0;color:inherit;padding:6px 6px 6px 0";
sub.append(back, "Conversations");
top.after(sub);

// Amber look (C)
document.head.insertAdjacentHTML("beforeend", `<style>
body:has(${open}){background:#17140f!important}
#hkChatListView{color:#f5efe3}
#hkChatListView .wh-top{background:#f2a93b;color:#211703;margin:0 calc(50% - 50vw) 12px;padding:12px 16px}
#hkChatListView .wh-top b{color:inherit}
</style>`);
top.querySelector("span").textContent = "Chats";
top.prepend(back);
sub.remove();

// Three-dot menu
document.head.insertAdjacentHTML("beforeend", `<style>
#hkChatListView .wh-top{position:relative}
#hkWhMenu{position:absolute;right:8px;top:52px;z-index:30;min-width:190px;padding:8px 0;border-radius:14px;background:#2b261e;box-shadow:0 8px 24px #0008}
#hkWhMenu:not([hidden]){display:grid}
#hkWhMenu button{color:#f5efe3;font-size:16px;font-weight:400;text-align:left;padding:12px 18px}
</style>`);
const menu = document.createElement("div");
menu.id = "hkWhMenu";
menu.hidden = true;
menu.append(
  button("New chat", "New chat", () => fresh.click()),
  button("Groups", "Groups", () => [...document.querySelectorAll(".cp-bar button")].find(b => b.textContent === "Groups")?.click()),
  button("Settings", "Settings", () => go("settings")));
const dots = top.querySelector('[aria-label="Settings"]');
dots.ariaLabel = "Menu";
dots.onclick = event => { event.stopPropagation(); menu.hidden = !menu.hidden; };
top.append(menu);
document.addEventListener("click", () => { menu.hidden = true; });

// Same boxed back arrow as People
{
  document.head.insertAdjacentHTML("beforeend", `<style>
  #chatPage #hkChatListView .wh-top .hk-back-button.hk-back-button{display:inline-flex!important;align-items:center;justify-content:center;color:inherit!important}
  </style>`);
  const svg = document.querySelector('svg[class*="hk-arrow-big-left"]');
  const box = b => {
    b.classList.add("hk-back-button");
    b.removeAttribute("style");
  };
  if (svg) {
    [back, document.getElementById("hkChatBack")].forEach(box);
    const paint = () => document.querySelectorAll("button").forEach(b => {
      if (b.querySelector('svg[class*="hk-arrow-big-left"]') && !b.classList.contains("hk-back-button")) box(b);
    });
    paint();
    new MutationObserver(paint).observe(document.body, { childList: true, subtree: true });
  }
}

// Boxed arrow for top-left back and close buttons
{
  const svg = document.querySelector('svg[class*="hk-arrow-big-left"]');
  let waiting = false;
  const paint = () => {
    waiting = false;
    document.querySelectorAll("button:not(.hk-back-button)").forEach(b => {
      const isBack = /^[←‹✕×]$/.test(b.textContent.trim()) || /^(back|close)/i.test(b.getAttribute("aria-label") || "");
      const r = b.getBoundingClientRect();
      if (!isBack || !r.width || r.left > 90 || r.top > 130) return;
      b.classList.add("hk-back-button");
      b.style.background = b.style.border = b.style.padding = b.style.borderRadius = "";
      b.innerHTML = svg.outerHTML;
    });
  };
  if (svg) new MutationObserver(() => {
    if (!waiting) { waiting = true; setTimeout(paint, 100); }
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "class"] });
}

// Stronger light theme for Chat and People
document.head.insertAdjacentHTML("beforeend", `<style>
html[data-theme="light"] body:has(:is(#chatPage,#peoplePage).active){background:#fff8ec!important}
html[data-theme="light"] :is(#chatPage#chatPage,#peoplePage#peoplePage),
html[data-theme="light"] #chatPage#chatPage :is(section,#hkChatListView,#hkChatConversationView,#hkChatMessageForm){background:#fff8ec!important;color:#29231b!important}
html[data-theme="light"] #chatPage#chatPage #hkChatMessages:not([style*="background"]){background-color:#fff8ec!important}
html[data-theme="light"] #chatPage#chatPage :is(#hkChatConversations strong,#hkChatConversations small,.cp-bar button:not(.on),.cp-bar input){color:#29231b!important}
html[data-theme="light"] #peoplePage#peoplePage :is(h1,h2,h3,p,strong,span,button){color:#29231b!important}
html[data-theme="light"] #peoplePage#peoplePage :is(.people-requests-card,.people-member-card,.people-tabs){background:#fff!important;border:1px solid #f2a93b!important}
html[data-theme="light"] #peoplePage#peoplePage :is(.people-tabs .active,.people-action-button){background:#f2a93b!important}
html[data-theme="light"] :is(.topbar,.bottom-nav){background:#fff!important}
html[data-theme="light"] :is(.topbar,.bottom-nav) :is(span,small,button){color:#29231b}
</style>`);

// Chats header arrow and light theme fixes
{
  const svg = document.querySelector('svg[class*="hk-arrow-big-left"]');
  if (svg) {
    back.innerHTML = svg.outerHTML;
    back.classList.add("hk-back-button");
    back.removeAttribute("style");
  }
  document.head.insertAdjacentHTML("beforeend", `<style>
  html[data-theme="light"] body .hk-back-button.hk-back-button{background:#fff!important;color:#29231b!important;border:2px solid #b86e00!important;opacity:1!important}
  html[data-theme="light"] body .hk-back-button.hk-back-button svg{color:#29231b!important;opacity:1!important}
  html[data-theme="light"]:has(#chatPage.active),
  html[data-theme="light"] body:has(#chatPage.active),
  html[data-theme="light"] body:has(#chatPage.active) main{background:#fff8ec!important}
  html[data-theme="light"] #chatPage#chatPage.active,
  html[data-theme="light"] #chatPage#chatPage #hkChatListView{background:#fff8ec!important;min-height:100dvh}
  html[data-theme="light"] .wh-tabs{background:#fff!important;color:#29231b!important}
  html[data-theme="light"] .wh-tabs .on{color:#8a5300!important}
  </style>`);
}
