import { makePlayer } from "./voice-player.js";
// Hellokin status composer: choose, preview, send. The only story-posting code.
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, addDoc, doc, getDoc }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { cloudinary } from "../cloudinary-config.js";
import { createEditor } from "./status-editor.js";

const P = {
  x:'<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  Text:'<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
  Music:'<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  Layout:'<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/>',
  Voice:'<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>',
  Camera:'<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>',
  Gallery:'<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>'
};
const icon = n => `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${P[n]}</svg>`;
function canvasFile(draw) {
  const canvas = Object.assign(document.createElement("canvas"), { width: 1080, height: 1920 });
  const g = canvas.getContext("2d");
  g.fillStyle = "#14181c";
  g.fillRect(0, 0, 1080, 1920);
  draw(g);
  return new Promise(done => canvas.toBlob(b => done(new File([b], "status.jpg", { type: "image/jpeg" })), "image/jpeg", 0.9));
}
const card = symbol => canvasFile(g => {
  g.fillStyle = "#ffb81c"; g.font = "240px sans-serif"; g.textAlign = "center";
  g.fillText(symbol, 540, 1040);
});
const css = document.createElement("style");
css.textContent = `#hkS{position:fixed;inset:0;z-index:100000;background:#14181c;color:#e9edef;display:flex;flex-direction:column}
#hkS button,#hkS select{background:#2a2f33;border:0;border-radius:30px;color:inherit;font:inherit;padding:10px 16px}
#hkS .bar{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:12px}
#hkS nav{display:flex;justify-content:space-evenly;padding:16px 0}
#hkS nav button{background:none;padding:0;display:grid;justify-items:center;gap:8px}
#hkS i{display:grid;place-items:center;width:64px;height:64px;border-radius:50%;background:#2a2f33}
#hkS .stage{flex:1;min-height:0;display:grid;place-items:center;overflow:hidden}
#hkS .stage img,#hkS .stage video{max-width:100%;max-height:100%}
#hkS .stage,#hkS .stage>*{grid-template-rows:100%}
#hkS textarea{width:90%;height:100%;background:none;border:0;color:#fff;font-size:30px;text-align:center;outline:0;resize:none}
#hkS input{flex:1;min-width:0;background:#2a2f33;border:0;border-radius:30px;color:#fff;padding:14px;font:inherit}
#hkS .send{background:#ffb81c;color:#14181c;font-weight:700}`;
document.head.append(css);

let screen, recorder, urls = [];
const el = (tag, props) => Object.assign(document.createElement(tag), props);
const url = f => { const u = URL.createObjectURL(f); urls.push(u); return u; };

function close() {
  const r = recorder;
  recorder = null;
  if (r?.state === "recording") r.stop();
  urls.forEach(URL.revokeObjectURL);
  urls = [];
  screen?.remove();
  screen = null;
}
function show(html) {
  close();
  screen = el("div", { id: "hkS", innerHTML: `<div class="bar"><button data-x aria-label="Close">${icon("x")}</button></div>` + html });
  screen.querySelector("[data-x]").onclick = close;
  document.body.append(screen);
}
function pick(accept, done, multiple, capture) {
  const input = el("input", { type: "file", accept, multiple: !!multiple });
  if (capture) input.capture = capture;
  input.onchange = () => input.files.length && done([...input.files]);
  input.click();
}

