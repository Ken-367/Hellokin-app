import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, addDoc, doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

window.hkStoryChat = async (story, text) => {
  try {
    const me = getAuth(getApp()).currentUser;
    const db = getFirestore(getApp());
    const members = [me.uid, story.uid].sort();
    const id = members.join("_");
    const profile = (await getDoc(doc(db, "users", me.uid))).data() || {};
    try {
      await setDoc(doc(db, "chats", id), {
        members,
        names: { [me.uid]: profile.username || "Hellokin Member", [story.uid]: story.username || "Hellokin Member" },
        photos: { [me.uid]: profile.photoURL || "", [story.uid]: story.photoURL || "" }
      }, { merge: true });
    } catch (error) { console.warn("Chat already set up:", error); }
    await addDoc(collection(db, "chats", id, "messages"), { from: me.uid, text: text.slice(0, 1000), t: serverTimestamp() });
  } catch (error) {
    console.error("Could not add story message to chat:", error);
  }
};

const stickers = ["❤️", "🔥", "😂", "👏", "★ LOVE", "GOOD VIBES"];
new MutationObserver(() => {
  const form = document.querySelector(".hk-story-reply-form:not([data-stickers])");
  if (!form) return;
  form.dataset.stickers = "yes";
  const row = document.createElement("div");
  row.style.cssText = "display:flex;gap:6px;overflow-x:auto;padding:6px 0";
  stickers.forEach(sticker => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = sticker;
    button.style.cssText = "flex:0 0 auto;border:0;border-radius:18px;background:#2a2a2a;color:#fff;padding:8px 12px";
    button.onclick = () => { form.querySelector("textarea").value = sticker; form.requestSubmit(); };
    row.append(button);
  });
  form.before(row);
}).observe(document.body, { childList: true, subtree: true });

// hk-avatar: picture beside the name
document.addEventListener("hk-show", e => {
  const { story } = e.detail;
  setTimeout(async () => {
    const img = document.createElement("img");
    img.src = story.photoURL || "assets/default-avatar.svg";
    img.style.cssText = "width:40px;height:40px;border-radius:50%;object-fit:cover;margin-right:10px;vertical-align:middle";
    document.getElementById("hkStoryOwner").prepend(img);
    try {
      const snap = await getDoc(doc(getFirestore(getApp()), "users", story.uid));
      if (snap.data()?.photoURL) img.src = snap.data().photoURL;
    } catch (error) { console.warn("No profile picture:", error); }
  });
});
