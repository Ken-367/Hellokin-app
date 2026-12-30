// Disappearing messages and group chats.
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, query, where, doc, getDoc, getDocs, setDoc, addDoc, deleteDoc,
  onSnapshot, serverTimestamp, Timestamp, limit } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const auth = getAuth(getApp()), db = getFirestore(getApp());
const $ = id => document.getElementById(id);
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const css = "border:0;border-radius:24px;padding:12px 18px;margin:4px;background:#202c33;color:#fff;font:inherit";
const btn = (label, run) => el("button", { type: "button", textContent: label, onclick: run, style: css });
const names = new Map();
async function nameOf(id) {
  if (!names.has(id)) names.set(id, (await getDoc(doc(db, "users", id))).data()?.username || "Friend");
  return names.get(id);
}
function sheet(title, onClose) {
  const box = el("div");
  box.style.cssText = "position:fixed;inset:0;z-index:100000;display:flex;flex-direction:column;background:#0b141a;color:#e9edef;padding:10px";
  const head = el("div");
  head.append(btn("←", () => { onClose?.(); box.remove(); }), el("strong", { textContent: title }));
  const body = el("div");
  body.style.cssText = "flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:6px";
  box.append(head, body);
  document.body.append(box);
  return { box, body };
}
const oops = error => { console.warn(error); alert("That did not work. Check your connection and Firebase rules."); };

// ---- Disappearing messages ----
const DAY = 86400000;
const timerDoc = chat => doc(db, "chats", chat, "settings", "timer");
let watching = "", stop, timer = { ms: 0, since: 0 };

async function clean() {
  const chat = watching;
  if (!chat || !timer.ms) return;
  const cutoff = Date.now() - timer.ms;
  $("hkChatMessages").querySelectorAll(".hk-chat-bubble").forEach(b => {
    const t = Number(b.dataset.t);
    if (t > timer.since && t < cutoff) b.remove();
  });
  if (cutoff <= timer.since) return;
  const old = await getDocs(query(collection(db, "chats", chat, "messages"),
    where("t", ">", Timestamp.fromMillis(timer.since)), where("t", "<", Timestamp.fromMillis(cutoff)), limit(50)));
  old.forEach(d => deleteDoc(d.ref).catch(console.warn));
}
setInterval(() => {
  const chat = $("hkChatConversationView").hidden ? "" : $("hkChatMessages").dataset.chat || "";
  if (chat !== watching) {
    stop?.();
    watching = chat;
    timer = { ms: 0, since: 0 };
    if (chat) stop = onSnapshot(timerDoc(chat), s => { timer = s.data() || { ms: 0, since: 0 }; clean().catch(console.warn); }, console.warn);
  }
}, 1000);
setInterval(() => clean().catch(console.warn), 30000);

function disappearing() {
  const chat = $("hkChatMessages").dataset.chat;
  if (!chat) return alert("Send a message first.");
  const { box, body } = sheet("Disappearing messages");
  body.append(el("p", { textContent: "New messages in this chat are removed after the time you pick. Affects both of you." }));
  [["24 hours", DAY], ["7 days", 7 * DAY], ["90 days", 90 * DAY], ["Off", 0]].forEach(([label, ms]) =>
    body.append(btn(label + (watching === chat && timer.ms === ms ? " ✓" : ""), () =>
      setDoc(timerDoc(chat), { ms, since: Date.now() }).then(() => box.remove()).catch(oops))));
}

// ---- Groups ----
async function newGroup() {
  const me = auth.currentUser.uid, { box, body } = sheet("New group");
  const title = el("input", { placeholder: "Group name", maxLength: 40, style: css });
  body.append(title);
  const links = await getDocs(query(collection(db, "connections"), where("members", "array-contains", me)));
  const friends = links.docs.map(d => d.data()).filter(c => c.status === "accepted").map(c => c.members.find(m => m !== me));
  if (!friends.length) return body.append(el("p", { textContent: "Add some friends first." }));
  for (const id of friends) {
    const row = el("label", { style: css });
    row.append(el("input", { type: "checkbox", value: id }), " " + await nameOf(id));
    body.append(row);
  }
  body.append(btn("Create group", async () => {
    const picked = [...body.querySelectorAll("input:checked")].map(i => i.value);
    if (!title.value.trim() || !picked.length) return alert("Add a name and pick friends.");
    try {
      const name = title.value.trim();
      const ref = await addDoc(collection(db, "groups"), { name, owner: me, members: [me, ...picked], t: Date.now() });
      box.remove();
      openGroup(ref.id, name);
    } catch (error) { oops(error); }
  }));
}

