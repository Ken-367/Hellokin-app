import { cloudinary } from "../cloudinary-config.js";
const $ = id => document.getElementById(id);
const form = $("hkChatMessageForm"), input = $("hkChatMessageInput"), send = $("hkChatSendButton"), list = $("hkChatMessages");

const svg = d => '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
const icons = {
  smile: svg('<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>'),
  clip: svg('<path d="m21 11-9 9a6 6 0 0 1-8.5-8.5l9-9a4 4 0 0 1 5.7 5.7l-9 9a2 2 0 0 1-2.8-2.8l8.5-8.5"/>'),
  camera: svg('<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>'),
  mic: svg('<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3ZM19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>'),
  send: svg('<path d="m22 2-7 20-4-9-9-4zM22 2 11 13"/>'),
  stop: svg('<rect x="6" y="6" width="12" height="12" rx="2"/>')
};

document.head.insertAdjacentHTML("beforeend", `<style>
#hkChatConversationView:not([hidden]){position:fixed;inset:0;z-index:150;display:flex;flex-direction:column;margin:0;border:0;border-radius:0;max-width:none;height:auto;background:var(--soft)}
#hkChatConversationView .hk-chat-conversation-header{display:flex;align-items:center;gap:10px;padding:8px 10px;background:#29231B;color:#fff}
#hkChatMessages{flex:1;min-height:0!important;height:auto!important;max-height:none!important;overflow-y:auto;padding:10px;background:radial-gradient(#d9770622 1.5px,transparent 1.5px) 0 0/22px 22px}
#hkChatMessages .hk-chat-bubble{max-width:80%;padding:6px 10px;margin-bottom:4px;border-radius:10px}
#hkChatMessages .hk-chat-bubble p{margin:0}
#hkChatMessages p img,#hkChatMessages p video{width:100%;max-width:240px;border-radius:8px}
#hkChatMessages p audio{max-width:230px}
#hkChatMessages p a{color:inherit;text-decoration:underline;word-break:break-all}
#hkChatMessageForm{display:flex;align-items:flex-end;gap:6px;padding:6px;margin:0;border:0;background:none}
.wa-pill{flex:1;min-width:0;display:flex;align-items:center;background:var(--surface);border-radius:24px;padding:0 6px}
#hkChatMessageInput{flex:1;min-width:0;width:auto;height:46px!important;min-height:0!important;margin:0;border:0!important;background:none;color:var(--ink);padding:13px 6px;resize:none;outline:0;box-shadow:none}
#hkChatMessageForm button{width:36px;height:36px;min-width:0;flex:0 0 36px;margin:0;padding:0;border:0;background:none;color:var(--muted);display:grid;place-items:center}
#hkChatMessageForm #hkChatSendButton{width:46px;height:46px;flex-basis:46px;border-radius:50%;background:var(--gold);color:#fff}
.wa-emojis{display:flex;justify-content:space-around;padding:6px;font-size:24px}
.wa-emojis[hidden]{display:none}
.wa-emojis span{cursor:pointer}
</style>`);

let recorder;
const update = () => {
  send.innerHTML = recorder?.state === "recording" ? icons.stop : input.value.trim() ? icons.send : icons.mic;
};

