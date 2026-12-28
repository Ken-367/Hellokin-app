// Inbox previews, unread counts, search, pin/mute/archive, copy, reply, dates and wallpaper.
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, query, orderBy, limit, onSnapshot }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const auth = getAuth(getApp()), db = getFirestore(getApp());
const $ = id => document.getElementById(id);
const inbox = $("hkChatConversations"), messages = $("hkChatMessages"), view = $("hkChatConversationView");
const input = $("hkChatMessageInput");
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);

document.head.append(el("style", { textContent: `
.cp-bar{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}.cp-bar input{flex:1 1 100%;box-sizing:border-box}
.cp-bar button.on{background:#ffb81c;color:#201810}
.cp-badge{background:#ffb81c;color:#201810;border-radius:20px;padding:1px 8px;font-size:12px;font-style:normal}
#hkChatConversations small{display:block;max-width:56vw;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.cp-day{align-self:center;font-size:12px;padding:3px 10px;border-radius:8px;background:#29231B;color:#f6ecd9}
.cp-menu{position:fixed;left:0;right:0;bottom:0;z-index:100000;background:#29231B;padding:8px;display:grid;gap:4px}
.cp-menu button{background:none;border:0;color:#f6ecd9;font:inherit;padding:14px;text-align:left}` }));

let uid = "", data = {}, latest = {}, stops = {}, filter = "all";
const key = () => "hkChatPlus:" + uid;
const save = () => { try { localStorage.setItem(key(), JSON.stringify(data)); } catch {} };
const prefs = id => data[id] ||= {};

function menu(actions) {
  document.querySelector(".cp-menu")?.remove();
  const box = el("div", { className: "cp-menu" });
  [...actions, ["Cancel", () => {}]].forEach(([label, run]) =>
    box.append(el("button", { type: "button", textContent: label, onclick: () => { box.remove(); run(); } })));
  document.body.append(box);
}

const search = el("input", { type: "search", placeholder: "Search chats" });
const bar = el("div", { className: "cp-bar" });
bar.append(search, ...["all", "unread", "archived"].map(name => el("button", {
  type: "button", textContent: name[0].toUpperCase() + name.slice(1), className: name === "all" ? "on" : "",
  onclick: e => { filter = name; bar.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === e.target)); paint(); }
})));
inbox?.before(bar);
search.oninput = () => paint();

function preview(m) {
  if (!m) return "Say hello";
  const text = /#voice$/.test(m.text) ? "🎤 Voice message"
    : /^https:\/\/res\.cloudinary\.com\//.test(m.text) ? (m.text.includes("/video/") ? "🎬 Video" : "📎 Attachment") : m.text;
  return (m.from === uid ? "You: " : "") + text;
}
function paint() {
  const rows = [...inbox.querySelectorAll("[data-chat-open]")];
  rows.forEach(row => {
    const id = row.dataset.chatOpen, p = prefs(id), items = latest[id] || [];
    if (!stops[id]) {
      stops[id] = onSnapshot(query(collection(db, "chats", id, "messages"), orderBy("t", "desc"), limit(30)),
        snap => { latest[id] = snap.docs.map(d => d.data()); paint(); }, () => {});
    }
    if (!view.hidden && messages.dataset.chat === id && items[0]) { p.read = items[0].t.toMillis(); save(); }
    const unread = items.filter(m => m.from !== uid && m.t.toMillis() > (p.read || 0)).length;
    const small = row.querySelector("small");
    const time = items[0] ? items[0].t.toDate().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
    small.textContent = preview(items[0]) + (time ? " · " + time : "");
    const mark = row.querySelector("b");
    mark.innerHTML = "";
    mark.append((p.pin ? "📌 " : "") + (p.mute ? "🔇 " : ""));
    if (unread && !p.mute) mark.append(el("i", { className: "cp-badge", textContent: unread > 29 ? "30+" : unread }));
    const match = row.querySelector("strong").textContent.toLowerCase().includes(search.value.trim().toLowerCase());
    const shown = match && (filter === "archived" ? p.archived : !p.archived) && (filter !== "unread" || unread);
    row.style.display = shown ? "" : "none";
    row.style.order = p.pin ? -1 : 0;
  });
  inbox.style.display = "flex";
  inbox.style.flexDirection = "column";
}

