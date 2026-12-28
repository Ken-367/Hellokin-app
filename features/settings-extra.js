// Adds search, display options, a log-out check and per-account phone preferences.
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const auth = getAuth(getApp()), db = getFirestore(getApp());
const page = document.getElementById("settingsPage");
const style = document.head.appendChild(document.createElement("style"));

// Search the settings list
const search = Object.assign(document.createElement("input"), { type: "search", placeholder: "Search settings" });
search.style.cssText = "width:100%;box-sizing:border-box;margin:8px 0";
const rows = () => [...page.querySelectorAll("[data-screen], #signOutButton")].filter(r => !r.matches(".hk-back-button"));
search.oninput = () => {
  const term = search.value.trim().toLowerCase();
  rows().forEach(r => r.style.display = r.textContent.toLowerCase().includes(term) ? "" : "none");
};
rows()[0]?.before(search);

document.addEventListener("click", event => {
  if (event.target.closest("#signOutButton") && !confirm("Log out of Hellokin?")) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}, true);

// Display options, saved to the signed-in account
function apply(s) {
  const size = { large: "112.5%", xlarge: "125%" }[s.fontSize] || "";
  style.textContent = (size ? `html{font-size:${size}}` : "") +
    (s.reduceMotion ? "*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}" : "");
}
function display(user, current) {
  const target = document.getElementById("appearancePage");
  if (!target) return;
  target.querySelector("#hkDisplay")?.remove();
  const box = document.createElement("div");
  box.id = "hkDisplay";
  box.innerHTML = `<label class="settings-row">Text size <select><option value="">Normal</option><option value="large">Large</option><option value="xlarge">Extra large</option></select></label>
    <label class="settings-row">Reduce motion <input type="checkbox"></label><p class="muted" role="status"></p>`;
  const select = box.querySelector("select"), motion = box.querySelector("input"), status = box.querySelector("p");
  select.value = current.fontSize || "";
  motion.checked = !!current.reduceMotion;
  select.onchange = motion.onchange = async () => {
    status.textContent = "Saving...";
    try {
      const ref = doc(db, "userSettings", user.uid);
      const settings = { ...(await getDoc(ref)).data()?.settings, fontSize: select.value, reduceMotion: motion.checked };
      await setDoc(ref, { settings, updatedAt: serverTimestamp() });
      apply(settings);
      status.textContent = "Saved.";
    } catch (error) { status.textContent = "Not saved: " + error.message; }
  };
  target.append(box);
}

// Stops one account's phone preferences carrying over to the next account
function swapPreferences(uid) {
  try {
    const owner = localStorage.getItem("hkOwner");
    if (owner === uid) return;
    ["hkAudience", "hkChatSize", "hkEnter"].forEach(key => {
      if (!owner) return;
      const value = localStorage.getItem(key);
      if (value !== null) localStorage.setItem(key + ":" + owner, value);
      const mine = localStorage.getItem(key + ":" + uid);
      mine === null ? localStorage.removeItem(key) : localStorage.setItem(key, mine);
    });
    localStorage.setItem("hkOwner", uid);
    if (owner) location.reload();
  } catch {}
}

onAuthStateChanged(auth, async user => {
  apply({});
  document.getElementById("hkDisplay")?.remove();
  if (!user) return;
  swapPreferences(user.uid);
  try {
    const current = (await getDoc(doc(db, "userSettings", user.uid))).data()?.settings || {};
    apply(current);
    display(user, current);
  } catch (error) { console.warn("Display settings", error.message); }
});
