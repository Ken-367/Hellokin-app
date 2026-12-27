import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, getDocs, doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const page = document.getElementById("searchPage");
const input = page.querySelector('input[type="search"]');
const results = document.createElement("div");
input.after(results);
let data, loadedAt = 0, turn = 0;

async function load() {
  if (data && Date.now() - loadedAt < 60000) return data;
  const db = getFirestore(getApp());
  const [users, posts] = await Promise.all([getDocs(collection(db, "users")), getDocs(collection(db, "posts"))]);
  loadedAt = Date.now();
  data = { users: users.docs.map(d => ({ id: d.id, ...d.data() })), posts: posts.docs.map(d => d.data()) };
  return data;
}

function row(title, detail, uid) {
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.openProfile = uid;
  b.style.cssText = "display:block;width:100%;text-align:left;padding:12px;margin-top:8px;border:1px solid var(--line);border-radius:14px;background:var(--surface);color:var(--ink)";
  const name = document.createElement("strong");
  name.textContent = title;
  const small = document.createElement("small");
  small.style.display = "block";
  small.textContent = detail;
  b.append(name, small);
  return b;
}

const explore = [
  ["💼 Jobs", [["Jobberman", "https://www.jobberman.com"], ["MyJobMag", "https://www.myjobmag.com"], ["LinkedIn Jobs", "https://www.linkedin.com/jobs"]]],
  ["🎮 Gaming Hub", [["Poki games", "https://poki.com"], ["CrazyGames", "https://www.crazygames.com"]]],
  ["📚 Learning", [["JAMB", "https://www.jamb.gov.ng"], ["Khan Academy", "https://www.khanacademy.org"]]],
  ["⚽ Sports", [["BBC Sport", "https://www.bbc.com/sport"], ["Goal", "https://www.goal.com"]]],
  ["🎵 Music", [["Audiomack", "https://audiomack.com"], ["Boomplay", "https://www.boomplay.com"]]],
  ["📰 News", [["BBC News", "https://www.bbc.com/news"]]]
];
const pages = [["Chat", "chat"], ["Reels", "reels"], ["People and friends", "people"], ["Stories", "stories"], ["Create post", "create-post"], ["Create story", "create-story"], ["Notifications", "notifications"], ["Settings", "settings"], ["Privacy", "privacy"], ["Security", "security"], ["Help", "help"]];
const cardStyle = "display:block;width:100%;box-sizing:border-box;text-align:left;padding:12px;margin-top:8px;border:1px solid var(--line);border-radius:14px;background:var(--surface);color:var(--ink);text-decoration:none";

function link(title, url) {
  return Object.assign(document.createElement("a"), { textContent: title + " ↗", href: url, target: "_blank", rel: "noopener", style: cardStyle });
}

const hub = document.createElement("div");
explore.forEach(([title, links]) => {
  hub.append(Object.assign(document.createElement("h3"), { textContent: title }), ...links.map(x => link(...x)));
});
results.after(hub);

function goto(title, screen) {
  const b = Object.assign(document.createElement("button"), { type: "button", textContent: title, style: cardStyle });
  b.dataset.screen = screen;
  return b;
}

const me = document.getElementById("profileShortcut");
let stopMe;
onAuthStateChanged(getAuth(getApp()), user => {
  stopMe?.();
  me.textContent = "H";
  data = undefined;
  if (!user) return;
  stopMe = onSnapshot(doc(getFirestore(getApp()), "users", user.uid), snapshot => {
    const photo = snapshot.data()?.photoURL || user.photoURL;
    if (!photo) { me.textContent = (snapshot.data()?.username || "H")[0].toUpperCase(); return; }
    const img = Object.assign(document.createElement("img"), { src: photo, alt: "" });
    img.style.cssText = "width:100%;height:100%;border-radius:50%;object-fit:cover";
    me.style.padding = "0";
    me.replaceChildren(img);
  }, error => console.warn("Profile picture:", error));
});

input.addEventListener("input", async () => {
  const mine = ++turn;
  const term = input.value.trim().toLowerCase();
  hub.hidden = !!term;
  if (!term) return results.replaceChildren();
  try {
    const { users, posts } = await load();
    if (mine !== turn) return;
    const found = [
      ...pages.filter(([title]) => title.toLowerCase().includes(term)).map(x => goto(...x)),
      ...explore.flatMap(([topic, links]) => links.filter(([title]) => (topic + " " + title).toLowerCase().includes(term))).map(x => link(...x)),
      ...users.filter(u => u.username?.toLowerCase().includes(term)).map(u => row(u.username, "Person", u.id)),
      ...posts.filter(p => p.text?.toLowerCase().includes(term)).map(p => row(p.username, p.text.slice(0, 120), p.uid))
    ].slice(0, 30);
    results.replaceChildren(...(found.length ? found : [Object.assign(document.createElement("p"), { className: "muted", textContent: "No results." })]));
  } catch (error) {
    results.textContent = "Search failed: " + error.message;
  }
});
// top-search: one search line under the header
const bar = document.createElement("div");
bar.style.cssText = "display:none;position:fixed;left:0;right:0;z-index:110;background:var(--surface);border-bottom:1px solid var(--line);padding:8px 12px;max-height:60vh;overflow-y:auto";
const line = document.createElement("input");
line.type = "search";
line.placeholder = "Search Hellokin";
line.style.cssText = "width:100%;box-sizing:border-box;border-radius:24px;padding:10px 16px";
bar.append(line);
document.getElementById("appScreen").append(bar);

function closeBar() {
  if (bar.style.display === "none") return;
  bar.style.display = "none";
  input.value = line.value = "";
  results.replaceChildren();
  input.after(results);
}

line.addEventListener("input", () => {
  input.value = line.value;
  input.dispatchEvent(new Event("input"));
});

document.addEventListener("click", e => {
  if (e.target.closest('.topbar [data-screen="search"]')) {
    e.stopPropagation();
    if (bar.style.display === "block") return closeBar();
    bar.style.top = document.querySelector(".topbar").getBoundingClientRect().bottom + "px";
    bar.style.display = "block";
    bar.append(results);
    line.focus();
  } else if (!bar.contains(e.target) || e.target.closest("button, a")) {
    setTimeout(closeBar);
  }
}, true);
