import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, sendPasswordResetEmail, sendEmailVerification }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const auth = getAuth(getApp());
const load = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text || "", className: cls || "" });

function fill(id, ...nodes) {
  const page = document.getElementById(id);
  if (!page) return;
  [...page.children].forEach(c => { if (!c.matches(".hk-back-button, h1")) c.remove(); });
  page.append(...nodes);
}
const note = text => el("p", text, "muted");
function link(text, screen) {
  const b = el("button", text + " ›", "settings-row");
  b.type = "button";
  b.dataset.screen = screen;
  return b;
}
function action(text, run) {
  const b = el("button", text, "settings-row");
  const out = note("");
  b.type = "button";
  b.onclick = async () => {
    b.disabled = true;
    try { out.textContent = await run(); }
    catch (error) { out.textContent = "That didn't work: " + error.message; }
    b.disabled = false;
  };
  const box = el("div");
  box.append(b, out);
  return box;
}
function choice(label, key, options, apply) {
  const row = el("label", label + " ", "settings-row");
  const select = el("select");
  options.forEach(([value, text]) => select.append(new Option(text, value)));
  select.value = load(key, options[0][0]);
  select.onchange = () => { save(key, select.value); apply?.(select.value); };
  row.append(select);
  return row;
}

const textSize = document.head.appendChild(el("style"));
const applySize = v => { textSize.textContent = v ? "#hkChatMessages{font-size:" + v + "}" : ""; };
applySize(load("hkChatSize", ""));

onAuthStateChanged(auth, user => {
  if (!user) return;
  fill("accountSettingsPage",
    note("Signed in as " + user.email),
    note(user.emailVerified ? "Your email is verified." : "Your email is not verified yet."),
    link("Edit profile", "edit-profile"));
  fill("securityPage",
    action("Send password reset email", async () => {
      await sendPasswordResetEmail(auth, user.email);
      return "Check your email for the reset link.";
    }),
    ...(user.emailVerified ? [] : [action("Verify my email", async () => {
      await sendEmailVerification(user);
      return "Verification email sent. Check your inbox and spam.";
    })]));
});

fill("privacyPage",
  choice("New stories are shown to", "hkAudience",
    [["public", "Public"], ["friends", "Friends"], ["onlyMe", "Only me"]]),
  note("You can still change this for each story. Saved on this phone."));
document.getElementById("storyGalleryPicker")?.addEventListener("change", () => {
  const value = load("hkAudience", "public");
  document.querySelector('.sk-pills [data-value="' + value + '"]')?.click();
}, true);

fill("chatSettingsPage",
  choice("Message text size", "hkChatSize", [["", "Normal"], ["18px", "Large"], ["21px", "Extra large"]], applySize),
  choice("Enter key", "hkEnter", [["line", "Starts a new line"], ["send", "Sends the message"]]));
document.getElementById("hkChatMessageInput")?.addEventListener("keydown", event => {
  if (load("hkEnter", "line") !== "send" || event.key !== "Enter" || event.shiftKey || event.defaultPrevented) return;
  event.preventDefault();
  document.getElementById("hkChatMessageForm").requestSubmit();
});

fill("friendsSettingsPage", note("Find people and manage your connections."), link("Open People", "people"));

const faq = [
  ["How do I post a story?", "Tap Add story, pick Text, Music, Layout, Voice, Camera or Gallery, then tap Send."],
  ["I forgot my password", "Open Settings, then Security and login, and send a reset email."],
  ["How do I change my profile?", "Open Settings, then Account, then Edit profile."]
].map(([q, a]) => {
  const d = el("details", "", "settings-row");
  d.append(el("summary", q), note(a));
  return d;
});
fill("helpPage", ...faq);
fill("aboutPage", note("Connect. Share. Belong."),
  note("Hellokin is a place to share posts, stories and reels, and chat with people you know."));
