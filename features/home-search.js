import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, collection, getDocs } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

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

input.addEventListener("input", async () => {
  const mine = ++turn;
  const term = input.value.trim().toLowerCase();
  if (!term) return results.replaceChildren();
  try {
    const { users, posts } = await load();
    if (mine !== turn) return;
    const found = [
      ...users.filter(u => u.username?.toLowerCase().includes(term)).map(u => row(u.username, "Person", u.id)),
      ...posts.filter(p => p.text?.toLowerCase().includes(term)).map(p => row(p.username, p.text.slice(0, 120), p.uid))
    ].slice(0, 30);
    results.replaceChildren(...(found.length ? found : [Object.assign(document.createElement("p"), { className: "muted", textContent: "No results." })]));
  } catch (error) {
    results.textContent = "Search failed: " + error.message;
  }
});
