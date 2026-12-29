// Facebook-style grouping for the Settings screen.
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const list = document.querySelector("#settingsPage .settings-list");
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);

function sheet(title, ...nodes) {
  const box = el("div");
  box.style.cssText = "position:fixed;inset:0;z-index:100000;overflow:auto;padding:16px;background:#29231B;color:#fff5e6";
  box.append(el("button", { type: "button", textContent: "← Back", onclick: () => box.remove() }),
    el("h2", { textContent: title }), ...nodes);
  document.body.append(box);
}
const text = t => el("p", { textContent: t });
const act = (label, run) => el("button", { type: "button", textContent: label, className: "settings-row", onclick: run });

function audience() {
  const select = el("select");
  [["public", "Public"], ["friends", "Friends"], ["onlyMe", "Only me"]]
    .forEach(([v, t]) => select.append(new Option(t, v)));
  try { select.value = localStorage.getItem("hkAudience") || "public"; } catch {}
  select.onchange = () => { try { localStorage.setItem("hkAudience", select.value); } catch {} };
  sheet("Default audience", text("Who sees your new statuses (saved on this phone):"), select);
}

async function profileLink() {
  const user = getAuth(getApp()).currentUser;
  if (!user) return;
  try {
    const name = (await getDoc(doc(getFirestore(getApp()), "users", user.uid))).data()?.username;
    if (!name) return alert("Set a username first.");
    const value = "@" + name;
    if (navigator.share) await navigator.share({ text: "Find me on Hellokin: " + value, url: location.origin + location.pathname });
    else { await navigator.clipboard.writeText(value); alert("Copied " + value); }
  } catch (e) { if (e.name !== "AbortError") alert("Could not share your profile."); }
}

function permissions() {
  const status = text("Tap one to allow it.");
  const media = (label, want) => act("Allow " + label, async () => {
    try {
      (await navigator.mediaDevices.getUserMedia(want)).getTracks().forEach(t => t.stop());
      status.textContent = label + " allowed.";
    } catch { status.textContent = label + " is blocked. Change it in your browser's site settings."; }
  });
  sheet("Device permissions", media("microphone", { audio: true }), media("camera", { video: true }), status);
}

const rules = () => sheet("Community rules",
  text("Be respectful. No bullying, hate or threats."),
  text("Don't post nudity, violence or other people's private information."),
  text("No scams, spam or fake accounts."));

// [label, existing screen name or function]
const groups = {
  "Your account": [["Account", "account-settings"], ["Password and security", "security"], ["Share my profile", profileLink]],
  "Tools and privacy": [["Privacy Checkup", "privacy"], ["Default audience", audience]],
  "Audience and visibility": [["Profile details", "=account-settings"], ["Posts and Reels", "=activity"], ["Stories", audience], ["Blocking", "=privacy"]],
  "Preferences": [["Notifications", "notifications"], ["Appearance", "appearance"], ["Chats", "chat-settings"]],
  "Your activity": [["Your activity", "activity"], ["Friends", "friends-settings"], ["Device permissions", permissions]],
  "Help and policies": [["Help and support", "help"], ["Community rules", rules], ["About Hellokin", "about"]]
};

const about = {
  "Your account": "Password, security and personal details.",
  "Tools and privacy": "Control and manage your privacy.",
  "Audience and visibility": "Control who can see what you share.",
  "Preferences": "Customize your experience on Hellokin.",
  "Your activity": "Review your activity and content.",
  "Help and policies": "Support and community rules."
};

if (list) {
  const old = [...list.querySelectorAll("button[data-screen]")];
  Object.entries(groups).forEach(([title, rows]) => {
    list.append(el("h3", { textContent: title, style: "margin:0;padding:18px 16px 4px" }),
      el("p", { textContent: about[title], style: "margin:0;padding:0 16px 8px;opacity:.65;font-size:14px" }));
    rows.forEach(([label, target]) => {
      if (typeof target === "string" && target[0] === "=") {
        const screen = target.slice(1);
        target = () => old.find(b => b.dataset.screen === screen)?.click();
      }
      let row = old.find(b => b.dataset.screen === target);
      if (row) row.querySelector("span").textContent = label;
      else {
        row = el("button", { type: "button", onclick: target });
        row.append("• ", el("span", { textContent: label }), el("b", { textContent: "›" }));
      }
      list.append(row);
    });
  });
}

// Search box and card rows
if (list) {
  document.head.append(el("style", { textContent: `
  #settingsPage .settings-list button{display:flex;align-items:center;gap:12px;width:100%;margin:0 0 6px;padding:16px;border:0;border-radius:16px;background:#8881;color:inherit;font:inherit;text-align:left}
  #settingsPage .settings-list button b{margin-left:auto}
  #settingsPage .settings-list [hidden]{display:none!important}` }));
  const search = el("input", { type: "search", placeholder: "Search settings" });
  search.style.cssText = "width:100%;box-sizing:border-box;padding:14px 18px;border:0;border-radius:24px;background:#8882;color:inherit;font:inherit";
  list.prepend(search);
  search.oninput = () => {
    const term = search.value.trim().toLowerCase();
    list.querySelectorAll(":scope > button").forEach(b => { b.hidden = !b.textContent.toLowerCase().includes(term); });
    list.querySelectorAll(":scope > h3, :scope > p").forEach(n => { n.hidden = !!term; });
  };
}