function openGroup(id, name) {
  let off;
  const { box, body } = sheet(name, () => off?.());
  const form = el("form", { style: "display:flex;gap:6px" });
  const input = el("input", { placeholder: "Message", maxLength: 1000, style: css + ";flex:1;min-width:0" });
  form.append(input, el("button", { textContent: "➤", style: css + ";background:#25d366" }));
  box.append(form);
  form.onsubmit = e => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    addDoc(collection(db, "groups", id, "messages"), { from: auth.currentUser.uid, text, t: serverTimestamp() }).catch(oops);
  };
  let version = 0;
  off = onSnapshot(collection(db, "groups", id, "messages"), async snapshot => {
    const mine = ++version, me = auth.currentUser.uid;
    const all = snapshot.docs.map(d => d.data({ serverTimestamps: "estimate" })).sort((a, b) => a.t.toMillis() - b.t.toMillis());
    const rows = await Promise.all(all.map(async m => {
      const own = m.from === me;
      return el("div", { textContent: (own ? "" : await nameOf(m.from) + "\n") + m.text,
        style: `white-space:pre-wrap;overflow-wrap:anywhere;max-width:80%;padding:8px 12px;border-radius:12px;align-self:${own ? "flex-end" : "flex-start"};background:${own ? "#144d37" : "#202c33"}` });
    }));
    if (mine !== version) return;
    body.replaceChildren(...rows);
    body.scrollTop = body.scrollHeight;
  }, oops);
}

async function groupList() {
  const { box, body } = sheet("Groups");
  body.append(btn("New group", () => { box.remove(); newGroup().catch(oops); }));
  const found = await getDocs(query(collection(db, "groups"), where("members", "array-contains", auth.currentUser.uid)));
  found.forEach(d => body.append(btn(d.data().name, () => { box.remove(); openGroup(d.id, d.data().name); })));
}
document.querySelector(".cp-bar").append(btn("Groups", () => groupList().catch(oops)));

// Take over the two menu items
document.addEventListener("click", event => {
  const item = event.target.closest(".cp-menu button");
  const run = { "New group": () => newGroup().catch(oops), "Disappearing messages": disappearing }[item?.textContent];
  if (!run) return;
  event.stopImmediatePropagation();
  item.closest(".cp-menu").remove();
  run();
}, true);

// @name tagging in groups
import { doc as docAt, getDoc as getOne } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
const openGroupBase = openGroup;
openGroup = function (id, name) {
  openGroupBase(id, name);
  const input = [...document.querySelectorAll('input[placeholder="Message"]')].at(-1);
  const form = input.closest("form"), box = form.parentElement;
  const picks = document.createElement("div");
  picks.style.cssText = "max-height:35vh;overflow:auto";
  form.before(picks);
  let names = [];
  const mark = () => box.querySelectorAll("div").forEach(row => {
    if (row.childElementCount || !names.some(n => row.textContent.includes("@" + n))) return;
    let parts = [row.textContent];
    names.forEach(n => {
      parts = parts.flatMap(p => typeof p !== "string" ? [p] : p.split("@" + n).flatMap((s, i) => {
        if (!i) return [s];
        const tag = document.createElement("b");
        tag.textContent = "@" + n;
        tag.style.color = "#53bdeb";
        return [tag, s];
      }));
    });
    row.replaceChildren(...parts);
  });
  getOne(docAt(db, "groups", id)).then(async group => {
    const others = group.data().members.filter(m => m !== auth.currentUser.uid);
    names = await Promise.all(others.map(m => nameOf(m)));
    mark();
    new MutationObserver(mark).observe(box, { childList: true, subtree: true });
  }).catch(oops);
  input.addEventListener("input", () => {
    const found = input.value.match(/@([^@]*)$/);
    const list = found ? names.filter(n => n.toLowerCase().startsWith(found[1].toLowerCase())) : [];
    picks.replaceChildren(...list.map(n => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = "@" + n;
      b.style.cssText = "display:block;width:100%;padding:12px;border:0;text-align:left;background:#29231b;color:#f5efe3;font:inherit";
      b.onclick = () => {
        input.value = input.value.slice(0, found.index) + "@" + n + " ";
        picks.replaceChildren();
        input.focus();
      };
      return b;
    }));
  });
  form.addEventListener("submit", () => picks.replaceChildren());
};
