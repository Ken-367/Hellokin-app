// Hellokin status composer: choose, preview, send. The only story-posting code.
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, addDoc, doc, getDoc }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { cloudinary } from "../cloudinary-config.js";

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

async function upload(file) {
  const data = new FormData();
  data.append("file", file);
  data.append("upload_preset", cloudinary.uploadPreset);
  data.append("folder", "hellokin/stories");
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudinary.cloudName}/auto/upload`, { method: "POST", body: data });
  const out = await res.json();
  if (!out.secure_url) throw new Error(out.error?.message || "Upload failed.");
  return out.secure_url;
}
async function publish(file, song, caption, audience) {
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
    mediaURL: await upload(file),
    mediaType: video ? "video" : "image",
    createdAt: now,
    expiresAt: now + 86400000,
    audience,
    overlays: caption ? [{ type: "text", content: caption, x: 50, y: 88 }] : []
  };
  const photo = profile.photoURL || user.photoURL || "";
  if (photo.startsWith("https://")) story.photoURL = photo;
  if (song && !video) {
    story.musicURL = await upload(song);
    story.musicName = song.name.slice(0, 100);
  }
  await addDoc(collection(db, "stories"), story);
}

// getStory returns { file, song } when Send is tapped
function footer(getStory, hasCaption) {
  const bar = el("div", { className: "bar" });
  const caption = el("input", { placeholder: "Add a caption...", maxLength: 150, hidden: !hasCaption });
  const who = el("select");
  [["public", "Public"], ["friends", "Friends"], ["onlyMe", "Only me"]].forEach(([v, t]) => who.append(new Option(t, v)));
  try { who.value = localStorage.getItem("hkAudience") || "public"; } catch {}
  const send = el("button", { className: "send", textContent: "Send" });
  send.onclick = async () => {
    const mine = screen;
    send.disabled = true;
    send.textContent = "Sending...";
    try {
      const { file, song } = await getStory();
      await publish(file, song, caption.value.trim(), who.value);
      if (screen === mine) close();
    } catch (error) {
      alert(error.message);
      send.disabled = false;
      send.textContent = "Send";
    }
  };
  bar.append(caption, who, send);
  screen.append(bar);
}
function preview(file, song) {
  show('<div class="stage"></div>');
  const video = file.type.startsWith("video/");
  screen.querySelector(".stage").append(el(video ? "video" : "img", { src: url(file), controls: video }));
  if (song) screen.append(el("audio", { src: url(song), controls: true }));
  footer(() => ({ file, song }), true);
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
    const colors = ["#075e54", "#7b4fa3", "#c2506a", "#2f6f9f", "#a8641f"];
    let n = 0;
    show('<div class="stage"><textarea maxlength="300" placeholder="Type a status"></textarea></div>');
    const root = screen, area = root.querySelector("textarea");
    const colour = el("button", { textContent: "Colour" });
    const paint = () => root.style.background = colors[n % colors.length];
    colour.onclick = () => { n++; paint(); };
    root.querySelector(".bar").append(colour);
    paint();
    footer(async () => {
      const text = area.value.trim();
      if (!text) throw new Error("Type something first.");
      const file = await canvasFile(g => {
        g.fillStyle = colors[n % colors.length];
        g.fillRect(0, 0, 1080, 1920);
        g.fillStyle = "#fff"; g.font = "64px sans-serif"; g.textAlign = "center";
        const lines = [];
        text.split("\n").forEach(part => {
          let line = "";
          for (const ch of part) {
            if (g.measureText(line + ch).width > 940) { lines.push(line); line = ""; }
            line += ch;
          }
          lines.push(line);
        });
        lines.forEach((l, i) => g.fillText(l, 540, 960 + (i - (lines.length - 1) / 2) * 84));
      });
      return { file };
    });
    area.focus();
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
  Gallery: () => pick("image/*,video/*", ([f]) => preview(f))
};

document.addEventListener("click", event => {
  if (!event.target.closest('[data-screen="create-story"]')) return;
  event.preventDefault();
  event.stopPropagation();
  const button = n => `<button data-a="${n}"><i>${icon(n)}</i>${n}</button>`;
  show(`<nav>${["Text", "Music", "Layout", "Voice"].map(button).join("")}</nav><nav>${["Camera", "Gallery"].map(button).join("")}</nav>`);
  screen.querySelectorAll("[data-a]").forEach(b => b.onclick = () => actions[b.dataset.a]());
}, true);
