// Reels: create, swipe feed, likes, comments, share and save.
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, query, where, doc, getDoc, getDocs, addDoc, limit,
  setDoc, deleteDoc, getCountFromServer }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { cloudinary } from "../cloudinary-config.js";

const auth = getAuth(getApp()), db = getFirestore(getApp());
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const page = document.getElementById("reelsPage"), create = document.getElementById("createReelPage");
const css = "display:block;width:100%;margin:8px 0;padding:14px;border:0;border-radius:24px;font:inherit";
const gold = css + ";background:#f59e0b;color:#1c1712;font-weight:700";

// ---- Create ----
const input = document.getElementById("reelMedia");
input.hidden = true;
[...create.children].forEach(n => { if (!n.matches("button, h1, input")) n.hidden = true; });
const preview = el("video", { controls: true, playsInline: true, hidden: true });
preview.style.cssText = "width:100%;max-height:50vh;border-radius:16px;background:#000";
const choose = record => {
  record ? input.setAttribute("capture", "environment") : input.removeAttribute("capture");
  input.click();
};
const caption = el("textarea", { placeholder: "Caption and #hashtags", maxLength: 500, rows: 2 });
const who = el("select");
[["public", "Public"], ["friends", "Friends"], ["onlyMe", "Only me"]].forEach(([v, t]) => who.append(new Option(t, v)));
caption.style.cssText = who.style.cssText = css;
const share = el("button", { type: "button", textContent: "Share Reel", disabled: true });
const status = el("p");
create.append(
  el("button", { type: "button", textContent: "Record video", onclick: () => choose(true), style: gold }),
  el("button", { type: "button", textContent: "Upload video", onclick: () => choose(false), style: css }),
  preview, caption, who, share, status);
share.style.cssText = gold;
input.addEventListener("change", () => {
  const file = input.files[0];
  if (!file) return;
  URL.revokeObjectURL(preview.src);
  preview.src = URL.createObjectURL(file);
  preview.hidden = false;
  share.disabled = false;
  status.textContent = "";
});

const upload = file => new Promise((done, fail) => {
  const data = new FormData();
  data.append("file", file);
  data.append("upload_preset", cloudinary.uploadPreset);
  data.append("folder", "hellokin/reels");
  const request = new XMLHttpRequest();
  request.open("POST", `https://api.cloudinary.com/v1_1/${cloudinary.cloudName}/video/upload`);
  request.upload.onprogress = e => { status.textContent = "Uploading " + Math.round(e.loaded / e.total * 100) + "%"; };
  request.onload = () => {
    let out = {};
    try { out = JSON.parse(request.responseText); } catch {}
    out.secure_url ? done(out.secure_url) : fail(new Error(out.error?.message || "Upload failed."));
  };
  request.onerror = () => fail(new Error("No connection."));
  request.send(data);
});

share.onclick = async () => {
  const user = auth.currentUser, file = input.files[0];
  if (!user || !file) return;
  if (file.size > 50 * 1048576) return alert("Video must be under 50 MB.");
  share.disabled = true;
  try {
    const profile = (await getDoc(doc(db, "users", user.uid))).data() || {};
    await addDoc(collection(db, "reels"), {
      uid: user.uid, username: profile.username || "Hellokin Member", photoURL: profile.photoURL || "",
      videoURL: await upload(file), caption: caption.value.trim(), audience: who.value, createdAt: Date.now()
    });
    input.value = caption.value = "";
    preview.hidden = true;
    status.textContent = "Reel shared. Open Reels to watch it.";
  } catch (error) {
    status.textContent = error.message;
    share.disabled = false;
  }
};

// ---- Watch ----
const feed = el("div");
feed.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:50;background:#000;overflow-y:auto;scroll-snap-type:y mandatory;display:none";
page.append(feed);
const player = new IntersectionObserver(entries => entries.forEach(e => {
  e.isIntersecting && e.intersectionRatio > 0.6 ? e.target.play().catch(() => {}) : e.target.pause();
}), { threshold: [0, 0.6] });
let muted = true;

