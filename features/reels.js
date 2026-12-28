// Reels, step 1: record or upload, share, and a full-screen swipe feed.
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, query, where, doc, getDoc, getDocs, addDoc, limit }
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

function slide(reel) {
  const box = el("div");
  box.style.cssText = "position:relative;height:100%;scroll-snap-align:start;scroll-snap-stop:always;color:#fff";
  const video = el("video", { src: reel.videoURL, loop: true, muted: true, playsInline: true, preload: "metadata" });
  video.style.cssText = "width:100%;height:100%;object-fit:contain";
  video.onclick = () => { muted = !muted; feed.querySelectorAll("video").forEach(v => { v.muted = muted; }); };
  video.onplay = () => { video.muted = muted; };
  const info = el("div", { textContent: "@" + reel.username + "\n" + reel.caption });
  info.style.cssText = "position:absolute;left:14px;right:80px;bottom:16px;white-space:pre-wrap;text-shadow:0 1px 4px #000";
  const send = el("button", { type: "button", textContent: "Share", onclick: () => navigator.share
    ? navigator.share({ url: reel.videoURL }).catch(() => {})
    : navigator.clipboard.writeText(reel.videoURL).then(() => alert("Link copied.")) });
  send.style.cssText = "position:absolute;right:10px;bottom:20px;border:0;border-radius:20px;padding:10px 14px;background:#0008;color:#fff";
  box.append(video, info, send);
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
    const all = new Map(found.flatMap(s => s.docs).map(d => [d.id, d.data()]));
    if (!all.size) return;
    player.disconnect();
    const top = el("button", { type: "button", textContent: "+ Create",
      onclick: () => page.querySelector(".empty-state .primary-btn").click() });
    top.style.cssText = "position:fixed;top:12px;right:12px;z-index:2;border:0;border-radius:20px;padding:10px 16px;background:#f59e0b";
    feed.replaceChildren(top, ...[...all.values()].sort((a, b) => b.createdAt - a.createdAt).map(slide));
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
