// Account, Security and Privacy.
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut, sendPasswordResetEmail, sendEmailVerification,
  EmailAuthProvider, reauthenticateWithCredential, updatePassword, verifyBeforeUpdateEmail }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, deleteDoc, updateDoc, collection, query, where, getDocs, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const auth = getAuth(getApp()), db = getFirestore(getApp());
const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text || "", className: cls || "" });
function fill(id, ...nodes) {
  const page = document.getElementById(id);
  if (!page) return;
  [...page.children].forEach(c => { if (!c.matches(".hk-back-button, h1")) c.remove(); });
  page.append(...nodes);
}
function input(label, type = "text", value = "") {
  const row = el("label", label, "settings-row");
  const field = Object.assign(el(type === "select" ? "select" : "input"), type === "select" ? {} : { type, value });
  row.style.cssText = "display:grid;gap:6px";
  row.append(field);
  return [row, field];
}
function button(text, run) {
  const box = el("div"), b = el("button", text, "settings-row"), out = el("p", "", "muted");
  b.type = "button";
  b.onclick = async () => {
    b.disabled = true;
    out.textContent = "Please wait...";
    try { out.textContent = (await run()) || ""; }
    catch (e) {
      out.textContent = /invalid-credential|wrong-password/.test(e.code) ? "Your current password is wrong." : e.message;
    }
    b.disabled = false;
  };
  box.append(b, out);
  return box;
}

async function saved(uid) {
  return (await getDoc(doc(db, "userSettings", uid))).data()?.settings || {};
}
async function store(uid, changes) {
  const settings = { ...await saved(uid), ...changes };
  await setDoc(doc(db, "userSettings", uid), { settings, updatedAt: serverTimestamp() });
}

async function account(user, settings) {
  const details = [["displayName", "Full name"], ["dateOfBirth", "Date of birth", "date"], ["gender", "Gender"],
    ["phoneNumber", "Phone number", "tel"], ["school", "School"], ["hometown", "Hometown"],
    ["country", "Country"], ["hobbies", "Hobbies"]]
    .map(([key, label, type]) => [key, ...input(label, type, settings[key] || "")]);
  const edit = el("button", "Change username or photo ›", "settings-row");
  edit.type = "button";
  edit.dataset.screen = "edit-profile";
  fill("accountSettingsPage", el("p", "Signed in as " + user.email, "muted"), edit,
    el("p", "Personal details. Only you can read these.", "muted"),
    ...details.map(d => d[1]),
    button("Save details", async () => {
      await store(user.uid, Object.fromEntries(details.map(([key, , field]) => [key, field.value.trim()])));
      return "Saved.";
    }));
}

function security(user) {
  const nodes = [el("p", "Last sign-in: " + new Date(user.metadata.lastSignInTime).toLocaleString(), "muted")];
  if (user.providerData.some(p => p.providerId === "password")) {
    const [oldRow, old] = input("Current password", "password");
    const [newRow, next] = input("New password (8 characters or more)", "password");
    const [mailRow, mail] = input("New email", "email");
    const confirmOld = () => reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, old.value));
    nodes.push(oldRow, newRow, button("Change password", async () => {
      if (next.value.length < 8) return "Use at least 8 characters.";
      await confirmOld();
      await updatePassword(user, next.value);
      old.value = next.value = "";
      return "Password changed.";
    }), mailRow, button("Change email", async () => {
      await confirmOld();
      await verifyBeforeUpdateEmail(user, mail.value.trim());
      return "Open the link sent to the new address to finish.";
    }), button("Forgot password? Email me a reset link", async () => {
      await sendPasswordResetEmail(auth, user.email);
      return "Check your email.";
    }));
  } else {
    nodes.push(el("p", "You sign in with Google. Change your password and turn on 2-Step Verification in your Google Account.", "muted"));
  }
  if (!user.emailVerified) nodes.push(button("Verify my email", async () => {
    await sendEmailVerification(user);
    return "Verification email sent.";
  }));
  nodes.push(button("Sign out of this phone", () => signOut(auth)));
  fill("securityPage", ...nodes);
}

