import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, query, where, doc, getDoc, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const auth = getAuth(getApp()), db = getFirestore(getApp());
const strip = document.createElement("div");
strip.style.cssText = "display:flex;gap:10px;overflow-x:auto;padding:6px 12px";
document.querySelector(".topbar").after(strip);
let stops = [], friends = new Map(), run = 0;

const beat = () => {
  if (auth.currentUser && !document.hidden) {
    setDoc(doc(db, "presence", auth.currentUser.uid), { seen: Date.now() }).catch(e => console.warn("Presence:", e));
  }
};

function paint() {
  const online = [...friends.values()].filter(f => Date.now() - f.seen < 70000);
  strip.replaceChildren(...online.map(f => {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.screen = "chat";
    b.style.cssText = "border:0;border-radius:18px;padding:5px 12px;background:var(--surface);color:var(--ink);white-space:nowrap";
    b.textContent = "🟢 " + f.name;
    return b;
  }));
  strip.style.display = online.length ? "flex" : "none";
}

onAuthStateChanged(auth, user => {
  run++;
  stops.forEach(stop => stop());
  stops = [];
  friends = new Map();
  paint();
  if (!user) return;
  const mine = run, added = new Set();
  beat();
  stops.push(onSnapshot(query(collection(db, "connections"), where("members", "array-contains", user.uid)), snapshot => {
    snapshot.docs.map(d => d.data()).filter(c => c.status === "accepted").forEach(async c => {
      const id = c.members.find(m => m !== user.uid);
      if (added.has(id)) return;
      added.add(id);
      const profile = (await getDoc(doc(db, "users", id))).data();
      if (mine !== run) return;
      stops.push(onSnapshot(doc(db, "presence", id), s => {
        friends.set(id, { name: profile?.username || "Friend", seen: s.data()?.seen || 0 });
        paint();
      }, e => console.warn("Presence:", e)));
    });
  }));
});
setInterval(() => { beat(); paint(); }, 30000);
