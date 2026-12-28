// Inbox previews, unread counts, search, pin/mute/archive, copy, reply, dates and wallpaper.
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, query, orderBy, limit, onSnapshot, doc, getDoc, getDocs, setDoc }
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
    if (Number(b.dataset.t) <= (prefs(messages.dataset.chat).cleared || 0)) return b.remove();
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

function sheet(title, ...nodes) {
  document.querySelector(".cp-sheet")?.remove();
  const box = el("div", { className: "cp-sheet" });
  box.style.cssText = "position:fixed;inset:0;z-index:100000;background:#1c1915;color:#f6ecd9;overflow:auto;padding:12px";
  box.append(el("button", { type: "button", textContent: "← " + title, onclick: () => box.remove(), style: "background:none;border:0;color:inherit;font:inherit;font-size:20px;padding:8px 0" }), ...nodes);
  document.body.append(box);
  return box;
}
const history = async id => (await getDocs(query(collection(db, "chats", id, "messages"), orderBy("t", "desc"), limit(300))))
  .docs.map(d => d.data()).filter(m => m.t.toMillis() > (prefs(id).cleared || 0));
const linkIn = m => m.text.match(/https?:\/\/[^\s#]+/)?.[0];
const uploaded = url => url.startsWith("https://res.cloudinary.com/");
function anchor(url, label) {
  const a = el("a", { href: url, target: "_blank", rel: "noopener", textContent: label });
  a.style.cssText = "display:block;color:#ffb81c;padding:10px 0;word-break:break-all";
  return a;
}
async function contact(id, other, name) {
  const box = sheet("Contact", el("p", { textContent: "Loading..." }));
  const user = (await getDoc(doc(db, "users", other))).data() || {};
  const photo = el("img", { src: user.photoURL || "assets/default-avatar.png" });
  photo.style.cssText = "width:150px;height:150px;border-radius:50%;object-fit:cover;display:block;margin:20px auto";
  box.lastChild.replaceWith(photo);
  box.append(el("h2", { textContent: name, style: "text-align:center" }),
    el("p", { textContent: user.username ? "@" + user.username : "", style: "text-align:center" }));
}
async function shared(id) {
  const tabs = el("div"), list = el("div");
  sheet("Media, links and documents", tabs, list);
  const all = (await history(id)).filter(linkIn);
  const isMedia = url => uploaded(url) && /\.(jpe?g|png|gif|webp|mp4|webm|mov)$/i.test(url);
  const groups = { Media: isMedia, Documents: url => uploaded(url) && !isMedia(url), Links: url => !uploaded(url) };
  const show = name => {
    const found = all.map(linkIn).filter(groups[name]);
    list.replaceChildren(...found.map(url => {
      if (name !== "Media") return anchor(url, decodeURIComponent(name === "Links" ? url : url.split("/").pop()));
      const video = /\.(mp4|webm|mov)$/i.test(url);
      const node = el(video ? "video" : "img", { src: url, controls: video });
      node.style.cssText = "width:33.3%;aspect-ratio:1;object-fit:cover";
      return node;
    }));
    if (!found.length) list.textContent = "Nothing here in the latest 300 messages.";
  };
  Object.keys(groups).forEach(name => tabs.append(el("button", { type: "button", textContent: name, onclick: () => show(name), style: "padding:10px 16px;margin:8px 6px 8px 0" })));
  show("Media");
}
async function find(id) {
  const box = el("input", { type: "search", placeholder: "Search this chat", style: "width:100%;box-sizing:border-box;padding:12px" }), results = el("div");
  sheet("Search", box, results);
  const all = (await history(id)).filter(m => !linkIn(m) || !uploaded(linkIn(m)));
  box.oninput = () => {
    const term = box.value.trim().toLowerCase();
    results.replaceChildren(...(term ? all.filter(m => m.text.toLowerCase().includes(term)) : []).map(m =>
      el("p", { textContent: m.t.toDate().toLocaleDateString() + " · " + (m.from === uid ? "You: " : "") + m.text, style: "white-space:pre-wrap" })));
  };
}
async function block(other, name) {
  if (!confirm("Block " + name + "?")) return;
  try {
    await setDoc(doc(db, "blocks", uid + "_" + other), { by: uid, blocked: other, name });
    alert(name + " is blocked. Unblock in Settings, then Privacy.");
  } catch { alert("Could not block. Add the blocking rules in Firebase first."); }
}
view.querySelector('[aria-label="Chat options"]').onclick = () => {
  const id = messages.dataset.chat;
  if (!id) return alert("Send a message first.");
  const other = id.split("_").find(part => part !== uid), name = $("hkChatActiveName").textContent, p = prefs(id);
  menu([
    ["New group", () => soon("Groups")],
    ["View contact", () => contact(id, other, name)],
    ["Media, links and documents", () => shared(id)],
    ["Search", () => find(id)],
    [p.mute ? "Unmute" : "Mute", () => { p.mute = !p.mute; save(); paint(); }],
    ["Disappearing messages", () => soon("Disappearing messages")],
    ["Chat theme", () => menu(Object.keys(WALLS).map(w => [w, () => { data.wall = w; save(); wallpaper(); }]))],
    ["More", () => menu([
      [p.pin ? "Unpin" : "Pin", () => { p.pin = !p.pin; save(); paint(); }],
      [p.archived ? "Unarchive" : "Archive", () => { p.archived = !p.archived; save(); paint(); }],
      ["Block", () => block(other, name)],
      ["Clear chat on this phone", () => {
        if (!confirm("Hide these messages on this phone? The other person keeps them.")) return;
        p.cleared = Date.now(); save();
        messages.querySelectorAll(".hk-chat-bubble, .cp-day").forEach(n => n.remove());
      }]
    ])]
  ]);
};

function soon(name) { alert(name + " is not ready yet."); }
const options = view.querySelector('[aria-label="Chat options"]');
[["Video call", "M3 6h12v12H3zM15 10l6-3v10l-6-3"],
 ["Voice call", "M5 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A18 18 0 0 1 3 5a2 2 0 0 1 2-2"]].forEach(([name, d]) => {
  const b = el("button", { type: "button", className: "wa-call", ariaLabel: name, onclick: () => soon(name) });
  b.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="${d}"/></svg>`;
  options.before(b);
});

onAuthStateChanged(auth, user => {
  Object.values(stops).forEach(stop => stop());
  stops = {}; latest = {}; data = {};
  uid = user?.uid || "";
  if (!user) return;
  try { data = JSON.parse(localStorage.getItem(key())) || {}; } catch {}
  wallpaper();
  paint();
});

// Swipe a message to the right to reply
{
  let bubble, x = 0, y = 0;
  document.head.insertAdjacentHTML("beforeend", "<style>#hkChatMessages .hk-chat-bubble{touch-action:pan-y}</style>");
  const reset = () => { if (bubble) bubble.style.transform = ""; bubble = null; };
  messages.addEventListener("pointerdown", e => {
    bubble = e.target.closest("audio, video") ? null : e.target.closest(".hk-chat-bubble");
    x = e.clientX; y = e.clientY;
  });
  messages.addEventListener("pointermove", e => {
    if (!bubble) return;
    const dx = e.clientX - x, dy = Math.abs(e.clientY - y);
    bubble.style.transform = dx > 0 && dx > dy ? `translateX(${Math.min(dx, 80)}px)` : "";
  });
  messages.addEventListener("pointerup", e => {
    const dx = e.clientX - x;
    if (bubble && dx > 60 && dx > Math.abs(e.clientY - y)) {
      const p = bubble.querySelector("p");
      const quote = p.querySelector("img, video, audio, a") ? "Attachment"
        : p.textContent.replace(/^↪[^\n]*\n/, "").replace(/\s+/g, " ").slice(0, 80);
      input.value = "↪ " + quote + "\n" + input.value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus();
    }
    reset();
  });
  messages.addEventListener("pointercancel", reset);
}