async function privacy(user, settings) {
  const [requestRow, requests] = input("Who can send you friend requests", "select");
  requests.append(new Option("Everyone", "everyone"), new Option("Nobody", "nobody"));
  requests.value = settings.friendRequestPreference || "everyone";
  requests.onchange = () => store(user.uid, { friendRequestPreference: requests.value }).catch(e => alert(e.message));

  const [storyRow, audience] = input("New statuses are shown to", "select");
  audience.append(new Option("Public", "public"), new Option("Friends", "friends"), new Option("Only me", "onlyMe"));
  try { audience.value = localStorage.getItem("hkAudience") || "public"; } catch {}
  audience.onchange = () => { try { localStorage.setItem("hkAudience", audience.value); } catch {} };

  const [nameRow, name] = input("Block someone (username)");
  const blocked = el("div");
  async function showBlocked() {
    const found = await getDocs(query(collection(db, "blocks"), where("by", "==", user.uid)));
    blocked.replaceChildren(...found.docs.map(d => button("Unblock " + d.data().name, async () => {
      await deleteDoc(d.ref);
      await showBlocked();
    })));
  }
  const block = button("Block", async () => {
    const username = name.value.trim().toLowerCase().replace(/^@/, "");
    if (!username) return "Type a username.";
    const uid = (await getDoc(doc(db, "usernames", username))).data()?.uid;
    if (!uid || uid === user.uid) return "No such member.";
    await setDoc(doc(db, "blocks", user.uid + "_" + uid), { by: user.uid, blocked: uid, name: username });
    const link = doc(db, "connections", [user.uid, uid].sort().join("_"));
    // Ends the friendship, or rejects their pending request
    await deleteDoc(link).catch(() => updateDoc(link, { status: "rejected" })).catch(() => {});
    name.value = "";
    await showBlocked();
    return "Blocked " + username + ".";
  });
  fill("privacyPage", requestRow, storyRow, nameRow, block,
    el("p", "Blocking stops friend requests and messages between you. Public posts and statuses stay visible.", "muted"), blocked);
  showBlocked().catch(() => blocked.replaceChildren(el("p", "Blocking needs the new Firebase rules.", "muted")));
}

onAuthStateChanged(auth, async user => {
  if (!user) return;
  security(user);
  const settings = await saved(user.uid).catch(() => ({}));
  account(user, settings);
  privacy(user, settings);
});

// Delete account
import { deleteUser, reauthenticateWithPopup, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
const securityBase = security;
security = function (user) {
  securityBase(user);
  const byPassword = user.providerData.some(p => p.providerId === "password");
  const [row, pass] = input("Password, to delete your account", "password");
  const remove = button("Delete my account", async () => {
    if (byPassword && !pass.value) return "Type your password first.";
    if (!confirm("Delete your account for good? This cannot be undone.")) return "Cancelled.";
    if (byPassword) await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, pass.value));
    else await reauthenticateWithPopup(user, new GoogleAuthProvider());
    const mine = async (name, field, op = "==") =>
      (await getDocs(query(collection(db, name), where(field, op, user.uid)))).docs;
    await deleteDoc(doc(db, "userSettings", user.uid));
    for (const [name, field] of [["posts", "uid"], ["stories", "uid"], ["reels", "uid"], ["blocks", "by"], ["usernames", "uid"]])
      for (const d of await mine(name, field)) await deleteDoc(d.ref);
    for (const d of await mine("connections", "members", "array-contains"))
      await deleteDoc(d.ref).catch(async () => {
        await updateDoc(d.ref, { status: "rejected" });
        await deleteDoc(d.ref);
      });
    await deleteDoc(doc(db, "presence", user.uid));
    await deleteDoc(doc(db, "users", user.uid));
    await deleteUser(user);
    return "Account deleted.";
  });
  document.getElementById("securityPage").append(...(byPassword ? [row] : []), remove);
};