function upload(file, progress) {
  const data = new FormData();
  data.append("file", file);
  data.append("upload_preset", cloudinary.uploadPreset);
  data.append("folder", "hellokin/stories");
  return new Promise((done, fail) => {
    const request = new XMLHttpRequest();
    request.open("POST", `https://api.cloudinary.com/v1_1/${cloudinary.cloudName}/auto/upload`);
    request.upload.onprogress = e => progress?.(Math.round(e.loaded / e.total * 100));
    request.onload = () => {
      let out = {};
      try { out = JSON.parse(request.responseText); } catch {}
      out.secure_url ? done(out.secure_url) : fail(new Error(out.error?.message || "Upload failed."));
    };
    request.onerror = () => fail(new Error("No connection."));
    request.send(data);
  });
}
async function publish(file, song, caption, audience, overlays = [], progress) {
  const auth = getAuth(getApp()), db = getFirestore(getApp()), user = auth.currentUser;
  if (!user) throw new Error("Please sign in first.");
  const video = file.type.startsWith("video/");
  if (file.size > (video ? 50 : 10) * 1048576) throw new Error(video ? "Video must be under 50 MB." : "Photo must be under 10 MB.");
  if (song && song.size > 10 * 1048576) throw new Error("Music must be under 10 MB.");
  const profile = (await getDoc(doc(db, "users", user.uid))).data() || {};
  const now = Date.now();
  const story = {
    uid: user.uid,
    username: profile.username?.trim() || user.displayName || "Hellokin Member",
    mediaURL: await upload(file, progress),
    mediaType: video ? "video" : "image",
    createdAt: now,
    expiresAt: now + 86400000,
    audience,
    overlays: [...overlays, ...(caption ? [{ type: "text", content: caption, x: 50, y: 88 }] : [])]
  };
  const photo = profile.photoURL || user.photoURL || "";
  if (photo.startsWith("https://")) story.photoURL = photo;
  if (song && !video) {
    story.musicURL = await upload(song);
    story.musicName = song.name.slice(0, 100);
  }
  await addDoc(collection(db, "stories"), story);
}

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
// Audience screen. getStories returns a list of { file, song, overlays }
function audience(getStories, caption) {
  const mine = screen;
  const page = el("div");
  page.style.cssText = "position:absolute;inset:0;background:#14181c;display:flex;flex-direction:column;gap:12px;padding:16px;overflow-y:auto";
  let saved = "public", posted = 0, list;
  try { saved = localStorage.getItem("hkAudience") || "public"; } catch {}
  page.style.background = "#0f0f0f";
  const back = el("button", { textContent: "‹ Story Audience", onclick: () => page.remove() });
  back.style.cssText = "align-self:flex-start;background:none;border:0;color:#fff;font:inherit;font-weight:700";
  const rows = el("div");
  rows.innerHTML = choices("story");
  const keep = rows.querySelector(`input[value="${saved}"]`);
  if (keep) keep.checked = true;
  page.append(back, rows);
  const status = el("p", { textContent: "🕒 Expires in 24 hours" });
  status.style.cssText = "border-top:1px solid #333;padding-top:14px";
  const post = el("button", { className: "send", textContent: "Post Story" });
  post.style.cssText = "width:100%;background:#f59e0b;color:#1c1712;border:0;border-radius:24px;padding:14px;font:inherit;font-weight:700";
  post.onclick = async () => {
    post.disabled = back.disabled = true;
    const who = page.querySelector("input:checked").value;
    try {
      list ||= await getStories();
      if (list.some(s => (s.overlays?.length || 0) > 9)) throw new Error("Use no more than 9 texts or emojis on a video.");
      while (posted < list.length) {
        const { file, song, overlays } = list[posted];
        const label = list.length > 1 ? `${posted + 1} of ${list.length}: ` : "";
        status.textContent = label + "Preparing...";
        await publish(file, song, caption, who, overlays, n => { status.textContent = label + "Uploading " + n + "%"; });
        posted++;
        if (screen !== mine) return;
      }
      close();
    } catch (error) {
      status.textContent = error.message;
      post.textContent = "Retry";
      post.disabled = false;
      back.disabled = posted > 0;
      if (!posted) list = null;
    }
  };
  page.append(status, post);
  screen.append(page);
}
function footer(getStory, hasCaption) {
  const bar = el("div", { className: "bar" });
  const caption = el("input", { placeholder: "Add a caption...", maxLength: 150, hidden: !hasCaption });
  const next = el("button", { className: "send", textContent: "Next" });
  next.onclick = () => audience(async () => [await getStory()], caption.value.trim());
  bar.append(caption, next);
  screen.append(bar);
}
// Grid for several photos or videos
function selection(files) {
    let chosen = files.slice(0, 10);
  show('<div style="flex:1;overflow-y:auto;display:grid;grid-template-columns:repeat(3,1fr);grid-auto-rows:150px;gap:4px;padding:4px"></div>');
  const grid = screen.children[1], bar = el("div", { className: "bar" });
  const count = el("span"), next = el("button", { className: "send", textContent: "Next" });
  next.style.cssText = "margin-left:auto;background:#f59e0b;color:#1c1712;border:0;border-radius:24px;padding:12px 32px;font:inherit;font-weight:700";
  const title = el("strong", { textContent: "Create Story" });
  title.style.cssText = "text-align:center;padding:6px;color:#fff";
  grid.before(title);
  const add = el("button", { type: "button", onclick: () => pick("image/*,video/*", more => { chosen = chosen.concat(more).slice(0, 10); draw(); }, true) });
  add.innerHTML = ico(I.image) + "<br>Gallery";
  add.style.cssText = "background:#222;color:#fff;border:0;border-radius:8px";
  const draw = () => {
    count.textContent = chosen.length + " selected";
    next.disabled = !chosen.length;
    grid.replaceChildren(add, ...chosen.map(file => {
      const cell = el("div");
      cell.style.cssText = "position:relative;min-height:0";
      const media = el(file.type.startsWith("video/") ? "video" : "img", { src: url(file), muted: true });
      media.style.cssText = "width:100%;height:100%;object-fit:cover;border:2px solid #f59e0b;border-radius:8px";
      const remove = el("button", { textContent: "✕", onclick: () => { chosen = chosen.filter(f => f !== file); draw(); } });
      remove.style.cssText = "position:absolute;top:4px;right:4px;padding:4px 10px";
      cell.append(media, remove);
      return cell;
    }));
  };
  next.onclick = () => chosen.length === 1 ? preview(chosen[0]) : audience(async () => chosen.map(file => ({ file })), "");
  bar.append(count, next);
  screen.append(bar);
  draw();
}
function preview(file, song) {
  show("");
  const editor = createEditor(file);
  screen.append(editor.root);
  if (song) screen.append(makePlayer(url(song)).node);
  footer(async () => ({ ...await editor.result(), song }), true);
}