// Press and hold on a chat or a message
function hold(container, selector, run) {
  let timer, x, y, fired = false;
  const cancel = () => clearTimeout(timer);
  container.addEventListener("pointerdown", e => {
    const hit = e.target.closest(selector);
    fired = false;
    if (!hit || e.target.closest("audio, video")) return;
    x = e.clientX; y = e.clientY;
    timer = setTimeout(() => { fired = true; run(hit); }, 500);
  });
  container.addEventListener("pointermove", e => Math.hypot(e.clientX - x, e.clientY - y) > 10 && cancel());
  container.addEventListener("pointerup", cancel);
  container.addEventListener("pointercancel", cancel);
  container.addEventListener("contextmenu", e => e.target.closest(selector) && e.preventDefault());
  container.addEventListener("click", e => { if (fired) { e.stopPropagation(); e.preventDefault(); fired = false; } }, true);
}
hold(inbox, "[data-chat-open]", row => {
  const p = prefs(row.dataset.chatOpen);
  const toggle = name => () => { p[name] = !p[name]; save(); paint(); };
  menu([[p.pin ? "Unpin" : "Pin", toggle("pin")], [p.mute ? "Unmute" : "Mute", toggle("mute")],
    [p.archived ? "Unarchive" : "Archive", toggle("archived")]]);
});
hold(messages, ".hk-chat-bubble", bubble => {
  const text = bubble.querySelector("p");
  const link = text.querySelector("img, video, audio, a");
  const content = link ? link.currentSrc || link.src || link.href : text.textContent;
  menu([
    ["Reply", () => {
      const quote = link ? "Attachment" : content.replace(/^↪[^\n]*\n/, "").replace(/\s+/g, " ").slice(0, 80);
      input.value = "↪ " + quote + "\n" + input.value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus();
    }],
    [link ? "Copy link" : "Copy", () => navigator.clipboard.writeText(content).catch(() => alert("Could not copy."))]
  ]);
});

const dates = new MutationObserver(() => {
  dates.disconnect();
  messages.querySelectorAll(".cp-day").forEach(d => d.remove());
  let last = "";
  messages.querySelectorAll(".hk-chat-bubble").forEach(b => {
    const date = new Date(Number(b.dataset.t)), day = date.toDateString();
    if (day === last || !Number(b.dataset.t)) return;
    last = day;
    const today = new Date(), yesterday = new Date(Date.now() - 86400000);
    b.before(el("div", { className: "cp-day", textContent:
      day === today.toDateString() ? "Today" : day === yesterday.toDateString() ? "Yesterday" : date.toLocaleDateString() }));
  });
  dates.observe(messages, { childList: true });
  paint();
});
dates.observe(messages, { childList: true });
new MutationObserver(() => paint()).observe(inbox, { childList: true });

const WALLS = { "Default": "", "Cream": "#f6ecd9", "Charcoal": "#1c1915", "Amber": "#6b4708", "Forest": "#173d32" };
function wallpaper() { messages.style.backgroundColor = WALLS[data.wall] || ""; }
view.querySelector(".hk-chat-conversation-header")?.append(el("button", {
  type: "button", textContent: "⋮", ariaLabel: "Chat options", style: "margin-left:auto;background:none;border:0;color:inherit;font-size:24px",
  onclick: () => menu(Object.keys(WALLS).map(name => ["Wallpaper: " + name, () => { data.wall = name; save(); wallpaper(); }]))
}));

onAuthStateChanged(auth, user => {
  Object.values(stops).forEach(stop => stop());
  stops = {}; latest = {}; data = {};
  uid = user?.uid || "";
  if (!user) return;
  try { data = JSON.parse(localStorage.getItem(key())) || {}; } catch {}
  wallpaper();
  paint();
});
