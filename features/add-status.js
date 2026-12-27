// "Add status" sheet. Feeds the existing Story editor, so publishing is unchanged.
const $ = id => document.getElementById(id);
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
const css = document.createElement("style");
css.textContent = `#hkAdd{position:fixed;inset:0;z-index:100000;background:#14181c;color:#e9edef;padding:16px;overflow:auto}
#hkAdd button{background:none;border:0;color:inherit;font:inherit;display:grid;justify-items:center;gap:8px}
#hkAdd h2{text-align:center;font-size:20px;margin:-28px 0 24px}
#hkAdd nav{display:flex;justify-content:space-evenly;margin-bottom:32px}
#hkAdd i{display:grid;place-items:center;width:64px;height:64px;border-radius:50%;background:#2a2f33}`;
document.head.append(css);

let bypass = false, sheet, recorder;
const close = () => { sheet?.remove(); sheet = null; };

function pick(accept, done, multiple, capture) {
  const input = Object.assign(document.createElement("input"), { type: "file", accept, multiple: !!multiple });
  if (capture) input.capture = capture;
  input.onchange = () => input.files.length && done([...input.files]);
  input.click();
}
function toEditor(file, song) {
  close();
  bypass = true;
  document.querySelector('[data-screen="create-story"]').click();
  bypass = false;
  $("storyCancelEditor")?.click();
  const set = (id, f) => {
    const data = new DataTransfer();
    if (f) data.items.add(f);
    $(id).files = data.files;
    $(id).dispatchEvent(new Event("change"));
  };
  set("storyGalleryPicker", file);
  if ($("storyMusic")) set("storyMusic", song);
}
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

async function record() {
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch { return alert("Allow microphone access to record."); }
  const chunks = [];
  recorder = new MediaRecorder(stream);
  recorder.ondataavailable = e => chunks.push(e.data);
  recorder.onstop = async () => {
    stream.getTracks().forEach(t => t.stop());
    if (!sheet) return;
    const type = recorder.mimeType.split(";")[0];
    const voice = new File(chunks, "voice." + (type.includes("mp4") ? "m4a" : "webm"), { type });
    toEditor(await card("🎙"), voice);
  };
  recorder.start();
  sheet.querySelector("nav").innerHTML = '<button type="button"><i>■</i>Stop recording</button>';
  sheet.querySelector("nav button").onclick = () => recorder.stop();
}

const actions = {
  Text() {
    close();
    bypass = true; document.querySelector('[data-screen="create-story"]').click(); bypass = false;
    $("storyCancelEditor")?.click();
    [...$("storyChooseMedia").querySelectorAll("button")].find(b => b.textContent === "Text status")?.click();
  },
  Music() {
    pick("audio/*", ([song]) => {
      if (confirm("Add a photo behind the music? Cancel uses a plain card."))
        setTimeout(() => {
          sheet.querySelector("nav").innerHTML = '<button type="button"><i>' + icon("Gallery") + "</i>Choose photo</button>";
          sheet.querySelector("nav button").onclick = () => pick("image/*", ([photo]) => toEditor(photo, song));
        });
      else card("♪").then(photo => toEditor(photo, song));
    });
  },
  Layout() {
    pick("image/*", async files => {
      if (files.length < 2) return alert("Choose 2 to 4 photos.");
      const imgs = await Promise.all(files.slice(0, 4).map(f => createImageBitmap(f)));
      const n = imgs.length;
      toEditor(await canvasFile(g => imgs.forEach((im, k) => {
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
  Camera: () => pick("image/*", ([f]) => toEditor(f), false, "environment"),
  Gallery: () => pick("image/*,video/*", ([f]) => toEditor(f))
};

function open() {
  close();
  const button = n => `<button type="button" data-a="${n}"><i>${icon(n)}</i>${n}</button>`;
  sheet = document.createElement("div");
  sheet.id = "hkAdd";
  sheet.innerHTML = `<button type="button" aria-label="Close">${icon("x")}</button><h2>Add status</h2>
    <nav>${["Text", "Music", "Layout", "Voice"].map(button).join("")}</nav>
    <nav>${["Camera", "Gallery"].map(button).join("")}</nav>`;
  sheet.querySelector("[aria-label=Close]").onclick = () => {
    close();
    if (recorder?.state === "recording") recorder.stop();
  };
  sheet.querySelectorAll("[data-a]").forEach(b => b.onclick = () => actions[b.dataset.a]());
  document.body.append(sheet);
}
document.addEventListener("click", event => {
  if (bypass || !event.target.closest('[data-screen="create-story"]')) return;
  event.preventDefault();
  event.stopPropagation();
  open();
}, true);