const oops = error => { console.warn(error); alert("That did not work. Check your Firebase rules."); };
const mineIn = (reel, group) => doc(db, "reels", reel.id, group, auth.currentUser.uid);
const count = async (reel, group) => (await getCountFromServer(collection(db, "reels", reel.id, group))).data().count;

async function comments(reel, done) {
  const sheet = el("div");
  sheet.style.cssText = "position:fixed;left:0;right:0;bottom:0;height:65%;z-index:100000;background:#29231B;color:#fff5e6;border-radius:20px 20px 0 0;display:flex;flex-direction:column;padding:12px";
  const list = el("div"), form = el("form");
  list.style.cssText = "flex:1;overflow-y:auto";
  form.style.cssText = "display:flex;gap:6px";
  const box = el("input", { placeholder: "Add a comment...", maxLength: 1000, required: true });
  box.style.cssText = "flex:1;min-width:0;padding:12px;border:0;border-radius:24px;font:inherit";
  form.append(box, el("button", { textContent: "Send" }));
  sheet.append(el("button", { type: "button", textContent: "✕ Close", onclick: () => { sheet.remove(); done(); } }), list, form);
  page.append(sheet);
  const show = async () => {
    const all = (await getDocs(collection(db, "reels", reel.id, "comments"))).docs.map(d => d.data())
      .sort((a, b) => a.createdAt - b.createdAt);
    list.replaceChildren(...(all.length ? all.map(c => el("p", { textContent: c.username + ": " + c.text }))
      : [el("p", { textContent: "No comments yet." })]));
  };
  form.onsubmit = async event => {
    event.preventDefault();
    const text = box.value.trim(), user = auth.currentUser;
    if (!text) return;
    box.value = "";
    try {
      const profile = (await getDoc(doc(db, "users", user.uid))).data() || {};
      await addDoc(collection(db, "reels", reel.id, "comments"),
        { uid: user.uid, username: profile.username || "Member", text, createdAt: Date.now() });
      await show();
    } catch (error) { box.value = text; oops(error); }
  };
  show().catch(oops);
}

// Buttons on the right side of a reel
function rail(reel, share) {
  const bar = el("div");
  bar.style.cssText = "position:absolute;right:10px;bottom:20px;display:flex;flex-direction:column;gap:12px";
  const make = (label, run) => {
    const b = el("button", { type: "button", textContent: label, onclick: run });
    b.style.cssText = "border:0;border-radius:20px;padding:10px 12px;background:#0008;color:#fff;font:inherit";
    bar.append(b);
    return b;
  };
  let liked = false, saved = false, likes = 0;
  const paint = () => {
    like.textContent = (liked ? "❤️ " : "🤍 ") + likes;
    save.textContent = saved ? "🔖 Saved" : "🔖 Save";
  };
  const toggle = async (group, on) => on ? deleteDoc(mineIn(reel, group))
    : setDoc(mineIn(reel, group), { createdAt: Date.now() });
  const like = make("🤍", async () => {
    like.disabled = true;
    try { await toggle("likes", liked); liked = !liked; likes += liked ? 1 : -1; paint(); } catch (e) { oops(e); }
    like.disabled = false;
  });
  const talk = make("💬", () => comments(reel, refresh));
  const save = make("🔖 Save", async () => {
    try { await toggle("saves", saved); saved = !saved; paint(); } catch (e) { oops(e); }
  });
  make("↗ Share", share);
  async function refresh() {
    try {
      const [a, b, n, m] = await Promise.all([getDoc(mineIn(reel, "likes")), getDoc(mineIn(reel, "saves")),
        count(reel, "likes"), count(reel, "comments")]);
      liked = a.exists(); saved = b.exists(); likes = n;
      talk.textContent = "💬 " + m;
      paint();
    } catch (error) { console.warn("Reel counts:", error); }
  }
  return { bar, refresh };
}

