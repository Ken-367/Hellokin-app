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
const ico = d => `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="flex:none"><path d="${d}"/></svg>`;
const I = {
  public: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
  friends: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21a7 7 0 0 1 14 0M17 4a4 4 0 0 1 0 7M18 15a7 7 0 0 1 4 6",
  onlyMe: "M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4",
  clap: "M3 9h18v12H3zM3 9l1-5 16 2-1 3M9 5l2 4M15 6l2 3M10 12l5 3-5 3z",
  video: "M3 6h12v12H3zM15 10l6-3v10l-6-3", image: "M3 4h18v16H3zM3 17l5-5 4 4 3-3 6 6M8 8h.01"
};
const choices = what => [["public", "Public", "Everyone can see this " + what], ["friends", "Friends", "Only your friends"], ["onlyMe", "Only Me", "Just for you"]]
  .map(([v, t, a]) => `<label style="display:flex;align-items:center;gap:14px;padding:12px 4px">${ico(I[v])}<span style="flex:1"><b>${t}</b><br><small style="opacity:.7">${a}</small></span><input type="radio" name="who-${what}" value="${v}" ${v === "public" ? "checked" : ""} style="width:22px;height:22px;flex:none;accent-color:#f59e0b"></label>`).join("");
create.style.cssText = "background:#0f0f0f;color:#fff;padding:16px;border-radius:20px";
const preview = el("video", { playsInline: true, muted: true, controls: true });
preview.style.cssText = "width:110px;height:150px;object-fit:cover;border-radius:12px;background:#000;flex:none";
const choose = record => {
  record ? input.setAttribute("capture", "environment") : input.removeAttribute("capture");
  input.click();
};
const big = (label, icon, run, look) => {
  const b = el("button", { type: "button", onclick: run, style: look + ";display:flex;justify-content:center;align-items:center;gap:10px" });
  b.innerHTML = ico(I[icon]) + label;
  return b;
};
const card = el("div", { style: "text-align:center;padding:40px 8px" });
card.innerHTML = `<div style="width:120px;height:120px;margin:auto;border:2px solid #555;border-radius:50%;display:grid;place-items:center">${ico(I.clap)}</div><h2>Create Your Reel</h2><p style="opacity:.7">Record a video or<br>choose from gallery</p>`;
card.append(big("Record Video", "video", () => choose(true), gold),
  big("Upload Video", "image", () => choose(false), css + ";background:transparent;color:#fff;border:2px solid #f59e0b"));
const settings = el("div", { hidden: true });
const caption = el("textarea", { placeholder: "Add a caption (optional)...", maxLength: 500, rows: 4 });
caption.style.cssText = "flex:1;min-width:0;background:transparent;color:#fff;border:0;font:inherit";
const top = el("div", { style: "display:flex;gap:12px" });
top.append(preview, caption);
const list = el("div");
list.innerHTML = "<p><b>Audience</b></p>" + choices("reel");
const useDefaultAudience = () => {
  let saved = "public";
  try { saved = localStorage.getItem("hkAudience") || saved; } catch {}
  const radio = list.querySelector(`input[value="${saved}"]`);
  if (radio) radio.checked = true;
};
useDefaultAudience();
input.addEventListener("change", useDefaultAudience);
const who = { get value() { return list.querySelector("input:checked").value; } };
const share = el("button", { type: "button", textContent: "Share Reel", disabled: true, style: gold });
const status = el("p");
const step = picked => { card.hidden = picked; settings.hidden = !picked; };
settings.append(el("button", { type: "button", textContent: "‹ Reel Settings", onclick: () => step(false),
  style: "background:none;border:0;color:#fff;font:inherit;font-weight:700;padding:8px 0 14px" }), top, list, share, status);
