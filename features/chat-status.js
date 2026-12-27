import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = id => document.getElementById(id);
const view = $("hkChatConversationView"), list = $("hkChatMessages"), input = $("hkChatMessageInput");
const label = view.querySelector("header small");
let chat = "", stop, other = {}, typingTimer, typing = false;

document.head.insertAdjacentHTML("beforeend", "<style>.wa-tick{margin-left:5px;font-size:11px}.wa-tick.read{color:#0369a1;font-weight:800}</style>");

const me = () => getAuth(getApp()).currentUser?.uid;

function beat() {
  if (!me() || !chat || view.hidden || document.hidden || !view.getClientRects().length) return;
  setDoc(doc(getFirestore(getApp()), "chats", chat, "status", me()), { seen: Date.now(), typing })
    .catch(error => console.warn("Chat status:", error));
}

function paint() {
  const online = Date.now() - (other.seen || 0) < 40000;
  label.textContent = online && other.typing ? "typing..." : online ? "online"
    : other.seen ? "last seen " + new Date(other.seen).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : "Private conversation";
  list.querySelectorAll(".hk-chat-bubble.own").forEach(bubble => {
    let tick = bubble.querySelector(".wa-tick");
    if (!tick) {
      tick = document.createElement("span");
      bubble.append(tick);
    }
    const read = (other.seen || 0) >= Number(bubble.dataset.t);
    tick.className = "wa-tick" + (read ? " read" : "");
    tick.textContent = read ? "✓✓" : "✓";
  });
}

function watch() {
  const id = view.hidden ? "" : list.dataset.chat || "";
  if (id === chat) return;
  stop?.();
  chat = id;
  other = {};
  typing = false;
  label.textContent = "Private conversation";
  const friend = id.split("_").find(uid => uid !== me());
  if (!friend) return;
  stop = onSnapshot(doc(getFirestore(getApp()), "chats", id, "status", friend),
    snapshot => { other = snapshot.data() || {}; paint(); },
    error => console.warn("Chat status:", error));
  beat();
}

new MutationObserver(() => { watch(); paint(); beat(); }).observe(list, { childList: true });
new MutationObserver(() => { if (view.hidden) list.dataset.chat = ""; watch(); }).observe(view, { attributes: true, attributeFilter: ["hidden"] });

input.addEventListener("input", () => {
  if (!typing) { typing = true; beat(); }
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => { typing = false; beat(); }, 2000);
});
setInterval(() => { beat(); paint(); }, 15000);