function slide(reel) {
  const box = el("div");
  box.style.cssText = "position:relative;height:100%;scroll-snap-align:start;scroll-snap-stop:always;color:#fff";
  const video = el("video", { src: reel.videoURL, loop: true, muted: true, playsInline: true, preload: "metadata" });
  video.style.cssText = "width:100%;height:100%;object-fit:contain";
  video.onclick = () => { muted = !muted; feed.querySelectorAll("video").forEach(v => { v.muted = muted; }); };
  video.onplay = () => { video.muted = muted; };
  const info = el("div", { textContent: "@" + reel.username + "\n" + reel.caption });
  info.style.cssText = "position:absolute;left:14px;right:80px;bottom:16px;white-space:pre-wrap;text-shadow:0 1px 4px #000";
  const actions = rail(reel, () => navigator.share
    ? navigator.share({ url: reel.videoURL }).catch(() => {})
    : navigator.clipboard.writeText(reel.videoURL).then(() => alert("Link copied.")));
  video.addEventListener("play", actions.refresh, { once: true });
  box.append(video, info, actions.bar);
  player.observe(video);
  return box;
}

async function load() {
  const me = auth.currentUser?.uid;
  if (!me) return;
  const reels = collection(db, "reels");
  try {
    const links = await getDocs(query(collection(db, "connections"), where("members", "array-contains", me)));
    const friends = links.docs.map(d => d.data()).filter(c => c.status === "accepted").map(c => c.members.find(m => m !== me));
    const found = await Promise.all([
      getDocs(query(reels, where("audience", "==", "public"), limit(100))),
      getDocs(query(reels, where("uid", "==", me))),
      ...friends.map(f => getDocs(query(reels, where("uid", "==", f), where("audience", "==", "friends"))))
    ]);
    const all = new Map(found.flatMap(s => s.docs).map(d => [d.id, { ...d.data(), id: d.id }]));
    if (!all.size) return;
    player.disconnect();
    const top = el("button", { type: "button", textContent: "+ Create",
      onclick: () => page.querySelector(".empty-state .primary-btn").click() });
    top.style.cssText = "position:fixed;top:12px;right:12px;z-index:2;border:0;border-radius:20px;padding:10px 16px;background:#f59e0b";
    const sorted = [...all.values()].sort((a, b) => b.createdAt - a.createdAt);
    let savedOnly = false;
    const filter = el("button", { type: "button", textContent: "Saved" });
    filter.style.cssText = "position:fixed;top:12px;left:12px;z-index:2;border:0;border-radius:20px;padding:10px 16px;background:#fff5e6";
    const show = list => { player.disconnect(); feed.replaceChildren(top, filter, ...list.map(slide)); };
    filter.onclick = async () => {
      try {
        let list = sorted;
        if (!savedOnly) {
          const marks = await Promise.all(sorted.map(r => getDoc(mineIn(r, "saves"))));
          list = sorted.filter((r, i) => marks[i].exists());
          if (!list.length) return alert("No saved reels yet.");
        }
        savedOnly = !savedOnly;
        filter.textContent = savedOnly ? "All reels" : "Saved";
        show(list);
      } catch (error) { oops(error); }
    };
    show(sorted);
    feed.style.bottom = document.querySelector(".bottom-nav").offsetHeight + "px";
    feed.style.display = "block";
  } catch (error) { console.warn("Reels:", error); }
}
let open = false;
new MutationObserver(() => {
  const now = page.classList.contains("active");
  if (now === open) return;
  open = now;
  if (now) load();
  else feed.querySelectorAll("video").forEach(v => v.pause());
}).observe(page, { attributes: true, attributeFilter: ["class"] });
document.addEventListener("visibilitychange", () => { if (document.hidden) feed.querySelectorAll("video").forEach(v => v.pause()); });