async function sendFile(file, voice) {
  const chat = $("hkChatActiveName").textContent;
  const draft = input.value;
  try {
    if (file.size > 25 * 1024 * 1024) throw new Error("File must be under 25 MB.");
    input.placeholder = "Uploading...";
    if (file.type === "image/jpeg" && file.size > 600 * 1024) {
      const picture = await createImageBitmap(file);
      const scale = Math.min(1, 1600 / Math.max(picture.width, picture.height));
      const canvas = Object.assign(document.createElement("canvas"), { width: picture.width * scale, height: picture.height * scale });
      canvas.getContext("2d").drawImage(picture, 0, 0, canvas.width, canvas.height);
      const small = await new Promise(done => canvas.toBlob(done, "image/jpeg", 0.85));
      if (small && small.size < file.size) file = new File([small], file.name || "photo.jpg", { type: "image/jpeg" });
    }
    const data = new FormData();
    data.append("file", file);
    data.append("upload_preset", cloudinary.uploadPreset);
    const reply = await fetch("https://api.cloudinary.com/v1_1/" + cloudinary.cloudName + "/auto/upload", { method: "POST", body: data });
    const result = await reply.json();
    if (!result.secure_url) throw new Error(result.error?.message || "Upload failed.");
    if ($("hkChatActiveName").textContent !== chat) throw new Error("You changed chats, so it was not sent.");
    input.value = result.secure_url + (voice ? "#voice" : "");
    form.requestSubmit();
    setTimeout(() => { if (!input.value) input.value = draft; update(); }, 1500);
  } catch (error) {
    alert(error.message);
  } finally {
    input.placeholder = "Message";
  }
}

const pill = document.createElement("div");
pill.className = "wa-pill";
input.before(pill);
pill.append(input);
input.placeholder = "Message";

function button(icon, label, action) {
  const b = document.createElement("button");
  b.type = "button";
  b.innerHTML = icons[icon];
  b.setAttribute("aria-label", label);
  b.onclick = action;
  return b;
}

function pick(accept, camera) {
  const chooser = Object.assign(document.createElement("input"), { type: "file", accept });
  if (camera) chooser.capture = "environment";
  chooser.onchange = () => chooser.files[0] && sendFile(chooser.files[0]);
  chooser.click();
}

const emojis = document.createElement("div");
emojis.className = "wa-emojis";
emojis.hidden = true;
["😀", "😂", "😍", "😎", "🙏", "👍", "🔥", "❤️"].forEach(e => {
  const item = Object.assign(document.createElement("span"), { textContent: e });
  item.onclick = () => { input.value += e; update(); };
  emojis.append(item);
});
form.before(emojis);

pill.prepend(button("smile", "Emojis", () => { emojis.hidden = !emojis.hidden; }));
pill.append(
  button("clip", "Attach a file", () => pick("*/*")),
  button("camera", "Camera", () => pick("image/*", true))
);

async function record() {
  if (recorder?.state === "recording") return recorder.stop();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const parts = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = e => parts.push(e.data);
    recorder.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      update();
      sendFile(new File(parts, "voice.webm", { type: recorder.mimeType }), true);
    };
    recorder.start();
    update();
    $("hkChatBack").addEventListener("click", () => {
      if (recorder.state !== "recording") return;
      recorder.onstop = null;
      recorder.stop();
      stream.getTracks().forEach(t => t.stop());
      update();
    }, { once: true });
  } catch {
    alert("Allow the microphone to record a voice note.");
  }
}

send.addEventListener("click", event => {
  if (recorder?.state === "recording" || !input.value.trim()) {
    event.preventDefault();
    record();
  }
});
input.addEventListener("input", update);
form.addEventListener("submit", () => setTimeout(update, 1500));
update();

new MutationObserver(() => {
  list.querySelectorAll(".hk-chat-bubble p:not([data-rich])").forEach(p => {
    p.dataset.rich = "yes";
    const text = p.textContent.trim();
    if (!/^https:\/\/\S+$/.test(text)) return;
    const path = text.split(/[?#]/)[0];
    const ours = text.startsWith("https://res.cloudinary.com/");
    let node;
    if (ours && text.endsWith("#voice")) node = Object.assign(document.createElement("audio"), { controls: true });
    else if (ours && /\.(jpe?g|png|gif|webp)$/i.test(path)) node = document.createElement("img");
    else if (ours && /\.(mp4|webm|mov)$/i.test(path)) node = Object.assign(document.createElement("video"), { controls: true });
    else node = Object.assign(document.createElement("a"), { textContent: text, href: text, target: "_blank", rel: "noopener" });
    if (node.tagName !== "A") node.src = text;
    p.replaceChildren(node);
  });
}).observe(list, { childList: true });
