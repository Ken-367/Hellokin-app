// Blocks accounts under 16
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const auth = getAuth(getApp()), db = getFirestore(getApp());
let box;
const yearsAgo = n => { const d = new Date(); d.setFullYear(d.getFullYear() - n); return d; };
const close = () => { box?.remove(); box = null; };

function show(html) {
  close();
  box = document.createElement("div");
  box.style.cssText = "position:fixed;inset:0;z-index:200000;background:#121212;color:#fff;display:flex;flex-direction:column;justify-content:center;gap:14px;padding:28px;text-align:center";
  box.innerHTML = html + '<button type="button" class="out" style="padding:12px;background:none;border:0;color:#f5a623">Log out</button>';
  box.querySelector(".out").onclick = () => signOut(auth);
  document.body.append(box);
}
const blocked = () => show("<h2>Account restricted</h2><p>You must be 16 or older to use Hellokin.</p>");

function ask(user) {
  show(`<h2>Your date of birth</h2><p>Hellokin is for people 16 and older. This cannot be changed later.</p>
    <input type="date" style="padding:14px;border-radius:12px;font:inherit">
    <label><input type="checkbox"> If I am under 18, my parent or guardian agrees</label>
    <p class="msg"></p><button type="button" class="ok" style="padding:14px;border:0;border-radius:24px;background:#f5a623;color:#121212">Continue</button>`);
  const [date, agree] = box.querySelectorAll("input");
  const say = t => box.querySelector(".msg").textContent = t;
  box.querySelector(".ok").onclick = async () => {
    const dob = new Date(date.value);
    if (!date.value || dob > new Date() || dob.getFullYear() < 1900) return say("Enter a valid date.");
    if (dob > yearsAgo(18) && dob <= yearsAgo(16) && !agree.checked) return say("Get permission first, then tick the box.");
    try {
      await setDoc(doc(db, "ageChecks", user.uid), { dob: Timestamp.fromDate(dob), parentOk: agree.checked });
      dob > yearsAgo(16) ? blocked() : close();
    } catch { say("Could not save. Check your connection."); }
  };
}

onAuthStateChanged(auth, async user => {
  close();
  if (!user) return;
  try {
    const found = await getDoc(doc(db, "ageChecks", user.uid));
    if (!found.exists()) ask(user);
    else if (found.data().dob.toDate() > yearsAgo(16)) blocked();
  } catch {
    show("<h2>Could not check your age</h2><p>Check your connection and reopen Hellokin.</p>");
  }
});