create.append(card, settings);
input.addEventListener("change", () => {
  const file = input.files[0];
  if (!file) return;
  URL.revokeObjectURL(preview.src);
  preview.src = URL.createObjectURL(file);
  step(true);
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
    const made = await addDoc(collection(db, "reels"), {
      uid: user.uid, username: profile.username || "Hellokin Member", photoURL: profile.photoURL || "",
      videoURL: reelEdit(await upload(file)), caption: caption.value.trim(), audience: who.value, createdAt: Date.now()
    });
    if (who.value === "public") {
      const r = (await getDoc(made)).data();
      await addDoc(collection(db, "posts"), {
        audience: "public", uid: r.uid, username: r.username, photoURL: r.photoURL, text: r.caption,
        mediaType: "video", mediaURL: r.videoURL, musicURL: "", musicName: "", createdAt: r.createdAt
      }).catch(e => console.warn("Feed copy failed:", e));
    }
    input.value = caption.value = "";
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

Object.assign(I, {
  heart: "M12 21C5 16 3 12 3 8.5a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 3.5-2 7.5-9 12.5",
  comment: "M21 12a8 8 0 0 1-12 7l-6 2 2-5a8 8 0 1 1 16-4", share: "M14 4l7 7-7 7v-4c-6 0-9 2-11 6 0-7 4-11 11-12z",
  save: "M6 3h12v18l-6-4-6 4z", more: "M5 12h.01M12 12h.01M19 12h.01",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5", camera: "M3 8h4l2-3h6l2 3h4v12H3zM12 10a4 4 0 1 0 0 8 4 4 0 0 0 0-8"
});
const plain = "border:0;background:none;color:#fff;font:inherit;text-shadow:0 1px 4px #000";
const look = (button, icon, label, color = "#fff") => { button.innerHTML = ico(I[icon]) + "<br><small></small>"; button.querySelector("small").textContent = label; button.style.color = color; };
let following = new Set(), everything = [];

async function toggleFollow(uid) {
  const ref = doc(db, "follows", auth.currentUser.uid, "list", uid);
  try {
    if (following.has(uid)) { await deleteDoc(ref); following.delete(uid); }
    else { await setDoc(ref, { createdAt: Date.now() }); following.add(uid); }
    feed.querySelectorAll(`[data-follow="${uid}"]`).forEach(b => { b.textContent = following.has(uid) ? "Following" : "Follow"; });
  } catch (error) { oops(error); }
}

function more(reel, box, url) {
  const menu = el("div", { onclick: () => menu.remove() });
  menu.style.cssText = "position:fixed;inset:0;z-index:100000;background:#0008;display:flex;flex-direction:column;justify-content:flex-end";
  const item = (label, run) => menu.append(el("button", { type: "button", textContent: label, onclick: run, style: "border:0;padding:16px;background:#29231b;color:#fff5e6;font:inherit" }));
  item("Copy link", () => navigator.clipboard.writeText(url).then(() => alert("Link copied.")));
  item("Show saved reels", async () => {
    try {
      const marks = await Promise.all(everything.map(r => getDoc(mineIn(r, "saves"))));
      const list = everything.filter((r, i) => marks[i].exists());
      list.length ? show(list) : alert("No saved reels yet.");
    } catch (error) { oops(error); }
  });
  if (reel.uid === auth.currentUser.uid) item("Delete my reel", async () => {
    if (!confirm("Delete this reel?")) return;
    try { await deleteDoc(doc(db, "reels", reel.id)); everything = everything.filter(r => r.id !== reel.id); box.remove(); }
    catch (error) { oops(error); }
  });
  else item("Report", async () => {
    const reason = prompt("What is wrong with this reel?");
    if (!reason) return;
    try {
      await addDoc(collection(db, "reports"), { uid: auth.currentUser.uid, reelId: reel.id, reason: reason.slice(0, 500), createdAt: Date.now() });
      alert("Report sent.");
    } catch (error) { oops(error); }
  });
  item("Cancel", () => {});
  document.body.append(menu);
}

// Buttons on the right side of a reel
function rail(reel, share, box, url) {
  const bar = el("div");
  bar.style.cssText = "position:absolute;right:6px;bottom:20px;display:flex;flex-direction:column;gap:10px";
  const make = (icon, label, run) => {
    const b = el("button", { type: "button", onclick: run });
    b.style.cssText = plain;
    look(b, icon, label);
    bar.append(b);
    return b;
  };
  let liked = false, saved = false, likes = 0;
  const paint = () => {
    look(like, "heart", likes || "Like", liked ? "#f43f5e" : "#fff");
    look(save, "save", saved ? "Saved" : "Save", saved ? "#f59e0b" : "#fff");
  };
  const toggle = async (group, on) => on ? deleteDoc(mineIn(reel, group))
    : setDoc(mineIn(reel, group), { createdAt: Date.now() });
  const like = make("heart", "Like", async () => {
    like.disabled = true;
    try { await toggle("likes", liked); liked = !liked; likes += liked ? 1 : -1; paint(); } catch (e) { oops(e); }
    like.disabled = false;
  });
  const talk = make("comment", "Comment", () => comments(reel, refresh));
  make("share", "Share", share);
  const save = make("save", "Save", async () => {
    try { await toggle("saves", saved); saved = !saved; paint(); } catch (e) { oops(e); }
  });
  make("more", "More", () => more(reel, box, url));
  async function refresh() {
    try {
      const [a, b, n, m] = await Promise.all([getDoc(mineIn(reel, "likes")), getDoc(mineIn(reel, "saves")),
        count(reel, "likes"), count(reel, "comments")]);
      liked = a.exists(); saved = b.exists(); likes = n;
      look(talk, "comment", m || "Comment");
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
  const info = el("div");
  info.style.cssText = "position:absolute;left:14px;right:80px;bottom:16px;white-space:pre-wrap;text-shadow:0 1px 4px #000";
  const person = el("div", { style: "display:flex;align-items:center;gap:8px;margin-bottom:6px" });
  const face = reel.photoURL ? el("img", { src: reel.photoURL, alt: "" }) : el("span", { textContent: (reel.username || "?")[0].toUpperCase() });
  face.style.cssText = "width:36px;height:36px;border-radius:50%;object-fit:cover;background:#f59e0b;display:grid;place-items:center";
  person.append(face, el("b", { textContent: reel.username }));
  if (reel.uid !== auth.currentUser.uid) {
    const follow = el("button", { type: "button", textContent: following.has(reel.uid) ? "Following" : "Follow", onclick: () => toggleFollow(reel.uid) });
    follow.dataset.follow = reel.uid;
    follow.style.cssText = plain + ";border:1px solid #fff;border-radius:14px;padding:2px 12px";
    person.append(follow);
  }
  info.append(person, el("div", { textContent: reel.caption }), el("small", { textContent: "♪ Original sound" }));
  const url = reel.videoURL;
  const actions = rail(reel, () => navigator.share
    ? navigator.share({ url }).catch(() => {})
    : navigator.clipboard.writeText(url).then(() => alert("Link copied.")), box, url);
  video.addEventListener("play", actions.refresh, { once: true });
  box.append(video, info, actions.bar);
  player.observe(video);
  return box;
}

const header = el("div");
header.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:2;display:flex;align-items:center;gap:12px;padding:calc(10px + env(safe-area-inset-top)) 12px 10px;color:#fff;text-shadow:0 1px 4px #000";
const tab = (label, run) => el("button", { type: "button", textContent: label, onclick: run, style: plain });
const pick = (button, list, empty) => {
  if (!list.length) return alert(empty);
  [forYou, followTab].forEach(b => { b.style.borderBottom = b === button ? "2px solid #f59e0b" : "0"; });
  show(list);
};
const followTab = tab("Following", () => pick(followTab, everything.filter(r => following.has(r.uid)), "Follow someone to see their reels here."));
const forYou = tab("For you", () => pick(forYou, everything, "No reels yet."));
forYou.style.borderBottom = "2px solid #f59e0b";
const round = (icon, label, run) => { const b = el("button", { type: "button", ariaLabel: label, onclick: run, style: plain }); b.innerHTML = ico(I[icon]); return b; };
header.append(el("b", { textContent: "Reels", style: "flex:1;font-size:20px" }), followTab, forYou,
  round("search", "Search reels", () => {
    const term = (prompt("Search name or #hashtag") || "").trim().toLowerCase();
    if (term) pick(null, everything.filter(r => (r.username + " " + r.caption).toLowerCase().includes(term)), "Nothing found.");
  }),
  round("camera", "Create a Reel", () => page.querySelector(".empty-state .primary-btn").click()));
function show(list) {
  player.disconnect();
  feed.replaceChildren(header, ...list.map(slide));
  feed.scrollTop = 0;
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
    everything = [...all.values()].sort((a, b) => b.createdAt - a.createdAt);
    following = await getDocs(collection(db, "follows", me, "list"))
      .then(s => new Set(s.docs.map(d => d.id)), () => new Set());
    forYou.style.borderBottom = "2px solid #f59e0b";
    followTab.style.borderBottom = "0";
    show(everything);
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

// Double-tap a reel to like it
feed.addEventListener("dblclick", event => {
  const video = event.target.closest("video");
  const like = video?.parentElement.lastElementChild.firstElementChild;
  if (like && like.style.color !== "rgb(244, 63, 94)") like.click();
});

// Full-screen create card
document.head.append(el("style", { textContent: `
#createReelPage.active{position:fixed!important;top:0;left:0;right:0;bottom:var(--hk-nav,70px);z-index:60;margin:0!important;max-width:none!important;border-radius:0!important;overflow-y:auto}` }));
create.style.setProperty("--hk-nav", (document.querySelector(".bottom-nav")?.offsetHeight || 70) + "px");

// Amber Pour upload screen
const pour = el("div", { role: "status" });
pour.style.cssText = "position:fixed;inset:0;z-index:100002;background:#17140f;display:grid;place-items:center";
const fill = el("div");
fill.style.cssText = "position:absolute;left:0;right:0;bottom:0;height:0;background:#f2a93b;border-radius:40% 40% 0 0/30px 30px 0 0;transition:height .4s";
const words = el("b");
words.style.cssText = "position:relative;background:#17140f;color:#f5efe3;padding:14px 24px;border-radius:30px;font-size:18px";
pour.append(fill, words);
new MutationObserver(() => {
  const found = status.textContent.match(/^Uploading (\d+)%/);
  if (!found) return pour.remove();
  const done = Number(found[1]);
  fill.style.height = done + "%";
  words.textContent = done < 40 ? "Lighting it up" : done < 80 ? "Glowing brighter" : done < 100 ? "Almost with your people" : "Finishing touches";
  if (!pour.isConnected) document.body.append(pour);
}).observe(status, { childList: true });

// Never play a reel when Reels is not open
document.addEventListener("play", e => {
  if (e.target.closest?.("#reelsPage") && !page.classList.contains("active")) e.target.pause();
}, true);

// Never play a reel when Reels is not open
document.addEventListener("play", e => {
  if (e.target.closest?.("#reelsPage") && !page.classList.contains("active")) e.target.pause();
}, true);

// Reel editor: trim, text, filters
const cut = { from: 0, to: 0, length: 0, effect: "" };
const box = (css, props = {}) => { const n = el("div", props); n.style.cssText = css; return n; };
const editor = box("position:fixed;inset:0;z-index:100001;background:#0f0f0f;color:#fff;display:none;flex-direction:column");
const pill = (label, run, on) => {
  const b = el("button", { type: "button", textContent: label, onclick: run });
  b.style.cssText = "padding:10px 16px;border:0;border-radius:22px;font:inherit;background:" + (on ? "#f59e0b;color:#1c1712" : "#262626;color:#fff");
  return b;
};
const clip = el("video", { loop: true, playsInline: true });
clip.style.cssText = "width:100%;height:100%;object-fit:contain";
clip.onclick = () => clip.paused ? clip.play() : clip.pause();
const shown = box("position:absolute;left:8%;right:8%;top:45%;text-align:center;font-size:26px;font-weight:700;text-shadow:0 2px 6px #000;pointer-events:none");
const stage = box("position:relative;flex:1;min-height:0");
stage.append(clip, shown);
const head = box("display:flex;justify-content:space-between;align-items:center;padding:12px");
head.append(pill("Cancel", () => { closeEdit(); input.value = ""; step(false); }), el("b", { textContent: "Edit" }),
  pill("Next", () => closeEdit(), true));
const trimBox = el("div"), textBox = el("div"), filterBox = box("display:flex;gap:8px;overflow-x:auto");
const times = el("p");
const slider = () => { const s = el("input", { type: "range", min: 0, step: 0.1 }); s.style.cssText = "width:100%;accent-color:#f59e0b"; return s; };
const startAt = slider(), endAt = slider();
const label = () => { times.textContent = "Start " + cut.from.toFixed(1) + "s · End " + cut.to.toFixed(1) + "s"; };
startAt.oninput = () => { cut.from = Math.min(+startAt.value, cut.to - 1); startAt.value = clip.currentTime = Math.max(cut.from, 0); label(); };
endAt.oninput = () => { cut.to = Math.max(+endAt.value, cut.from + 1); endAt.value = clip.currentTime = cut.to; label(); };
trimBox.append(times, startAt, endAt);
const words = el("input", { placeholder: "Type your text", maxLength: 60 });
words.style.cssText = "width:100%;box-sizing:border-box;padding:14px;border:1px solid #f59e0b;border-radius:14px;background:#000;color:#fff;font:inherit";
words.oninput = () => { shown.textContent = words.value; };
textBox.append(words);
[["Normal", "", "none"], ["Warm", "e_sepia:50", "sepia(.5)"], ["B&W", "e_grayscale", "grayscale(1)"], ["Bright", "e_brightness:20", "brightness(1.2)"]]
  .forEach(([name, code, css]) => filterBox.append(pill(name, () => { cut.effect = code; clip.style.filter = preview.style.filter = css; })));
const panel = box("padding:12px;min-height:110px");
panel.append(trimBox, textBox, filterBox);
const open = chosen => [trimBox, textBox, filterBox].forEach(n => { n.style.display = n !== chosen ? "none" : n === filterBox ? "flex" : "block"; });
const tabs = box("display:flex;justify-content:space-around;padding:8px 8px 20px");
tabs.append(pill("✂ Trim", () => open(trimBox)), pill("Aa Text", () => open(textBox)), pill("Filters", () => open(filterBox)));
editor.append(head, stage, panel, tabs);
document.body.append(editor);
function closeEdit() { clip.pause(); editor.style.display = "none"; }
clip.onloadedmetadata = () => {
  cut.length = Number.isFinite(clip.duration) ? clip.duration : 0;
  cut.from = 0;
  cut.to = cut.length;
  startAt.max = endAt.max = cut.length;
  startAt.value = 0;
  endAt.value = cut.length;
  startAt.disabled = endAt.disabled = cut.length < 2;
  label();
};
clip.ontimeupdate = () => { if (cut.length && (clip.currentTime > cut.to || clip.currentTime < cut.from - 0.3)) clip.currentTime = cut.from; };
input.addEventListener("change", () => {
  if (!input.files[0]) return;
  cut.effect = words.value = shown.textContent = "";
  clip.style.filter = preview.style.filter = "none";
  clip.src = preview.src;
  open(trimBox);
  editor.style.display = "flex";
  clip.play().catch(() => {});
});

function reelEdit(url) {
  if (input.files[0].size > 40 * 1048576) return url;
  const steps = [];
  if (cut.from > 0.05 || cut.to < cut.length - 0.05) steps.push("so_" + cut.from.toFixed(1) + ",eo_" + cut.to.toFixed(1));
  if (cut.effect) steps.push(cut.effect);
  const text = words.value.trim();
  if (text) steps.push("c_limit,w_720", "l_text:Arial_44_bold:" + encodeURIComponent(text).replace(/%(2C|2F)/g, "%25$1") + ",co_white,b_black,c_fit,w_640", "fl_layer_apply,g_center");
  return steps.length ? url.replace("/upload/", "/upload/" + steps.join("/") + "/") : url;
}