async function record() {
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch { return alert("Allow microphone access to record."); }
  show('<div class="stage">Recording...</div><div class="bar"><button class="send">Stop recording</button></div>');
  const chunks = [], r = recorder = new MediaRecorder(stream);
  r.ondataavailable = e => chunks.push(e.data);
  r.onstop = async () => {
    stream.getTracks().forEach(t => t.stop());
    if (recorder !== r) return;
    const type = r.mimeType.split(";")[0];
    preview(await card("\u{1F399}"), new File(chunks, "voice." + (type.includes("mp4") ? "m4a" : "webm"), { type }));
  };
  r.start();
  screen.querySelector(".send").onclick = () => r.stop();
}

const actions = {
  Text() {
    const colors = ["#2b2b2b", "#a8641f", "#075e54", "#7b4fa3", "#c2506a", "#2f6f9f"];
    let n = 0;
    show("");
    const editor = createEditor(null, colors[0]);
    screen.querySelector(".bar").append(el("button", { textContent: "Background", onclick: () => editor.background(colors[++n % colors.length]) }));
    screen.append(editor.root);
    footer(() => editor.result(), false);
  },
  Music: () => pick("audio/*", async ([song]) => {
    preview(await card("\u266A"), song);
    const change = el("button", { textContent: "Change photo" });
    change.onclick = () => pick("image/*", ([photo]) => preview(photo, song));
    screen.querySelector(".bar").append(change);
  }),
  Layout() {
    pick("image/*", async files => {
      if (files.length < 2) return alert("Choose 2 to 4 photos.");
      const imgs = await Promise.all(files.slice(0, 4).map(f => createImageBitmap(f)));
      const n = imgs.length;
      preview(await canvasFile(g => imgs.forEach((im, k) => {
        const full = n === 2 || (n === 3 && k === 0);
        const w = full ? 1080 : 540, h = 960;
        const x = full ? 0 : n === 3 ? (k - 1) * 540 : (k % 2) * 540;
        const y = n === 2 ? k * h : n === 3 ? (k ? h : 0) : k > 1 ? h : 0;
        const s = Math.max(w / im.width, h / im.height), sw = w / s, sh = h / s;
        g.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, x, y, w, h);
      })));
    }, true);
  },
  Voice: record,
  Camera: () => pick("image/*", ([f]) => preview(f), false, "environment"),
  Gallery: () => pick("image/*,video/*", selection, true)
};

document.addEventListener("click", event => {
  if (!event.target.closest('[data-screen="create-story"]')) return;
  event.preventDefault();
  event.stopPropagation();
  const button = n => `<button data-a="${n}"><i>${icon(n)}</i>${n}</button>`;
  show(`<nav>${["Text", "Music", "Layout", "Voice"].map(button).join("")}</nav><nav>${["Camera", "Gallery"].map(button).join("")}</nav>`);
  screen.querySelectorAll("[data-a]").forEach(b => b.onclick = () => actions[b.dataset.a]());
}, true);
